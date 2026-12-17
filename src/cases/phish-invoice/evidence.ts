// Evidence for "The invoice that wasn't".
//
// One morning at a fictional logistics company, Kestrel Logistics. Logs are
// generated from a fixed seed, so everyone sees the same evidence. Every
// domain ends in .example and every public IP comes from the ranges reserved
// for documentation, so nothing here points at anyone real.

export const HOST = 'soc-ws-07';
export const ORG = 'kestrellogistics.example';
export const REAL_SUPPLIER = 'harborpine.example';
export const FAKE_DOMAIN = 'harb0rpine.example';
export const REPLY_TO = 'harborpine.accounts@mailbox.example';
export const SEND_IP = '203.0.113.77';
export const PHISH_HOST = 'hp-invoices.example';
export const ATTACKER_IP = '198.51.100.66';
export const TRAVEL_IP = '198.51.100.200';
export const OFFICE_IP = '192.0.2.10';
export const VICTIM = 'mary.wanjiru';
export const SUBMITTED = ['daniel.ochieng', 'mary.wanjiru'];
export const CLICKED = ['peter.kamau', 'daniel.ochieng', 'mary.wanjiru', 'samuel.njoroge'];
export const SUBJECT = 'Overdue: Invoice INV-88213 - payment required today';
export const BEC_SUBJECT = 'RE: Overdue: Invoice INV-88213 - updated bank details';

export const FINANCE = [
  'grace.otieno', 'mary.wanjiru', 'daniel.ochieng', 'peter.kamau', 'samuel.njoroge', 'lucy.akinyi', 'ann.mutua',
  'brian.kiprop', 'faith.chebet', 'kevin.omondi', 'joy.wambui', 'collins.barasa', 'esther.nyambura', 'victor.mwangi',
];
const OTHERS = [
  'john.mutiso', 'rose.atieno', 'paul.kariuki', 'nancy.wairimu', 'george.odhiambo', 'irene.jeptoo', 'moses.kibet',
  'agnes.muthoni', 'dennis.otieno', 'caroline.njeri', 'eric.maina', 'sharon.adhiambo', 'tom.kiplagat', 'linda.wangari',
  'felix.onyango', 'mercy.kemunto', 'hassan.ali', 'diana.cherono', 'philip.gitau', 'beatrice.nduta', 'stephen.ouma',
  'janet.mumbi', 'oscar.rotich', 'naomi.wanjiku', 'isaac.mugo', 'winnie.auma',
];
export const STAFF = [...FINANCE, ...OTHERS];
const REMOTE: Record<string, string> = {
  'kevin.omondi': '203.0.113.151',
  'paul.kariuki': '203.0.113.163',
  'irene.jeptoo': '203.0.113.170',
  'oscar.rotich': '203.0.113.188',
  'lucy.akinyi': TRAVEL_IP,
};

export interface PhishEvidence {
  files: Record<string, string>;
  logs: { kind: 'mailgw' | 'proxy' | 'idp' | 'mailbox'; t: number; raw: string }[];
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Seconds since midnight UTC, Tue Nov 17 2026. */
const at = (h: number, m: number, s = 0) => h * 3600 + m * 60 + s;
const iso = (t: number) => `2026-11-17T${pad(Math.floor(t / 3600))}:${pad(Math.floor((t % 3600) / 60))}:${pad(t % 60)}Z`;
export const epochMs = (t: number) => Date.UTC(2026, 10, 17) + t * 1000;
const START = at(6, 30);
const END = at(11, 29, 30);

const b64 = (s: string) => btoa(s);
const wrap76 = (s: string) => (s.match(/.{1,76}/g) ?? []).join('\n');
const token = (user: string) => b64(user).replace(/=+$/, '');
const mail = (u: string) => `${u}@${ORG}`;

// ─── Generator ──────────────────────────────────────────────────────────────

let cached: PhishEvidence | null = null;

export function getEvidence(): PhishEvidence {
  if (cached) return cached;
  const rnd = mulberry32(20261117);
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const hex = (n: number) => Array.from({ length: n }, () => '0123456789abcdef'[int(0, 15)]).join('');

  const logs: PhishEvidence['logs'] = [];
  const add = (kind: PhishEvidence['logs'][number]['kind'], t: number, body: string) =>
    logs.push({ kind, t, raw: `${iso(t)} ${kind}: ${body}` });

  const ws: Record<string, string> = {};
  FINANCE.forEach((u, i) => (ws[u] = `10.30.2.${21 + i}`));
  OTHERS.forEach((u, i) => (ws[u] = `10.30.1.${21 + i}`));
  const publicIp = (u: string) => REMOTE[u] ?? OFFICE_IP;
  const proxyIp = (u: string) => REMOTE[u] ?? ws[u];
  const dayStart: Record<string, number> = {};
  for (const u of STAFF) dayStart[u] = at(7, int(25, 59), int(0, 59)) + (rnd() < 0.3 ? 3600 : 0);
  dayStart['grace.otieno'] = at(7, 58, 12);
  dayStart['mary.wanjiru'] = at(8, 2, 40);
  dayStart['lucy.akinyi'] = at(6, 48, 5); // Dubai is three hours ahead

  // ── Sign-ins (identity provider) ──
  const deviceOf = (u: string) => `KL-LT-${String(STAFF.indexOf(u) + 101).padStart(3, '0')}`;
  for (const u of STAFF) {
    const t0 = dayStart[u];
    const country = u === 'lucy.akinyi' ? 'AE' : 'KE';
    if (rnd() < 0.12) add('idp', t0 - int(20, 90), `event=signin user=${u} result=failure reason=bad_password src_ip=${publicIp(u)} country=${country} app="Kestrel Mail" device="Managed laptop ${deviceOf(u)}"`);
    add('idp', t0, `event=signin user=${u} result=success src_ip=${publicIp(u)} country=${country} app="Kestrel Mail" mfa=push_approved device="Managed laptop ${deviceOf(u)}"`);
    if (rnd() < 0.55) add('idp', t0 + int(600, 7000), `event=signin user=${u} result=success src_ip=${publicIp(u)} country=${country} app="${pick(['Kestrel ERP', 'Kestrel Intranet', 'Kestrel HR'])}" mfa=remembered device="Managed laptop ${deviceOf(u)}"`);
  }
  // The attacker tries the two stolen passwords.
  const unknown = 'device="Unknown (Linux)" ua="Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"';
  add('idp', at(9, 38, 5), `event=signin user=daniel.ochieng result=failure reason=mfa_denied src_ip=${ATTACKER_IP} country=NL app="Kestrel Mail" mfa=push_denied ${unknown}`);
  add('idp', at(9, 38, 51), `event=signin user=daniel.ochieng result=failure reason=mfa_denied src_ip=${ATTACKER_IP} country=NL app="Kestrel Mail" mfa=push_denied ${unknown}`);
  add('idp', at(9, 41, 17), `event=signin user=${VICTIM} result=success src_ip=${ATTACKER_IP} country=NL app="Kestrel Mail" mfa=push_approved ${unknown}`);

  // ── Mailbox audit ──
  for (const u of STAFF) {
    let t = dayStart[u] + int(20, 200);
    while (t < END) {
      const op = rnd();
      if (op < 0.6) add('mailbox', t, `operation=MailItemsAccessed user=${u} client_ip=${publicIp(u)} items=${int(1, 14)} client="Outlook"`);
      else if (op < 0.85) add('mailbox', t, `operation=Send user=${u} client_ip=${publicIp(u)} client="Outlook"`);
      else add('mailbox', t, `operation=MoveToDeletedItems user=${u} client_ip=${publicIp(u)} items=${int(1, 6)} client="Outlook"`);
      t += int(1500, 4200);
    }
  }
  add('mailbox', at(8, 5, 33), `operation=New-InboxRule user=peter.kamau client_ip=${OFFICE_IP} rule_name="Newsletters" conditions="FromAddressContainsWords: newsletter" actions="MoveToFolder: Newsletters" client="Outlook"`);
  add('mailbox', at(9, 43, 30), `operation=MailItemsAccessed user=${VICTIM} client_ip=${ATTACKER_IP} items=212 client="Browser"`);
  add('mailbox', at(9, 45, 2), `operation=SearchQueryInitiated user=${VICTIM} client_ip=${ATTACKER_IP} query="invoice bank details" client="Browser"`);
  add('mailbox', at(9, 47, 3), `operation=New-InboxRule user=${VICTIM} client_ip=${ATTACKER_IP} rule_name="." conditions="SubjectOrBodyContainsWords: invoice;payment;bank" actions="MoveToFolder: RSS Subscriptions; MarkAsRead" client="Browser"`);
  add('mailbox', at(10, 5, 50), `operation=Send user=${VICTIM} client_ip=${ATTACKER_IP} subject="${BEC_SUBJECT}" client="Browser"`);

  // ── Mail gateway ──
  const partners = [
    { from: 'noreply@kra-portal.example', ip: '192.0.2.51', subjects: ['Your monthly return reminder', 'Payment confirmation'] },
    { from: 'orders@savanna-freight.example', ip: '192.0.2.62', subjects: ['Shipment SF-{n} booked', 'Delivery note SF-{n}', 'Container release SF-{n}'] },
    { from: 'support@ledgerly.example', ip: '192.0.2.73', subjects: ['Your Ledgerly weekly summary', 'New login to Ledgerly'] },
    { from: 'news@logistics-weekly.example', ip: '198.51.100.12', subjects: ['This week in East African logistics', 'Port congestion update'] },
    { from: 'billing@coastal-fuel.example', ip: '198.51.100.21', subjects: ['Statement for October', 'Fuel card invoice CF-{n}'] },
    { from: 'hr@benefits-hub.example', ip: '198.51.100.30', subjects: ['Open enrolment closes Friday', 'Your benefits summary'] },
    { from: 'notifications@calendar-cloud.example', ip: '192.0.2.88', subjects: ['Invitation: Weekly ops sync', 'Updated invitation: Supplier review'] },
    { from: 'accounts@nyali-packaging.example', ip: '198.51.100.37', subjects: ['Invoice NP-{n} attached', 'Remittance received, thank you'] },
  ];
  const internalSubjects = ['Re: Truck schedule', 'Fleet maintenance this week', 'Re: Q4 budget', 'Lunch order', 'Re: Customer complaint #{n}', 'Minutes from ops call', 'Re: Leave request', 'Updated rota'];
  const spam = ['Congratulations! You have won', 'Your parcel is waiting', 'Cheap SEO services', 'Crypto profits guaranteed', 'Re: your account is suspended'];
  const sub = (s: string) => s.replace('{n}', String(int(10000, 99999)));
  const msgid = () => `${hex(8)}.${hex(4)}`;

  for (let i = 0; i < 360; i++) {
    const t = int(START, END);
    const p = pick(partners);
    const rcpts = Array.from({ length: rnd() < 0.7 ? 1 : int(2, 3) }, () => pick(STAFF));
    const id = msgid();
    const s = sub(pick(p.subjects));
    for (const r of new Set(rcpts))
      add('mailgw', t, `msgid=${id} direction=inbound action=delivered from=${p.from} to=${mail(r)} subject="${s}" src_ip=${p.ip} spf=pass dkim=pass dmarc=pass urls=${int(0, 4)} attachments=${int(0, 1)} verdict=clean`);
  }
  for (let i = 0; i < 70; i++) {
    const t = int(START, END);
    const junk = `${pick(['promo', 'win', 'alert', 'info', 'deals'])}@${pick(['mega-prizes', 'fastparcel-track', 'seo-bros', 'coinmoon', 'acct-verify'])}${int(1, 99)}.example`;
    add('mailgw', t, `msgid=${msgid()} direction=inbound action=blocked from=${junk} to=${mail(pick(STAFF))} subject="${pick(spam)}" src_ip=203.0.113.${int(20, 60)} spf=${pick(['fail', 'softfail', 'none'])} dkim=none dmarc=fail urls=${int(1, 6)} attachments=0 verdict=spam`);
  }
  for (let i = 0; i < 190; i++) {
    const t = int(at(7, 40), END);
    const from = pick(STAFF);
    const to = pick(STAFF.filter(x => x !== from));
    add('mailgw', t, `msgid=${msgid()} direction=internal action=delivered from=${mail(from)} to=${mail(to)} subject="${sub(pick(internalSubjects))}" client_ip=${publicIp(from)} urls=0 attachments=${int(0, 1)} verdict=clean`);
  }
  // The real supplier's invoice, earlier that morning.
  add('mailgw', at(8, 31, 12), `msgid=${msgid()} direction=inbound action=delivered from=accounts@${REAL_SUPPLIER} to=${mail('grace.otieno')} subject="Invoice INV-88102 from Harbor & Pine Supplies" src_ip=192.0.2.45 spf=pass dkim=pass dmarc=pass urls=0 attachments=1 verdict=clean`);
  // The phishing run: one line per recipient.
  const phishId = '7731.hp9q';
  FINANCE.forEach((u, i) => {
    add('mailgw', at(9, 12, 40) + i * 3, `msgid=${phishId}.${i + 1} direction=inbound action=delivered from=accounts@${FAKE_DOMAIN} to=${mail(u)} subject="${SUBJECT}" src_ip=${SEND_IP} spf=pass dkim=none dmarc=none urls=1 attachments=0 verdict=clean`);
  });
  // The attacker writes to the approvals list from Mary's mailbox.
  add('mailgw', at(10, 5, 51), `msgid=${msgid()} direction=internal action=delivered from=${mail(VICTIM)} to=ap-approvals@${ORG} subject="${BEC_SUBJECT}" client_ip=${ATTACKER_IP} urls=0 attachments=1 verdict=clean`);
  add('mailgw', at(10, 51, 40), `msgid=${phishId}.1 direction=inbound action=user_reported from=accounts@${FAKE_DOMAIN} to=${mail('grace.otieno')} subject="${SUBJECT}" reporter=grace.otieno`);
  // The gateway re-checks the link after the report and pulls the copies back.
  FINANCE.forEach((u, i) => {
    add('mailgw', at(10, 58, 20) + i, `msgid=${phishId}.${i + 1} direction=inbound action=clawback from=accounts@${FAKE_DOMAIN} to=${mail(u)} subject="${SUBJECT}" reason="url reclassified: phishing"`);
  });

  // ── Web proxy ──
  const sites = [
    { host: 'erp.kestrellogistics.example', cat: 'Business', paths: ['/', '/orders', '/orders/{n}', '/inventory', '/reports/daily'] },
    { host: 'intranet.kestrellogistics.example', cat: 'Business', paths: ['/', '/news', '/hr/leave', '/it/helpdesk'] },
    { host: 'mail.kestrellogistics.example', cat: 'Webmail', paths: ['/owa/', '/owa/inbox', '/owa/calendar'] },
    { host: 'sso.kestrellogistics.example', cat: 'Business', paths: ['/login', '/session'] },
    { host: 'www.search.example', cat: 'Search Engines', paths: ['/search?q=container+rates', '/search?q=kra+deadline', '/search?q=fuel+prices'] },
    { host: 'news.daily.example', cat: 'News', paths: ['/', '/business', '/sport', '/world'] },
    { host: 'ib.savannabank.example', cat: 'Finance', paths: ['/login', '/accounts', '/payments/new', '/statements'] },
    { host: 'ledgerly.example', cat: 'Business', paths: ['/app', '/app/invoices', '/app/reports'] },
    { host: 'cdn.static.example', cat: 'Content Delivery', paths: ['/js/app.js', '/css/site.css', '/img/logo.png'] },
    { host: 'video.stream.example', cat: 'Streaming Media', paths: ['/watch?v={n}', '/'] },
    { host: 'social.example', cat: 'Social Networking', paths: ['/', '/feed', '/messages'] },
    { host: 'weather.example', cat: 'News', paths: ['/nairobi', '/mombasa'] },
  ];
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
  for (const u of STAFF) {
    let t = dayStart[u] + int(30, 300);
    while (t < END) {
      const s = pick(sites);
      if (s.cat === 'Finance' && !FINANCE.includes(u) && rnd() < 0.8) {
        t += int(30, 400);
        continue;
      }
      const method = s.host.startsWith('erp') && rnd() < 0.25 ? 'POST' : 'GET';
      add('proxy', t, `user=${u} src_ip=${proxyIp(u)} method=${method} host=${s.host} url="${sub(pick(s.paths))}" status=${pick([200, 200, 200, 200, 304, 302])} bytes=${int(400, 90000)} category="${s.cat}" action=allowed ua="${ua}"`);
      t += int(60, 520);
    }
  }
  const phishReq = (t: number, u: string, method: string, url: string, status: number, bytes: number, cat: string, action: string) =>
    add('proxy', t, `user=${u} src_ip=${proxyIp(u)} method=${method} host=${PHISH_HOST} url="${url}" status=${status} bytes=${bytes} category="${cat}" action=${action} ua="${ua}"`);
  const landing = (u: string) => `/inv/88213?u=${token(u)}`;
  const nrd = 'Newly Registered Domain';
  // Peter opens the page and closes it.
  phishReq(at(9, 20, 14), 'peter.kamau', 'GET', landing('peter.kamau'), 200, 18233, nrd, 'allowed');
  phishReq(at(9, 20, 15), 'peter.kamau', 'GET', '/inv/assets/logo.png', 200, 6120, nrd, 'allowed');
  // Daniel types his password; the page sends him on to the real supplier site.
  phishReq(at(9, 24, 51), 'daniel.ochieng', 'GET', landing('daniel.ochieng'), 200, 18233, nrd, 'allowed');
  phishReq(at(9, 24, 52), 'daniel.ochieng', 'GET', '/inv/assets/logo.png', 200, 6120, nrd, 'allowed');
  phishReq(at(9, 25, 37), 'daniel.ochieng', 'POST', '/inv/88213/verify', 302, 412, nrd, 'allowed');
  add('proxy', at(9, 25, 38), `user=daniel.ochieng src_ip=${proxyIp('daniel.ochieng')} method=GET host=www.${REAL_SUPPLIER} url="/" status=200 bytes=40211 category="Business" action=allowed ua="${ua}"`);
  // Mary does the same.
  phishReq(at(9, 31, 2), VICTIM, 'GET', landing(VICTIM), 200, 18233, nrd, 'allowed');
  phishReq(at(9, 31, 3), VICTIM, 'GET', '/inv/assets/logo.png', 200, 6120, nrd, 'allowed');
  phishReq(at(9, 32, 48), VICTIM, 'POST', '/inv/88213/verify', 302, 412, nrd, 'allowed');
  add('proxy', at(9, 32, 49), `user=${VICTIM} src_ip=${proxyIp(VICTIM)} method=GET host=www.${REAL_SUPPLIER} url="/" status=200 bytes=40211 category="Business" action=allowed ua="${ua}"`);
  // After the gateway reclassified the link, the proxy blocks it.
  phishReq(at(11, 14, 20), 'samuel.njoroge', 'GET', landing('samuel.njoroge'), 403, 0, 'Phishing', 'blocked');

  logs.sort((a, b) => a.t - b.t || a.raw.localeCompare(b.raw));
  const byKind = (k: string) => logs.filter(l => l.kind === k).map(l => l.raw).join('\n') + '\n';

  // ── The reported email ──
  const html = [
    '<html><body style="font-family:Arial,sans-serif;font-size:14px">',
    '<p>Dear Customer,</p>',
    '<p>Our records show invoice <b>INV-88213</b> for <b>KES 1,284,500.00</b> is now 14 days overdue.',
    'To avoid suspension of your account and a late fee, please review and settle the invoice today.</p>',
    `<p><a href="https://${PHISH_HOST}${landing('grace.otieno')}" style="background:#1d4ed8;color:#fff;padding:10px 18px;text-decoration:none">`,
    `https://portal.${REAL_SUPPLIER}/invoices/INV-88213</a></p>`,
    '<p>Regards,<br>Accounts Receivable<br>Harbor &amp; Pine Supplies</p>',
    '</body></html>',
  ].join('\n');
  const eml = [
    `Return-Path: <bounce@${FAKE_DOMAIN}>`,
    `Received: from mx1.${ORG} (10.30.0.25) by mail.${ORG} with SMTP;`,
    '        Tue, 17 Nov 2026 09:12:44 +0000',
    `Received: from mail.${FAKE_DOMAIN} (mail.${FAKE_DOMAIN} [${SEND_IP}])`,
    `        by mx1.${ORG} with ESMTPS id 4Xk2Pq1vZ8`,
    `        for <${mail('grace.otieno')}>; Tue, 17 Nov 2026 09:12:43 +0000`,
    `Authentication-Results: mx1.${ORG};`,
    `        spf=pass (domain of bounce@${FAKE_DOMAIN} designates ${SEND_IP} as permitted sender) smtp.mailfrom=${FAKE_DOMAIN};`,
    '        dkim=none (message not signed);',
    `        dmarc=none (no DMARC record found) header.from=${FAKE_DOMAIN}`,
    `From: "Harbor & Pine Supplies - Accounts" <accounts@${FAKE_DOMAIN}>`,
    `Reply-To: ${REPLY_TO}`,
    `To: ${mail('grace.otieno')}`,
    `Subject: ${SUBJECT}`,
    'Date: Tue, 17 Nov 2026 09:12:39 +0000',
    `Message-ID: <20261117091239.7731@${FAKE_DOMAIN}>`,
    'MIME-Version: 1.0',
    'X-Mailer: PHPMailer 6.8.1',
    'Content-Type: multipart/alternative; boundary="b1_q8Zr"',
    '',
    '--b1_q8Zr',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    'Dear Customer,',
    '',
    'Our records show invoice INV-88213 for KES 1,284,500.00 is now 14 days overdue.',
    'To avoid suspension of your account and a late fee, please review and settle',
    'the invoice today using the secure button in this email.',
    '',
    'Regards,',
    'Accounts Receivable',
    'Harbor & Pine Supplies',
    '',
    '--b1_q8Zr',
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(html)),
    '',
    '--b1_q8Zr--',
    '',
  ].join('\n');

  const team = [
    'Finance team, Kestrel Logistics                       (from HR, updated Nov 2026)',
    '',
    'user              role                         notes',
    ...FINANCE.map(u => {
      const role: Record<string, string> = {
        'grace.otieno': 'Accounts Payable clerk',
        'mary.wanjiru': 'Accounts Payable clerk',
        'daniel.ochieng': 'Accounts Payable clerk',
        'peter.kamau': 'Accounts Receivable',
        'samuel.njoroge': 'Payroll officer',
        'lucy.akinyi': 'Finance manager',
        'kevin.omondi': 'Management accountant',
      };
      const note: Record<string, string> = {
        'lucy.akinyi': 'On leave, travelling in Dubai 16-20 Nov. Has her work laptop.',
        'kevin.omondi': 'Works from home Tue/Thu.',
        'mary.wanjiru': 'Approves supplier payments up to KES 2M.',
      };
      return `${u.padEnd(18)}${(role[u] ?? 'Finance assistant').padEnd(29)}${note[u] ?? ''}`.trimEnd();
    }),
    '',
    'Distribution list ap-approvals@' + ORG + ' = all Accounts Payable staff + lucy.akinyi',
    '',
  ].join('\n');

  const suppliers = [
    'Approved suppliers (Accounts Payable)                      updated 2026-10-02',
    '',
    'supplier                    email domain              bank details last verified',
    `Harbor & Pine Supplies      ${REAL_SUPPLIER.padEnd(26)}2026-06-14 (call-back to number on file)`,
    'Savanna Freight             savanna-freight.example   2026-03-30 (call-back to number on file)',
    'Coastal Fuel                coastal-fuel.example      2026-08-11 (call-back to number on file)',
    'Nyali Packaging             nyali-packaging.example   2026-05-02 (call-back to number on file)',
    '',
    'Rule: a change to a supplier\'s bank details must be confirmed by phone, using',
    'the number we already hold. Never use a number or link from the email asking',
    'for the change.',
    '',
  ].join('\n');

  const ticket = [
    'INC-20517  P2 · High  Opened Tue Nov 17 2026, 10:52',
    'Reporter: Grace Otieno, Accounts Payable',
    '',
    'I got an email from "Harbor & Pine" this morning saying invoice INV-88213 is',
    'overdue and must be paid today. We paid them last week, and the address looked',
    'a bit odd, so I did not click anything. I used the Report Phish button (copy is',
    'in reported/). I think the whole finance team got it.',
    '',
    'SOC note: you have read-only copies of the mail gateway, web proxy, sign-in',
    'and mailbox audit logs for 06:30-11:30 today in /var/log.',
    '',
  ].join('\n');

  cached = {
    logs,
    files: {
      '/home/analyst/ticket.txt': ticket,
      '/home/analyst/reported/INV-88213_reported.eml': eml,
      '/home/analyst/notes/finance_team.txt': team,
      '/home/analyst/notes/approved_suppliers.txt': suppliers,
      '/var/log/mailgw/messages.log': byKind('mailgw'),
      '/var/log/proxy/access.log': byKind('proxy'),
      '/var/log/idp/signins.log': byKind('idp'),
      '/var/log/mailbox/audit.log': byKind('mailbox'),
    },
  };
  return cached;
}
