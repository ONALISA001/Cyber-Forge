import {
  ATTACK_IP, BOT_UA, C, INJECT, NEW_ADMIN, OWNER, RETURN_IP, SITE, SKIMMER_HOST, SUCCESS, VICTIM, countedFacts, getEvidence,
} from './evidence';
import { InvestigationCase, Workspace, exact, norm } from '../types';
import { LogEvent, kvEvent } from '../spl';

const SOURCES = {
  auth: { index: 'shop', sourcetype: 'shop:auth', source: '/var/log/shop/admin_auth.log' },
  audit: { index: 'shop', sourcetype: 'shop:audit', source: '/var/log/shop/admin_audit.log' },
  orders: { index: 'shop', sourcetype: 'shop:orders', source: '/var/log/shop/orders.log' },
} as const;

const CLF = /^(\S+) \S+ \S+ \[[^\]]+\] "(\S+) (\S+) [^"]*" (\d{3}) (\d+) "([^"]*)" "([^"]*)"$/;

function accessEvent(raw: string, ms: number): LogEvent {
  const e: LogEvent = { _time: ms, _raw: raw, index: 'web', sourcetype: 'nginx:access', source: '/var/log/nginx/access.log', host: 'shop-web-01' };
  const m = raw.match(CLF);
  if (m) Object.assign(e, { clientip: m[1], method: m[2], uri: m[3].split('?')[0], uri_query: m[3].split('?')[1] ?? '', status: m[4], bytes: m[5], referer: m[6], useragent: m[7] });
  return e;
}

function workspace(): Workspace {
  const ev = getEvidence();
  return {
    files: ev.files,
    events: ev.logs.map(l => {
      if (l.kind === 'nginx') return accessEvent(l.raw, C.ms(l.t));
      const e = kvEvent(l.raw, SOURCES[l.kind]);
      e._time = C.ms(l.t);
      return e;
    }),
    user: 'analyst',
    host: 'soc-ws-03',
    startDir: '/home/analyst',
    banner: [
      'Connected to soc-ws-03. Read-only copies of the Duka Crafts web server and shop logs are in /var/log.',
      'The payment provider’s email and the admin list are in notes/. Type ls to start, or help for commands.',
      '',
    ],
    date: 'Thu Dec 10 09:41:57 UTC 2026',
    lsDate: 'Dec 10 09:35',
    tips: [
      "  awk '{print $9}' /var/log/nginx/access.log | sort | uniq -c | sort -rn      (status codes)",
      "  grep -n \"2026-12-09T\" some_file | head -1      then      tail -n +LINE some_file | wc -l",
    ].join('\n'),
    firstFile: '/home/analyst/ticket.txt',
    siem: {
      label: SITE,
      timeRange: 'Dec 8 00:00 – Dec 10 09:30',
      indexHint: 'web',
      examples: [
        'index=web status=404 | top uri',
        'index=web | top limit=5 useragent',
        'index=shop sourcetype=shop:auth result=success | table _time username src_ip',
        `index=shop sourcetype=shop:audit actor=${OWNER}`,
      ],
      fields: ['clientip', 'method', 'uri', 'status', 'useragent', 'username', 'result', 'reason', 'src_ip', 'event', 'actor', 'setting'],
    },
  };
}

const hhmmss = (t: number) => C.iso(t).slice(11, 19);

export function shopAdminCase(): InvestigationCase {
  const { stuffingAttempts, ordersSinceInject, stuffingIps } = countedFacts();
  return {
    id: 'shop-admin-dukacrafts',
    title: 'Someone is in the shop admin',
    difficulty: 'Intermediate',
    role: 'SOC Analyst (Tier 2)',
    minutes: 50,
    skills: ['Web server logs', 'HTTP methods and status codes', 'Credential stuffing', 'Card skimming', 'Counting with the shell'],
    prerequisites: ['net-fundamentals', 'siem-log-analysis'],
    summary: 'A payment provider says card fraud traces back to a small online shop. Find out how someone got into the admin panel and what they did to the checkout.',
    ticket: {
      id: 'INC-20688',
      priority: 'P1 · Critical',
      opened: 'Thu Dec 10 2026, 09:30',
      reporter: 'Otieno Mbugua, owner, Duka Crafts',
      body:
        'Our card payment provider emailed this morning (copy in notes/). They say our shop is the one place 23 customers with fraud on their cards all used. ' +
        'We have not changed anything on the checkout. Please find out what is going on.',
    },
    startHere: [
      'Read notes/ first: the payment provider’s email and the list of admins.',
      'The web server log has one line per request: IP, time, method and path, status code, size, referrer, user agent.',
      'The shop’s own logs say which admin logged in (admin_auth.log) and what they changed (admin_audit.log).',
      'The SIEM has the web log under index=web and the shop logs under index=shop.',
    ],
    questions: [
      {
        id: 'page',
        prompt: 'Which page on the shop was being attacked?',
        kind: 'text',
        placeholder: '/path',
        points: 10,
        hint: "Count requests by path and status: awk '{print $7, $9}' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head. A 401 means \"wrong login\".",
        learn: { courseId: 'net-fundamentals', module: 'DNS, DHCP & HTTP' },
        check: a => norm(a).replace(/^https?:\/\/[^/]+/, '').replace(/\/$/, '') === '/admin/login',
        answer: '/admin/login',
        explanation: `${stuffingAttempts} POST requests to /admin/login on Tuesday night, almost all answered 401 Unauthorized. The 404s for /wp-login.php and /.env are ordinary scanners looking for software this shop does not run.`,
      },
      {
        id: 'kind',
        prompt: 'What kind of attack was it?',
        kind: 'choice',
        choices: [
          'Brute force: thousands of passwords tried against one account',
          'Credential stuffing: email and password pairs from another site’s breach, about one try each, from many IP addresses',
          'SQL injection against the login form',
          'A denial of service attack to take the shop offline',
        ],
        points: 10,
        hint: 'Look at admin_auth.log: how many different usernames were tried, how many times each, and from how many IPs?',
        learn: { courseId: 'intro-cybersec', module: 'Common Attack Vectors' },
        check: a => a.startsWith('Credential stuffing'),
        answer: 'Credential stuffing',
        explanation: `About ${stuffingAttempts} tries over about 380 different usernames from ${stuffingIps} IP addresses, most tried only once. That is the signature of credential stuffing: the attacker already has email/password pairs from another breach and just checks which still work. Spreading it over many IPs stops a simple "block an IP after 10 failures" rule.`,
      },
      {
        id: 'tool',
        prompt: 'What does the user agent tell you the attacker used?',
        kind: 'text',
        placeholder: 'tool name',
        points: 5,
        hint: 'The user agent is the last quoted field of each access log line. Compare the /admin/login POSTs with a normal shopper.',
        learn: { courseId: 'siem-log-analysis', module: 'Log Sources & Parsing' },
        check: a => /python[- ]?requests/.test(norm(a)) || norm(a) === 'python',
        answer: BOT_UA,
        explanation: 'python-requests is a Python library, not a browser. A real admin logs in with Chrome or Safari. User agents can be faked, but attackers often do not bother, and it makes a cheap, useful alert.',
      },
      {
        id: 'account',
        prompt: 'Which admin account did the attacker get into?',
        kind: 'text',
        placeholder: 'email',
        points: 10,
        hint: `grep "result=success" /var/log/shop/admin_auth.log, and look for one with the bot's user agent.`,
        learn: { courseId: 'siem-log-analysis', module: 'Incident Investigation with SIEM' },
        check: a => exact(VICTIM, 'wanjiku')(a),
        answer: VICTIM,
        explanation: `Wanjiku's email and password were in the 2025 "ShopperHub" breach, and she used the same password for the shop. One reused password was all it took. Her own normal login is the next morning at 09:0x from the office; she noticed nothing.`,
      },
      {
        id: 'ip',
        prompt: 'From which IP address did that successful login come?',
        kind: 'text',
        placeholder: '0.0.0.0',
        points: 10,
        hint: 'It is on the same success line in admin_auth.log, and in the access log at the same second.',
        learn: { courseId: 'net-fundamentals', module: 'TCP/IP Protocol Suite' },
        check: exact(ATTACK_IP),
        answer: `${ATTACK_IP} (at ${hhmmss(SUCCESS)} on Tue Dec 8)`,
        explanation: `${ATTACK_IP} is one of ${stuffingIps} addresses in the same range the bot rotated through. After logging in, the same IP went straight to /admin/users and /admin/settings/checkout.`,
      },
      {
        id: 'new-admin',
        prompt: 'The attacker created a new admin account. What is it called?',
        kind: 'text',
        placeholder: 'username',
        points: 10,
        hint: 'admin_audit.log records every change in the admin panel and who made it.',
        learn: { courseId: 'siem-log-analysis', module: 'Alert Rules & Correlation' },
        check: exact(NEW_ADMIN),
        answer: NEW_ADMIN,
        explanation: `${NEW_ADMIN} sounds like it belongs, and has an outside email address. It was used the next night from ${RETURN_IP} to check the checkout settings and the list of paid orders. Resetting Wanjiku's password alone would not lock the attacker out.`,
      },
      {
        id: 'skimmer',
        prompt: 'The attacker changed a checkout setting. Which domain does the code they added load from?',
        kind: 'text',
        placeholder: 'domain',
        points: 10,
        hint: 'Look for setting_changed in admin_audit.log. Ignore the owner’s own shipping-rate change.',
        learn: { courseId: 'net-fundamentals', module: 'DNS, DHCP & HTTP' },
        check: a => norm(a).replace(/^https?:\/\//, '').split('/')[0] === SKIMMER_HOST,
        answer: SKIMMER_HOST,
        explanation: `They added a <script> tag loading https://${SKIMMER_HOST}/jq.min.js to every checkout page, named to look like the jQuery library. A script like this reads what customers type in the card form and sends it to the attacker. It runs in the customer's browser, so the shop's own server logs never show the stolen card data leaving.`,
      },
      {
        id: 'orders',
        prompt: 'How many paid orders were placed while that script was on the checkout?',
        kind: 'text',
        placeholder: 'number',
        points: 15,
        hint: `The script was added at ${hhmmss(INJECT)} on Dec 8 and is still there. Find the line number of the first order after that time with grep -n, then count from there to the end: tail -n +LINE /var/log/shop/orders.log | wc -l`,
        learn: { courseId: 'os-basics', module: 'Linux Terminal Mastery' },
        check: a => norm(a).replace(/,/g, '') === String(ordersSinceInject),
        answer: String(ordersSinceInject),
        explanation: `Every customer who paid since ${hhmmss(INJECT)} on Dec 8 (${ordersSinceInject} orders) must be treated as having had their card stolen, not just the 23 the payment provider has seen so far. That list goes to the provider, so they can block and reissue cards.`,
      },
      {
        id: 'why',
        prompt: 'Why did the attacker have the right password?',
        kind: 'choice',
        choices: [
          'They guessed it after thousands of tries',
          'Wanjiku reused a password that leaked in another website’s breach',
          'They read it from the shop’s database',
          'Someone at the shop told them',
        ],
        points: 10,
        hint: 'Read notes/shop_admins.txt to the end.',
        learn: { courseId: 'intro-cybersec', module: 'Threat Landscape Overview' },
        check: a => a.startsWith('Wanjiku reused'),
        answer: 'Wanjiku reused a password that leaked in another website’s breach',
        explanation: `Her username was tried exactly once, and it worked first time. Credential stuffing only needs one reused password. MFA on the admin panel ("on the list") would have stopped this even with the right password.`,
      },
      {
        id: 'mitre',
        prompt: 'Which MITRE ATT&CK technique ID is credential stuffing?',
        kind: 'text',
        placeholder: 'T....',
        points: 10,
        hint: 'It is a sub-technique of Brute Force (T1110) on attack.mitre.org.',
        learn: { courseId: 'threat-intel', module: 'MITRE ATT&CK Framework' },
        check: a => /^t1110\.004$/.test(norm(a)),
        answer: 'T1110.004 (Brute Force: Credential Stuffing)',
        explanation: 'T1110.004. The new admin is T1136 (Create Account), and adding the skimming script is a form of T1059.007 (JavaScript) used to collect payment data (T1056.003, Web Portal Capture is close). Card skimming on checkout pages is often called Magecart.',
      },
    ],
    timeline: [
      { time: 'Tue 01:10', what: `A python-requests bot starts trying leaked email/password pairs on /admin/login, rotating through ${stuffingIps} IPs.`, evidence: 'access.log, admin_auth.log' },
      { time: hhmmss(SUCCESS), what: `${VICTIM}'s reused password works, from ${ATTACK_IP}.`, evidence: 'admin_auth.log' },
      { time: '02:35:10', what: `Creates the admin account ${NEW_ADMIN}.`, evidence: 'admin_audit.log' },
      { time: hhmmss(INJECT), what: `Adds a script from ${SKIMMER_HOST} to every checkout page.`, evidence: 'admin_audit.log' },
      { time: '02:40', what: 'Logs out. Every customer who pays from now on has their card details captured.', evidence: 'admin_auth.log' },
      { time: 'Tue 09:0x', what: 'Wanjiku logs in as usual from the office and notices nothing.', evidence: 'admin_auth.log' },
      { time: 'Wed 03:12', what: `${NEW_ADMIN} logs in from ${RETURN_IP} to check the script and the paid orders.`, evidence: 'admin_auth.log, access.log' },
      { time: 'Thu 09:30', what: `The payment provider links 23 fraud cases to the shop. ${ordersSinceInject} orders were placed while the script was live.`, evidence: 'email, orders.log' },
    ],
    reportPlaceholder: 'Summary: On Tuesday Dec 8 at 02:31 an attacker logged in to the shop admin …',
    reportChecklist: [
      { label: 'Says it was credential stuffing / password reuse', test: t => /stuff|reuse|reused/.test(t) },
      { label: `Names the account and IP (${VICTIM}, ${ATTACK_IP})`, test: t => t.includes('wanjiku') && t.includes(ATTACK_IP) },
      { label: `Names the skimming script's domain (${SKIMMER_HOST})`, test: t => t.includes(SKIMMER_HOST) },
      { label: `Gives the start time and number of affected orders (${ordersSinceInject})`, test: t => /0?2:3[18]/.test(t) && t.includes(String(ordersSinceInject)) },
      { label: `Mentions the extra admin account (${NEW_ADMIN})`, test: t => t.includes(NEW_ADMIN) },
      { label: 'Recommends MFA on the admin panel', test: t => /mfa|multi-factor|two-factor|2fa/.test(t) },
    ],
    report: [
      {
        heading: 'Summary',
        body: `On Tuesday Dec 8 at ${hhmmss(SUCCESS)} an attacker logged in to the Duka Crafts admin panel as ${VICTIM} from ${ATTACK_IP}, after a credential stuffing run (MITRE T1110.004) of about ${stuffingAttempts} login attempts from ${stuffingIps} IPs. Wanjiku had reused a password leaked in the 2025 ShopperHub breach. The attacker created a hidden admin account, ${NEW_ADMIN}, and at ${hhmmss(INJECT)} added a card-skimming script from ${SKIMMER_HOST} to the checkout page. It is still there.`,
      },
      {
        heading: 'Impact',
        body: `${ordersSinceInject} customers paid by card while the script was live, from 02:38 on Dec 8 to now. Their card details must be treated as stolen. 23 have already seen fraud. This is a card data breach: the payment provider, and possibly the data protection regulator and the customers, must be told.`,
      },
      {
        heading: 'Root cause',
        body: 'The admin panel had no MFA, the store manager reused a breached password, and the login page did not slow down or block a bot trying hundreds of accounts. Nothing alerted on admin changes to checkout scripts.',
      },
      {
        heading: 'Actions recommended',
        body: [
          `1. Remove the ${SKIMMER_HOST} script from checkout.footer_scripts now, and check every other setting and template for added code.`,
          `2. Delete ${NEW_ADMIN}. Reset ${VICTIM}'s and ${OWNER}'s passwords and sign out all admin sessions.`,
          `3. Send the payment provider the list of the ${ordersSinceInject} orders since 02:38 on Dec 8, so they can block and reissue the cards.`,
          '4. Turn on MFA for every admin account before the admin panel is used again.',
          '5. Rate-limit /admin/login, add a CAPTCHA after failures, and alert on many failed logins across many usernames.',
          '6. Add a Content Security Policy that only allows scripts from the shop itself and the payment provider, use Subresource Integrity for any third-party script, and alert on any change to checkout scripts.',
          '7. Move to the payment provider’s hosted payment page, so card details never touch the shop’s own pages.',
        ].join('\n'),
      },
    ],
    lessons: [
      'Look at the shape of failed logins. Many users with one try each, from many IPs, is credential stuffing, not brute force.',
      'One reused password is enough. MFA stops credential stuffing even when the password is right.',
      'User agents are a cheap clue. Admins use browsers, not python-requests.',
      'A skimmer runs in the customer’s browser. The server never sees the card data leave, so look for changes to what the page loads.',
      'Count everyone affected, not just the cases reported so far.',
      'Attackers add their own admin accounts. Reset the passwords and remove what they added.',
    ],
    practiceNext: [
      { name: 'TryHackMe: Splunk 101', url: 'https://tryhackme.com/room/splunk101', why: 'Practise searching web server logs in a real Splunk instance.' },
      { name: 'OWASP: Credential stuffing', url: 'https://owasp.org/www-community/attacks/Credential_stuffing', why: 'How the attack works and the defences that stop it.' },
      { name: 'PCI SSC: Skimming prevention', url: 'https://www.pcisecuritystandards.org/', why: 'What the card industry requires of shops that take card payments.' },
    ],
    workspace,
  };
}

