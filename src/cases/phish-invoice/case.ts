import {
  ATTACKER_IP, BEC_SUBJECT, FAKE_DOMAIN, FINANCE, HOST, ORG, PHISH_HOST, REAL_SUPPLIER, REPLY_TO, SEND_IP, SUBMITTED, TRAVEL_IP, VICTIM,
  epochMs, getEvidence,
} from './evidence';
import { InvestigationCase, Workspace, exact, norm } from '../types';
import { kvEvent } from '../spl';

const SOURCES = {
  mailgw: { index: 'email', sourcetype: 'mailgw', source: '/var/log/mailgw/messages.log' },
  mailbox: { index: 'email', sourcetype: 'mailbox_audit', source: '/var/log/mailbox/audit.log' },
  proxy: { index: 'proxy', sourcetype: 'web_proxy', source: '/var/log/proxy/access.log' },
  idp: { index: 'idp', sourcetype: 'idp_signin', source: '/var/log/idp/signins.log' },
} as const;

function workspace(): Workspace {
  const ev = getEvidence();
  return {
    files: ev.files,
    events: ev.logs.map(l => {
      const e = kvEvent(l.raw, SOURCES[l.kind]);
      e._time = epochMs(l.t);
      return e;
    }),
    user: 'analyst',
    host: HOST,
    startDir: '/home/analyst',
    banner: [
      `Connected to ${HOST}, the SOC analysis workstation.`,
      'The reported email is in reported/, and read-only copies of the mail, web proxy and sign-in logs are in /var/log.',
      'Type ls to see your files, or help for commands.',
      '',
    ],
    date: 'Tue Nov 17 11:30:04 UTC 2026',
    lsDate: 'Nov 17 11:29',
    tips: [
      '  grep -n "Content-Transfer-Encoding" reported/INV-88213_reported.eml',
      "  sed -n '40,45p' some_file | base64 -d",
      "  grep -o 'user=[^ ]*' /var/log/proxy/access.log | sort | uniq -c | sort -rn | head",
    ].join('\n'),
    firstFile: '/home/analyst/ticket.txt',
    siem: {
      label: 'Kestrel Logistics',
      timeRange: 'Nov 17 06:30 – 11:30',
      indexHint: 'email',
      examples: [
        'index=email sourcetype=mailgw',
        'index=email action=blocked | stats count by from',
        'index=proxy user=grace.otieno | table _time host url',
        'index=idp user=grace.otieno | table _time result src_ip country device',
      ],
      fields: ['action', 'from', 'to', 'subject', 'user', 'host', 'url', 'method', 'category', 'result', 'country', 'operation', 'src_ip'],
    },
  };
}

/** "Mary Wanjiru and daniel.ochieng@…" → ['mary.wanjiru', 'daniel.ochieng'] */
function people(answer: string) {
  return norm(answer)
    .split(/,|;|&|\band\b|\n/)
    .map(p => p.trim().replace(/@.*$/, '').replace(/\s+/g, '.'))
    .filter(Boolean);
}

const hostOf = (a: string) => norm(a).replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0];

export function phishInvoiceCase(): InvestigationCase {
  return {
    id: 'phish-invoice-inv-88213',
    title: 'The invoice that wasn’t',
    difficulty: 'Beginner',
    role: 'SOC Analyst (Tier 1)',
    minutes: 45,
    skills: ['Email headers', 'SPF / DKIM / DMARC', 'Decoding base64', 'Proxy and sign-in logs', 'Business email compromise'],
    prerequisites: ['intro-cybersec', 'net-fundamentals'],
    summary: 'The finance team got an urgent “overdue invoice” email. One person reported it. Find out who else fell for it, and what the attacker did next.',
    ticket: {
      id: 'INC-20517',
      priority: 'P2 · High',
      opened: 'Tue Nov 17 2026, 10:52',
      reporter: 'Grace Otieno, Accounts Payable',
      body:
        'I got an email from “Harbor & Pine” this morning saying invoice INV-88213 is overdue and must be paid today. We paid them last week, and the address looked a bit odd, so I did not click anything. ' +
        'I used the Report Phish button (copy is in reported/). I think the whole finance team got it.',
    },
    startHere: [
      'Read the reported email first: cat reported/INV-88213_reported.eml. The headers at the top tell you where it really came from.',
      'The button in the email is inside a base64 block. Find its line numbers with grep -n, print them with sed -n, and pipe them into base64 -d.',
      'The mail gateway log shows who received it, the proxy log shows who visited the link, and the sign-in log shows who logged in from where.',
      'The same logs are in the SIEM tab under index=email, index=proxy and index=idp.',
    ],
    questions: [
      {
        id: 'domain',
        prompt: 'The email pretends to come from Harbor & Pine. What domain did it really come from?',
        kind: 'text',
        placeholder: 'domain',
        points: 10,
        hint: `Compare the From: line of the email with the supplier's real domain in notes/approved_suppliers.txt. Look very closely at each letter.`,
        learn: { courseId: 'intro-cybersec', module: 'Common Attack Vectors' },
        check: a => hostOf(a.replace(/^.*@/, '')) === FAKE_DOMAIN,
        answer: FAKE_DOMAIN,
        explanation: `The real supplier is ${REAL_SUPPLIER}. The attacker registered ${FAKE_DOMAIN}, with a zero in place of the letter o. In most fonts it is very hard to see. The Reply-To also points somewhere else (${REPLY_TO}), so any reply goes to the attacker.`,
      },
      {
        id: 'send-ip',
        prompt: 'What is the IP address of the server that sent it?',
        kind: 'text',
        placeholder: '0.0.0.0',
        points: 10,
        hint: 'Read the Received: lines from the bottom up. The lowest one that names your own mail server (mx1) shows who handed it the message, with the IP in [brackets].',
        learn: { courseId: 'net-fundamentals', module: 'TCP/IP Protocol Suite' },
        check: exact(SEND_IP),
        answer: SEND_IP,
        explanation: `mx1.${ORG} received it from mail.${FAKE_DOMAIN} [${SEND_IP}]. The mail gateway log records the same src_ip for every copy, so you can block it and search for anything else it sent.`,
      },
      {
        id: 'spf',
        prompt: 'The email passed SPF. What does that actually prove?',
        kind: 'choice',
        choices: [
          'That the email really came from Harbor & Pine',
          `Only that ${SEND_IP} is allowed to send mail for ${FAKE_DOMAIN}, a domain the attacker controls`,
          'That the link in the email is safe to open',
          'That the mail gateway scanned it and found nothing wrong',
        ],
        points: 10,
        hint: 'SPF checks one thing: is this sending server listed in the DNS record of the domain in the envelope sender? Whose domain is that here?',
        learn: { courseId: 'net-fundamentals', module: 'DNS, DHCP & HTTP' },
        check: a => a.startsWith('Only that'),
        answer: `Only that ${SEND_IP} is allowed to send mail for ${FAKE_DOMAIN}`,
        explanation: 'SPF, DKIM and DMARC prove an email came from the domain it names. They say nothing about whether that domain is honest. Attackers set up SPF on their lookalike domains so their mail gets through. Here DKIM and DMARC were not set up at all, another sign of a domain made in a hurry.',
      },
      {
        id: 'link',
        prompt: 'The button says portal.harborpine.example. Which domain does it really go to?',
        kind: 'text',
        placeholder: 'domain',
        points: 10,
        hint: 'The HTML part of the email is base64. Find where it starts with grep -n base64 on the .eml file, print those lines with sed -n, and pipe them into base64 -d. Then look at the href="..." of the link.',
        learn: { courseId: 'net-fundamentals', module: 'DNS, DHCP & HTTP' },
        check: a => hostOf(a) === PHISH_HOST,
        answer: PHISH_HOST,
        explanation: `The text you see and the address the link opens are separate. The visible text said portal.${REAL_SUPPLIER}, but href pointed to ${PHISH_HOST}. The ?u= part at the end is base64 too: it decodes to the recipient's username, so the attacker knows exactly who clicked.`,
      },
      {
        id: 'recipients',
        prompt: 'How many people was the phishing email delivered to?',
        kind: 'text',
        placeholder: 'number',
        points: 10,
        hint: `The gateway writes one line per recipient. grep ${FAKE_DOMAIN} /var/log/mailgw/messages.log | grep -c "action=delivered". Why not just count every line with the domain?`,
        learn: { courseId: 'siem-log-analysis', module: 'Writing Search Queries' },
        check: a => norm(a) === String(FINANCE.length),
        answer: String(FINANCE.length),
        explanation: `It went to all ${FINANCE.length} people in finance. The same domain also appears in 14 clawback lines (the gateway pulling the copies back at 10:58) and in Grace's report, which is why counting every line gives the wrong number.`,
      },
      {
        id: 'submitted',
        prompt: 'Two people typed their password into the fake page. Who? (usernames, separated by a comma)',
        kind: 'text',
        placeholder: 'first.last, first.last',
        points: 15,
        hint: `Search the proxy log for ${PHISH_HOST}. Opening a page is a GET. Sending a form, like a login box, is a POST.`,
        learn: { courseId: 'net-fundamentals', module: 'DNS, DHCP & HTTP' },
        check: a => {
          const got = [...new Set(people(a))].sort();
          return got.length === SUBMITTED.length && got.every((p, i) => p === SUBMITTED[i]);
        },
        answer: SUBMITTED.join(', '),
        explanation: `Four people visited the page. peter.kamau only opened it (GET), and samuel.njoroge was blocked at 11:14. daniel.ochieng and ${VICTIM} each sent a POST to /verify, then got sent on to the real ${REAL_SUPPLIER} site so nothing looked wrong. Both passwords must be treated as stolen.`,
      },
      {
        id: 'account',
        prompt: 'The attacker tried both stolen passwords. Which account did they actually get into?',
        kind: 'text',
        placeholder: 'username',
        points: 10,
        hint: 'Search the sign-in log for both users. Look at result=, the country and the device.',
        learn: { courseId: 'siem-log-analysis', module: 'Incident Investigation with SIEM' },
        check: a => people(a)[0] === VICTIM,
        answer: VICTIM,
        explanation: `daniel.ochieng denied two MFA pushes at 09:38 that he had not asked for, so the attacker got nowhere. ${VICTIM} approved one at 09:41, probably thinking it was from the page she had just used. MFA only helps if people deny prompts they did not start.`,
      },
      {
        id: 'attacker-ip',
        prompt: 'What IP address did the attacker sign in from?',
        kind: 'text',
        placeholder: '0.0.0.0',
        points: 10,
        hint: `index=idp user=${VICTIM} | table _time result src_ip country device. One sign-in from abroad in this log is real: check notes/finance_team.txt before you decide.`,
        learn: { courseId: 'siem-log-analysis', module: 'Log Sources & Parsing' },
        check: exact(ATTACKER_IP),
        answer: ATTACKER_IP,
        explanation: `${ATTACKER_IP} (NL) from an unknown Linux device. The other foreign sign-in, ${TRAVEL_IP} in the UAE, is lucy.akinyi on leave in Dubai, using her own managed laptop. A foreign IP alone is not proof; the device and the timing are what give the attacker away.`,
      },
      {
        id: 'rule',
        prompt: 'What did the attacker set up in the mailbox so Mary would not notice?',
        kind: 'choice',
        choices: [
          'An inbox rule that hides emails about invoices, payments and bank details',
          'Forwarding of all her mail to an outside address',
          'A second MFA device on her account',
          'Nothing. They only read her email',
        ],
        points: 5,
        hint: `Search the mailbox audit log for ${VICTIM} and the attacker's IP.`,
        learn: { courseId: 'intro-cybersec', module: 'Threat Landscape Overview' },
        check: a => a.startsWith('An inbox rule'),
        answer: 'An inbox rule that hides emails about invoices, payments and bank details',
        explanation: `At 09:47 the attacker made a rule named "." that moves anything mentioning invoice, payment or bank into RSS Subscriptions and marks it read. At 10:05 they sent "${BEC_SUBJECT}" from her mailbox to ap-approvals, asking colleagues to pay a new bank account. Any reply would be hidden from Mary by the rule. This is business email compromise.`,
      },
      {
        id: 'mitre',
        prompt: 'Which MITRE ATT&CK technique ID describes how the attacker got in?',
        kind: 'text',
        placeholder: 'T....',
        points: 10,
        hint: 'Search attack.mitre.org for Phishing. There are sub-techniques for an attachment, a link, and a message sent through a service.',
        learn: { courseId: 'threat-intel', module: 'MITRE ATT&CK Framework' },
        check: a => /^t1566(\.002)?$/.test(norm(a)),
        answer: 'T1566.002 (Phishing: Spearphishing Link)',
        explanation: 'T1566 is Phishing, and .002 is the link variety. What the attacker did next also has IDs you could add to the report: T1078 Valid Accounts for the login, and T1564.008 Email Hiding Rules for the inbox rule.',
      },
    ],
    timeline: [
      { time: '08:31', what: `The real Harbor & Pine sends invoice INV-88102 from ${REAL_SUPPLIER}. Every check passes.`, evidence: 'mailgw' },
      { time: '09:12:40', what: `The fake invoice arrives for all ${FINANCE.length} finance staff from accounts@${FAKE_DOMAIN} (${SEND_IP}).`, evidence: 'mailgw, .eml' },
      { time: '09:20', what: 'peter.kamau opens the link and closes the page.', evidence: 'proxy' },
      { time: '09:25:37', what: 'daniel.ochieng enters his password (POST to /verify).', evidence: 'proxy' },
      { time: '09:32:48', what: `${VICTIM} enters her password.`, evidence: 'proxy' },
      { time: '09:38', what: `The attacker tries Daniel's account from ${ATTACKER_IP}. He denies two MFA prompts.`, evidence: 'idp' },
      { time: '09:41:17', what: `The attacker signs in as ${VICTIM}. She approves the MFA prompt.`, evidence: 'idp' },
      { time: '09:43 – 09:47', what: 'Reads 212 emails, searches for "invoice bank details", creates a hidden inbox rule.', evidence: 'mailbox audit' },
      { time: '10:05:51', what: 'Sends a fake "updated bank details" email to ap-approvals from Mary’s mailbox.', evidence: 'mailbox audit, mailgw' },
      { time: '10:51', what: 'Grace reports the email. The gateway re-checks the link and pulls all copies back at 10:58.', evidence: 'mailgw' },
      { time: '11:14', what: 'samuel.njoroge clicks his copy. The proxy now blocks the site.', evidence: 'proxy' },
    ],
    reportPlaceholder: 'Summary: On Nov 17 at 09:12 a phishing email …',
    reportChecklist: [
      { label: `Names the lookalike domain (${FAKE_DOMAIN})`, test: t => t.includes(FAKE_DOMAIN) },
      { label: `Says how many received it (${FINANCE.length})`, test: t => new RegExp(`\\b${FINANCE.length}\\b|fourteen`).test(t) },
      { label: 'Names both people who entered a password', test: t => /mary/.test(t) && /daniel/.test(t) },
      { label: `Gives the attacker's sign-in IP (${ATTACKER_IP})`, test: t => t.includes(ATTACKER_IP) },
      { label: 'Mentions the inbox rule and the fake bank details email', test: t => /rule/.test(t) && /bank/.test(t) },
      { label: 'Recommends resetting passwords and signing the attacker out', test: t => /reset|change/.test(t) && /session|sign(ed|ing)? (them |the attacker )?out|revoke/.test(t) },
    ],
    report: [
      {
        heading: 'Summary',
        body: `On Nov 17 at 09:12 a phishing email posing as the supplier Harbor & Pine reached all ${FINANCE.length} finance staff from the lookalike domain ${FAKE_DOMAIN} (sent from ${SEND_IP}, MITRE T1566.002). Its button led to ${PHISH_HOST}, a fake sign-in page. Two people entered their passwords: daniel.ochieng and ${VICTIM}. The attacker signed in to Mary's mailbox at 09:41 from ${ATTACKER_IP} after she approved an MFA prompt, created a hidden inbox rule, and at 10:05 emailed ap-approvals asking for a payment to new bank details.`,
      },
      {
        heading: 'Impact',
        body: `The attacker has had access to ${VICTIM}'s mailbox since 09:41, may still have it, and read 212 emails, which may include supplier and payment details. A fraudulent payment request was sent internally from a trusted account. Daniel's password is known to the attacker but his account was not accessed. No payment to the new bank details has been confirmed yet. This must be checked with the payments team today.`,
      },
      {
        heading: 'Root cause',
        body: `The lookalike domain was new and had valid SPF, so the gateway let it through. Users could not see the real link address, and one user approved an MFA prompt they had not started. Nothing alerts on new inbox rules created from unfamiliar devices.`,
      },
      {
        heading: 'Actions recommended',
        body: [
          `1. Tell payments not to act on "${BEC_SUBJECT}", and check whether any payment has gone to new bank details.`,
          `2. Reset the passwords of ${VICTIM} and daniel.ochieng, sign out all their sessions, and re-register their MFA.`,
          `3. Delete the "." inbox rule from Mary's mailbox and move hidden emails back to her inbox.`,
          `4. Block ${FAKE_DOMAIN}, ${PHISH_HOST}, ${SEND_IP} and ${ATTACKER_IP}. Search for any other mail or sign-ins involving them.`,
          '5. Switch MFA to number matching, so people must type a code shown on the sign-in screen instead of tapping Approve.',
          '6. Alert on inbox rules created from a new device or country, and tag external email that comes from domains similar to known suppliers.',
          '7. Thank Grace. Her report is what got the email pulled back from everyone else.',
        ].join('\n'),
      },
    ],
    lessons: [
      'SPF, DKIM and DMARC passing only proves who owns the domain, not that it is honest. Always compare the domain itself to the real one.',
      'What a link says and where it goes are separate. Check the href, not the text.',
      'Count carefully. The same message shows up in delivered, reported and clawback lines; filter on the action you mean.',
      'A visit (GET) is not the same as a stolen password (POST). That difference decides whose password must be reset.',
      'A foreign sign-in can be innocent. Device, timing and what happens next tell the real story.',
      'Attackers who get into a mailbox often hide their tracks with inbox rules, then use the trusted account to ask for money.',
      'The person who reported it saved the day. Make reporting easy and thank people for it.',
    ],
    practiceNext: [
      { name: 'Blue Team Labs Online', url: 'https://blueteamlabs.online/', why: 'Free phishing analysis challenges with real email files.' },
      { name: 'LetsDefend', url: 'https://letsdefend.io/', why: 'A practice SOC where phishing alerts arrive in a queue, like a real shift.' },
      { name: 'MITRE ATT&CK: Spearphishing Link', url: 'https://attack.mitre.org/techniques/T1566/002/', why: 'How real groups use this technique, and how to detect and stop it.' },
    ],
    workspace,
  };
}
