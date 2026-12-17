// Evidence for "Data walking out the door".
//
// A week at a fictional structural engineering firm, Simba Engineering. A
// departing engineer, the logs of six systems, and one colleague whose heavy
// file use is completely normal. Domains end in .example and public IPs come
// from the documentation ranges.

import { GenLog, clock, fileOf, rng } from '../gen';

export const DOMAIN = 'simbaeng.example';
export const SUSPECT = 'dennis.waweru';
export const LEAD = 'joseph.kiprono';
export const PROJECT = 'Athi-River-Bridge';
export const OWN_PROJECT = 'Nyali-Footbridge';
export const HOME_IP = '198.51.100.23';
export const VPN_IP = '10.8.0.44';
export const LAPTOP = 'SIM-LT-044';
export const ARCHIVE = 'holiday_photos.zip';
export const UPLOAD_HOST = 'upload.filedrop.example';
export const USB_SERIAL = '4C530001230817109384';
export const PERSONAL_EMAIL = 'dennis.w.1990@mail.example';

/** Days are counted from Thursday Dec 10 2026. Monday Dec 14 is day 4. */
export const C = clock(2026, 12, 10);
const { at } = C;
export const BADGE_OUT = at(4, 17, 32, 18);
export const VPN_ON = at(4, 21, 48, 2);
export const UPLOAD = at(4, 22, 58, 31);
const END = at(6, 9, 0);

type Kind = 'fs' | 'vpn' | 'proxy' | 'edr' | 'mail' | 'badge';
export interface InsiderEvidence {
  files: Record<string, string>;
  logs: GenLog<Kind>[];
}

const PROJECTS: Record<string, { members: string[]; folders: string[]; files: string[] }> = {
  [PROJECT]: {
    members: [LEAD, 'grace.njeri', 'peter.mwangi'],
    folders: ['Drawings', 'Calculations', 'BoQ', 'Tender', 'Site-Survey'],
    files: ['ARB-S-1{n}_pier_details.dwg', 'ARB-S-2{n}_deck_layout.dwg', 'load_case_{n}.xlsx', 'pile_design_{n}.pdf', 'Athi_River_Bridge_BoQ_v{n}.xlsx', 'tender_pricing_{n}.xlsx', 'survey_point_{n}.csv'],
  },
  [OWN_PROJECT]: {
    members: [SUSPECT, 'ann.chebet'],
    folders: ['Drawings', 'Calculations', 'Correspondence'],
    files: ['NFB-S-1{n}_span.dwg', 'handrail_calc_{n}.xlsx', 'rfi_{n}.pdf'],
  },
  'Thika-Road-Interchange': {
    members: ['samuel.otieno', 'mercy.atieno', 'brian.kamau', 'faith.wambui'],
    folders: ['Drawings', 'Calculations', 'Traffic'],
    files: ['TRI-S-1{n}_ramp.dwg', 'retaining_wall_{n}.xlsx', 'traffic_count_{n}.csv'],
  },
  'Kisumu-Port-Warehouse': {
    members: ['james.odhiambo', 'lilian.akoth', 'kevin.mutiso'],
    folders: ['Drawings', 'Calculations'],
    files: ['KPW-S-1{n}_portal_frame.dwg', 'roof_purlins_{n}.xlsx'],
  },
  'Mombasa-Grain-Silo': {
    members: ['halima.said', 'omar.bakari', 'esther.wairimu'],
    folders: ['Drawings', 'Calculations', 'Geotech'],
    files: ['MGS-S-1{n}_silo_wall.dwg', 'foundation_raft_{n}.xlsx', 'borehole_{n}.pdf'],
  },
};
const STAFF = [...new Set(Object.values(PROJECTS).flatMap(p => p.members)), 'irene.mumbi', 'paul.njoroge'];
const ip = (u: string) => `10.40.3.${10 + STAFF.indexOf(u)}`;
const host = (u: string) => (u === SUSPECT ? LAPTOP : `SIM-LT-0${String(10 + STAFF.indexOf(u)).padStart(2, '0')}`);

let cached: InsiderEvidence | null = null;
let facts = { suspectReads: 0, leadReads: 0, uploadBytes: 0 };
export function countedFacts() {
  getEvidence();
  return facts;
}

export function getEvidence(): InsiderEvidence {
  if (cached) return cached;
  const { rnd, int, pick, hex } = rng(20261214);
  const logs: GenLog<Kind>[] = [];
  const log = (kind: Kind, t: number, proc: string, body: string) => logs.push({ kind, t, raw: `${C.iso(t)} ${proc}: ${body}` });
  const fsRead = (t: number, user: string, src: string, project: string, op = 'file_read') => {
    const p = PROJECTS[project];
    const f = pick(p.files).replace('{n}', String(int(1, 99)).padStart(2, '0'));
    log('fs', t, 'fs-audit', `host=FS02 event=${op} user=${user} src_ip=${src} share=Projects path="\\\\FS02\\Projects\\${project}\\${pick(p.folders)}\\${f}" bytes=${int(40_000, 9_000_000)}`);
  };
  const WEEKDAYS = [0, 1, 4, 5, 6];

  // ── An ordinary week for everyone ──
  for (const day of WEEKDAYS) {
    for (const u of STAFF) {
      if (day === 6 && rnd() < 0.3) continue;
      const tin = at(day, 7, 40 + int(0, 50), int(0, 59));
      const tout = at(day, 17, int(0, 50), int(0, 59));
      const door = `door=Main-Entrance badge_id=SB-${1000 + STAFF.indexOf(u)}`;
      log('badge', tin, 'badge', `${door} direction=in user=${u} result=granted`);
      if (day !== 6) log('badge', u === SUSPECT && day === 4 ? BADGE_OUT : tout, 'badge', `${door} direction=out user=${u} result=granted`);
      const dayEnd = day === 6 ? Math.min(END, at(6, 9, 0)) : tout;
      // Files from their own projects.
      const mine = Object.entries(PROJECTS).filter(([, p]) => p.members.includes(u)).map(([k]) => k);
      const n = u === LEAD ? int(55, 75) : mine.length ? int(8, 22) : 0;
      for (let i = 0; i < n; i++) {
        const t = int(tin + 600, dayEnd - 300);
        if (t > END) continue;
        const project = u === LEAD && rnd() < 0.85 ? PROJECT : pick(mine);
        fsRead(t, u, ip(u), project, rnd() < 0.15 ? 'file_write' : 'file_read');
      }
      // Browsing.
      for (let i = 0; i < int(6, 14); i++) {
        const t = int(tin + 300, dayEnd - 60);
        if (t > END) continue;
        const [h, cat] = pick([
          ['www.kenyabuildingcode.example', 'Reference'], ['news.example', 'News'], ['outlook.office.example', 'Business'],
          ['autodesk-cloud.example', 'Business'], ['maps.example', 'Reference'], ['steel-supplier.example', 'Business'],
        ] as const);
        log('proxy', t, 'proxy', `src_ip=${ip(u)} user=${u} method=GET host=${h} url=/ status=200 bytes_out=${int(400, 3000)} bytes_in=${int(20_000, 900_000)} category="${cat}"`);
      }
      // A few emails to clients and partners.
      for (let i = 0; i < int(0, 3); i++) {
        const t = int(tin + 900, dayEnd - 120);
        if (t > END) continue;
        const to = pick(['procurement@countygov.example', 'site.office@buildco.example', 'design@archstudio.example', 'tenders@kenroads.example']);
        log('mail', t, 'mailgw', `direction=outbound from=${u}@${DOMAIN} to=${to} subject="${pick(['RE: drawings', 'RFI response', 'Meeting notes', 'Revised calcs', 'Site visit'])}" attachments="${rnd() < 0.5 ? '-' : `${pick(['calcs', 'drawing', 'minutes'])}_${int(1, 40)}.pdf`}" size=${int(20_000, 3_000_000)}`);
      }
      // Laptop: everyday programs.
      log('edr', tin + int(120, 400), 'edr', `host=${host(u)} user=${u} event=process_start image="C:\\Program Files\\Autodesk\\AutoCAD 2026\\acad.exe"`);
      log('edr', tin + int(60, 300), 'edr', `host=${host(u)} user=${u} event=process_start image="C:\\Program Files\\Microsoft Office\\root\\Office16\\OUTLOOK.EXE"`);
    }
    // Occasional evening VPN to check email (normal).
    for (const u of [pick(STAFF), pick(STAFF)]) {
      if (u === SUSPECT || day === 6) continue;
      const t = at(day, 19, int(0, 59), int(0, 59));
      const vip = `10.8.0.${int(60, 90)}`;
      log('vpn', t, 'vpn', `event=connect user=${u} src_ip=${pick(['192.0.2', '203.0.113'])}.${int(10, 99)} assigned_ip=${vip} client="GlobalConnect 6.2" device=${host(u)}`);
      log('vpn', t + int(600, 1800), 'vpn', `event=disconnect user=${u} assigned_ip=${vip} bytes_in=${int(2, 40) * 1_000_000} bytes_out=${int(1, 5) * 1_000_000}`);
    }
  }
  // Someone plugs in a mouse receiver (red herring: not storage).
  log('edr', at(1, 10, 14, 2), 'edr', `host=${host('ann.chebet')} user=ann.chebet event=usb_connected vendor="Logitech" product="USB Receiver" class=HID serial=-`);
  // A colleague copies a drawing to a USB stick for a site visit, allowed by policy with an encrypted company stick.
  log('edr', at(5, 11, 2, 40), 'edr', `host=${host('mercy.atieno')} user=mercy.atieno event=usb_connected vendor="Kingston" product="IronKey Vault" class=MassStorage serial=SIMBA-IK-0007 encrypted=yes`);
  log('edr', at(5, 11, 3, 15), 'edr', `host=${host('mercy.atieno')} user=mercy.atieno event=file_copy src="\\\\FS02\\Projects\\Thika-Road-Interchange\\Drawings\\TRI-S-104_ramp.dwg" dst="E:\\TRI-S-104_ramp.dwg" bytes=4210833`);

  // ── Dennis's normal evening VPN on Thursday (it shows his home address) ──
  log('vpn', at(0, 20, 12, 40), 'vpn', `event=connect user=${SUSPECT} src_ip=${HOME_IP} assigned_ip=10.8.0.71 client="GlobalConnect 6.2" device=${LAPTOP}`);
  log('proxy', at(0, 20, 13, 30), 'proxy', `src_ip=10.8.0.71 user=${SUSPECT} method=GET host=outlook.office.example url=/ status=200 bytes_out=1880 bytes_in=412330 category="Business"`);
  log('vpn', at(0, 20, 31, 5), 'vpn', `event=disconnect user=${SUSPECT} assigned_ip=10.8.0.71 bytes_in=8400000 bytes_out=1200000`);

  // ── Monday night ──
  log('vpn', VPN_ON, 'vpn', `event=connect user=${SUSPECT} src_ip=${HOME_IP} assigned_ip=${VPN_IP} client="GlobalConnect 6.2" device=${LAPTOP}`);
  let t = at(4, 21, 55, 3);
  let reads = 0;
  while (t < at(4, 22, 39, 50)) {
    fsRead(t, SUSPECT, VPN_IP, PROJECT);
    reads++;
    t += int(1, 6);
  }
  const ZIP = `C:\\Users\\${SUSPECT}\\Pictures\\${ARCHIVE}`;
  const size = 2_468_112_384;
  log('edr', at(4, 22, 41, 12), 'edr', `host=${LAPTOP} user=${SUSPECT} event=process_start image="C:\\Program Files\\7-Zip\\7z.exe" cmdline="7z.exe a -tzip -mx0 ${ZIP} C:\\Users\\${SUSPECT}\\Downloads\\ARB"`);
  log('edr', at(4, 22, 44, 50), 'edr', `host=${LAPTOP} user=${SUSPECT} event=file_create path="${ZIP}" bytes=${size}`);
  log('edr', at(4, 22, 51, 3), 'edr', `host=${LAPTOP} user=${SUSPECT} event=usb_connected vendor="SanDisk" product="Ultra Fit" class=MassStorage serial=${USB_SERIAL} encrypted=no`);
  log('edr', at(4, 22, 53, 40), 'edr', `host=${LAPTOP} user=${SUSPECT} event=file_copy src="${ZIP}" dst="E:\\${ARCHIVE}" bytes=${size}`);
  log('edr', at(4, 22, 57, 2), 'edr', `host=${LAPTOP} user=${SUSPECT} event=process_start image="C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"`);
  log('proxy', at(4, 22, 57, 40), 'proxy', `src_ip=${VPN_IP} user=${SUSPECT} method=GET host=filedrop.example url=/ status=200 bytes_out=2210 bytes_in=188420 category="File Sharing"`);
  log('proxy', UPLOAD, 'proxy', `src_ip=${VPN_IP} user=${SUSPECT} method=POST host=${UPLOAD_HOST} url=/api/v2/upload status=200 bytes_out=${size + 18_341} bytes_in=2210 category="File Sharing" dlp_alert=large_upload`);
  log('proxy', at(4, 23, 31, 9), 'proxy', `src_ip=${VPN_IP} user=${SUSPECT} method=GET host=filedrop.example url=/share/${hex(10)} status=200 bytes_out=1720 bytes_in=60411 category="File Sharing"`);
  log('edr', at(4, 23, 36, 30), 'edr', `host=${LAPTOP} user=${SUSPECT} event=file_delete path="${ZIP}"`);
  log('vpn', at(4, 23, 38, 12), 'vpn', `event=disconnect user=${SUSPECT} assigned_ip=${VPN_IP} bytes_in=2641000000 bytes_out=2480000000`);
  // Tuesday morning: one more file, by email.
  log('mail', at(5, 8, 12, 5), 'mailgw', `direction=outbound from=${SUSPECT}@${DOMAIN} to=${PERSONAL_EMAIL} subject="notes" attachments="Athi_River_Bridge_BoQ_v07.xlsx" size=884213`);

  logs.sort((a, b) => a.t - b.t || a.raw.localeCompare(b.raw));
  facts = {
    suspectReads: reads,
    leadReads: logs.filter(l => l.kind === 'fs' && l.raw.includes(`user=${LEAD} `) && l.raw.includes(PROJECT)).length,
    uploadBytes: size + 18_341,
  };

  const files: Record<string, string> = {
    '/home/analyst/ticket.txt': [
      'INC-20701  P2 · High  CONFIDENTIAL  Opened Wed Dec 16 2026, 09:00',
      'Reporter: Rose Kamene, Head of HR (with Legal copied)',
      '',
      'Dennis Waweru, a structural engineer, resigned on Dec 1 and leaves on',
      'Friday Dec 18 to join Kifaru Structures, who are bidding against us for',
      'the Athi River Bridge tender. Yesterday the web proxy raised a DLP alert',
      'for a large upload from a VPN address on Monday night.',
      '',
      'Legal want the facts before anyone says anything to Dennis. Do NOT contact',
      'him. Find out what, if anything, left the company, how, and when.',
      '',
      'SOC note: copies of the file server audit, VPN, web proxy, laptop (EDR),',
      'mail gateway and door badge logs for Thu Dec 10 - Wed Dec 16 09:00 are in',
      '/var/log. Notes from HR and IT are in notes/.',
      '',
    ].join('\n'),
    '/home/analyst/notes/hr_note.txt': [
      'From HR (confidential)',
      '',
      'Dennis Waweru',
      `  Projects:   ${OWN_PROJECT} only. He has never been on the ${PROJECT} team.`,
      `  Laptop:     ${LAPTOP}`,
      '  Resigned:   Dec 1. Last day Dec 18. New employer: Kifaru Structures.',
      '  Signed the confidentiality agreement and the IT acceptable use policy.',
      '',
      `${PROJECT} team: ${PROJECTS[PROJECT].members.join(', ')} (${LEAD} leads it).`,
      'The tender is due Dec 21. Its pricing and drawings are highly confidential.',
      '',
    ].join('\n'),
    '/home/analyst/notes/it_policy.txt': [
      'Simba Engineering IT acceptable use (extract)',
      '',
      '4.2  Company data must not be stored on personal cloud services or sent',
      '     to personal email addresses.',
      '4.5  Only company-issued encrypted USB drives (Kingston IronKey, serials',
      '     SIMBA-IK-xxxx) may be used for company data.',
      '',
      'Network: staff laptops are 10.40.3.x in the office. The VPN gives',
      'home workers a 10.8.0.x address and sends ALL their web traffic through',
      'the company proxy (full tunnel).',
      '',
    ].join('\n'),
    '/var/log/fileserver/FS02_audit.log': fileOf(logs, 'fs'),
    '/var/log/vpn/vpn.log': fileOf(logs, 'vpn'),
    '/var/log/proxy/access.log': fileOf(logs, 'proxy'),
    '/var/log/edr/endpoint.log': fileOf(logs, 'edr'),
    '/var/log/mail/gateway.log': fileOf(logs, 'mail'),
    '/var/log/badge/doors.log': fileOf(logs, 'badge'),
  };
  cached = { files, logs };
  return cached;
}
