// Evidence for "Friday night ransomware".
//
// A weekend at a fictional company, Mavuno Agritech. Windows Security and
// System events from three servers plus the perimeter firewall, Thursday
// 20:00 to Monday 08:10. Public IPs come from the documentation ranges.

import { BINARY } from '../types';
import { GenLog, clock, fileOf, rng } from '../gen';

export const ATTACKER_IP = '203.0.113.88';
export const EXFIL_IP = '198.51.100.140';
export const ACCOUNT = 'svc_backup';
export const NEW_ADMIN = 'helpdesk2';
export const PAYLOAD = 'C:\\ProgramData\\winupd\\svchost.exe';
export const RDS = { name: 'RDS-01', ip: '10.40.1.15', pub: '192.0.2.60' };
export const FS = { name: 'FS-01', ip: '10.40.1.20' };
export const DC = { name: 'DC-01', ip: '10.40.1.5' };
export const SCANNERS = ['192.0.2.150', '198.51.100.77'];

/** Days are counted from Thursday Nov 19 2026. */
export const C = clock(2026, 11, 19);
const { at } = C;
export const BREAK_IN = at(1, 22, 41, 7);
const END = at(4, 8, 10);

type Kind = 'rds' | 'fs' | 'fssys' | 'dc' | 'fw';
export interface RansomEvidence {
  files: Record<string, string>;
  logs: GenLog<Kind>[];
}

const STAFF = ['amina.hassan', 'brian.korir', 'cynthia.waithera', 'david.mwangi', 'esther.chebet', 'francis.otieno', 'gloria.nyokabi', 'henry.kipruto', 'ivy.atieno', 'joseph.maina', 'ken.ouko', 'lilian.wanjiku', 'mark.ndungu', 'nelly.jepkosgei', 'it.admin'];
const DEPTS = ['Finance', 'HR', 'Operations', 'Sales', 'Agronomy'];
const DOCS = ['budget_2027.xlsx', 'payroll_nov.xlsx', 'supplier_contracts.pdf', 'board_pack_q3.pptx', 'field_trials_kericho.docx', 'customer_list.xlsx', 'staff_handbook.pdf', 'harvest_forecast.xlsx', 'invoice_register.xlsx', 'seed_inventory.csv', 'grant_report.docx', 'site_photos.zip'];

let cached: RansomEvidence | null = null;

export function getEvidence(): RansomEvidence {
  if (cached) return cached;
  const { rnd, int, pick, hex } = rng(20261120);
  const logs: GenLog<Kind>[] = [];
  const ev = (kind: Kind, t: number, host: string, channel: string, body: string) =>
    logs.push({ kind, t, raw: `${C.iso(t)} winlog: host=${host} channel=${channel} ${body}` });
  const fw = (t: number, body: string) => logs.push({ kind: 'fw', t, raw: `${C.iso(t)} fw: ${body}` });
  const ws: Record<string, string> = {};
  STAFF.forEach((u, i) => (ws[u] = `10.40.2.${31 + i}`));
  const vpn: Record<string, string> = {};
  STAFF.forEach((u, i) => (vpn[u] = `10.40.9.${11 + i}`));

  // ── Normal weekday work (Thursday evening is quiet, Friday is a full day) ──
  for (const u of STAFF.filter(x => x !== 'it.admin')) {
    const remote = rnd() < 0.3;
    const start = at(1, 7, int(40, 59), int(0, 59)) + (rnd() < 0.3 ? 3600 : 0);
    const stop = at(1, 16, int(30, 59), int(0, 59)) + (rnd() < 0.3 ? 3600 : 0);
    if (remote) {
      ev('rds', start, RDS.name, 'Security', `EventCode=4624 LogonType=10 TargetUserName=${u} TargetDomainName=MAVUNO IpAddress=${vpn[u]} WorkstationName=KL-${hex(4).toUpperCase()}`);
      ev('rds', stop, RDS.name, 'Security', `EventCode=4634 LogonType=10 TargetUserName=${u} TargetDomainName=MAVUNO`);
    }
    const src = remote ? RDS.ip : ws[u];
    ev('dc', start - 2, DC.name, 'Security', `EventCode=4768 TargetUserName=${u} IpAddress=${src} Status=0x0 TicketEncryptionType=0x12`);
    let t = start + int(60, 600);
    while (t < stop) {
      ev('fs', t, FS.name, 'Security', `EventCode=4624 LogonType=3 TargetUserName=${u} TargetDomainName=MAVUNO IpAddress=${src} AuthenticationPackageName=Kerberos`);
      ev('dc', t - 1, DC.name, 'Security', `EventCode=4769 TargetUserName=${u} ServiceName=FS-01$ IpAddress=${src} Status=0x0`);
      const n = int(1, 4);
      for (let i = 0; i < n; i++) {
        const dept = pick(DEPTS);
        ev('fs', t + i * int(5, 40), FS.name, 'Security', `EventCode=4663 SubjectUserName=${u} ObjectName="D:\\Shares\\${dept}\\${pick(DOCS)}" AccessList=${pick(['ReadData', 'ReadData', 'WriteData'])} ProcessName="System"`);
      }
      t += int(1500, 5400);
    }
    if (rnd() < 0.15) ev('dc', start - 40, DC.name, 'Security', `EventCode=4625 LogonType=2 TargetUserName=${u} IpAddress=${ws[u]} Status=0xC000006A FailureReason="Unknown user name or bad password."`);
  }
  // The IT admin patches RDS-01 on Friday evening (red herring: a late, legitimate RDP login).
  ev('rds', at(1, 17, 40, 12), RDS.name, 'Security', `EventCode=4624 LogonType=10 TargetUserName=it.admin TargetDomainName=MAVUNO IpAddress=${vpn['it.admin']} WorkstationName=KL-IT-01`);
  ev('rds', at(1, 17, 40, 13), RDS.name, 'Security', 'EventCode=4672 SubjectUserName=it.admin PrivilegeList="SeBackupPrivilege SeDebugPrivilege"');
  ev('rds', at(1, 17, 41, 2), RDS.name, 'Security', 'EventCode=4688 SubjectUserName=it.admin NewProcessName="C:\\Windows\\System32\\UsoClient.exe" CommandLine="UsoClient.exe StartInstall" ParentProcessName="C:\\Windows\\explorer.exe"');
  ev('rds', at(1, 18, 22, 40), RDS.name, 'Security', 'EventCode=4634 LogonType=10 TargetUserName=it.admin TargetDomainName=MAVUNO');

  // The real nightly backup: svc_backup as a service (LogonType 5), on FS-01 itself.
  for (const day of [1, 2, 3, 4]) {
    const t = at(day, 1, 0, 2);
    ev('fs', t, FS.name, 'Security', `EventCode=4624 LogonType=5 TargetUserName=${ACCOUNT} TargetDomainName=MAVUNO IpAddress=- ProcessName="C:\\Windows\\System32\\services.exe"`);
    if (day === 1) ev('fssys', t + 1800, FS.name, 'System', 'EventCode=4 SourceName=Microsoft-Windows-Backup Message="The backup operation has finished successfully."');
    else ev('fssys', t + 12, FS.name, 'System', 'EventCode=5 SourceName=Microsoft-Windows-Backup Message="The backup operation failed because the backup catalog could not be found."');
  }

  // ── Internet noise against the exposed RDP port ──
  for (const ip of SCANNERS) {
    let t = at(0, 20, int(0, 50));
    while (t < END) {
      const user = pick(['administrator', 'admin', 'Administrator', 'user', 'test']);
      ev('rds', t, RDS.name, 'Security', `EventCode=4625 LogonType=3 TargetUserName=${user} IpAddress=${ip} Status=${user.toLowerCase() === 'administrator' ? '0xC000006A' : '0xC0000064'} FailureReason="Unknown user name or bad password." WorkstationName=-`);
      fw(t - 1, `action=allow src=${ip} dst=${RDS.pub} dport=3389 proto=tcp bytes_out=${int(2000, 6000)} bytes_in=${int(1500, 4000)} app=ms-rdp rule="TEMP RDP for remote staff"`);
      t += int(400, 1500);
    }
  }

  // ── The attack ──
  const guesses = ['administrator', 'admin', 'backup', 'scanner', 'svc_sql', 'reception', 'test', 'user1', ACCOUNT];
  const realUsers = new Set(['administrator', ACCOUNT]);
  let t = at(1, 21, 2, 10);
  fw(t - 2, `action=allow src=${ATTACKER_IP} dst=${RDS.pub} dport=3389 proto=tcp bytes_out=${int(1e6, 3e6)} bytes_in=${int(2e5, 6e5)} app=ms-rdp rule="TEMP RDP for remote staff"`);
  while (t < BREAK_IN - 3) {
    const user = pick(guesses);
    ev('rds', t, RDS.name, 'Security', `EventCode=4625 LogonType=3 TargetUserName=${user} IpAddress=${ATTACKER_IP} Status=${realUsers.has(user) ? '0xC000006A' : '0xC0000064'} FailureReason="Unknown user name or bad password." WorkstationName=WIN-7QK2D3LPA0R`);
    t += int(8, 18);
  }
  ev('rds', BREAK_IN, RDS.name, 'Security', `EventCode=4624 LogonType=10 TargetUserName=${ACCOUNT} TargetDomainName=MAVUNO IpAddress=${ATTACKER_IP} WorkstationName=WIN-7QK2D3LPA0R`);
  ev('rds', BREAK_IN + 1, RDS.name, 'Security', `EventCode=4672 SubjectUserName=${ACCOUNT} PrivilegeList="SeBackupPrivilege SeRestorePrivilege SeDebugPrivilege"`);
  const proc = (kind: Kind, tt: number, host: string, name: string, cmd: string, parent = 'C:\\Windows\\System32\\cmd.exe', user = ACCOUNT) =>
    ev(kind, tt, host, 'Security', `EventCode=4688 SubjectUserName=${user} NewProcessName="${name}" CommandLine="${cmd}" ParentProcessName="${parent}"`);
  proc('rds', at(1, 22, 43, 10), RDS.name, 'C:\\Windows\\System32\\cmd.exe', 'cmd.exe', 'C:\\Windows\\explorer.exe');
  proc('rds', at(1, 22, 43, 31), RDS.name, 'C:\\Windows\\System32\\whoami.exe', 'whoami /groups');
  proc('rds', at(1, 22, 44, 2), RDS.name, 'C:\\Windows\\System32\\net.exe', "net group 'Domain Admins' /domain");
  ev('dc', at(1, 22, 44, 3), DC.name, 'Security', `EventCode=4769 TargetUserName=${ACCOUNT} ServiceName=DC-01$ IpAddress=${RDS.ip} Status=0x0`);
  proc('rds', at(1, 22, 44, 40), RDS.name, 'C:\\Windows\\System32\\nltest.exe', 'nltest /dclist:mavuno');
  proc('rds', at(1, 22, 47, 15), RDS.name, 'C:\\Windows\\System32\\mstsc.exe', 'mstsc.exe /v:FS-01');

  // Onto the file server.
  ev('fs', at(1, 22, 47, 40), FS.name, 'Security', `EventCode=4624 LogonType=10 TargetUserName=${ACCOUNT} TargetDomainName=MAVUNO IpAddress=${RDS.ip} WorkstationName=RDS-01`);
  ev('fs', at(1, 22, 47, 41), FS.name, 'Security', `EventCode=4672 SubjectUserName=${ACCOUNT} PrivilegeList="SeBackupPrivilege SeRestorePrivilege SeDebugPrivilege"`);
  proc('fs', at(1, 22, 53, 12), FS.name, 'C:\\ProgramData\\winupd\\sync.exe', 'sync.exe copy D:\\Shares remote:fs01 --transfers 8', 'C:\\Windows\\System32\\cmd.exe');
  // The upload: eight long sessions to one outside address.
  let upTotal = 0;
  for (let i = 0; i < 8; i++) {
    const bytes = 2_200_000_000 + int(0, 250_000_000);
    upTotal += bytes;
    fw(at(1, 22, 53, 20) + i * int(90, 110), `action=allow src=${FS.ip} dst=${EXFIL_IP} dport=443 proto=tcp bytes_out=${bytes} bytes_in=${int(2e6, 9e6)} app=ssl duration=${int(700, 900)}`);
  }
  ev('fs', at(1, 23, 5, 12), FS.name, 'Security', `EventCode=4720 SubjectUserName=${ACCOUNT} TargetUserName=${NEW_ADMIN} Message="A user account was created."`);
  ev('fs', at(1, 23, 5, 30), FS.name, 'Security', `EventCode=4732 SubjectUserName=${ACCOUNT} MemberName=${NEW_ADMIN} TargetUserName=Administrators Message="A member was added to a security-enabled local group."`);
  ev('fssys', at(1, 23, 9, 44), FS.name, 'System', `EventCode=7045 SourceName="Service Control Manager" ServiceName="Windows Update Helper" ImagePath="${PAYLOAD}" StartType="auto start" AccountName=LocalSystem`);
  proc('fs', at(1, 23, 15, 2), FS.name, 'C:\\Windows\\System32\\vssadmin.exe', 'vssadmin.exe delete shadows /all /quiet');
  proc('fs', at(1, 23, 15, 20), FS.name, 'C:\\Windows\\System32\\wbadmin.exe', 'wbadmin delete catalog -quiet');
  proc('fs', at(1, 23, 15, 41), FS.name, 'C:\\Windows\\System32\\bcdedit.exe', 'bcdedit /set {default} recoveryenabled no');
  proc('fs', at(1, 23, 16, 0), FS.name, PAYLOAD, 'svchost.exe -k netsvc', 'C:\\Windows\\System32\\services.exe', 'FS-01$');
  // Encryption: every share file rewritten and renamed.
  const lockedFiles: string[] = [];
  let te = at(1, 23, 16, 5);
  for (const dept of DEPTS)
    for (let i = 0; i < 170; i++) {
      const file = dept === 'Finance' && i < DOCS.length ? DOCS[i] : pick(DOCS).replace(/(\.\w+)$/, `_${int(1, 999)}$1`);
      const path = `D:\\Shares\\${dept}\\${file}.locked`;
      if (dept === 'Finance' && i < 12) lockedFiles.push(`${file}.locked`);
      ev('fs', te, FS.name, 'Security', `EventCode=4663 SubjectUserName=FS-01$ ObjectName="${path}" AccessList=WriteData ProcessName="${PAYLOAD}"`);
      te += int(1, 3);
    }
  ev('fs', at(1, 23, 58, 30), FS.name, 'Security', `EventCode=1102 SubjectUserName=${NEW_ADMIN} Message="The audit log was cleared."`);

  // Ordinary outbound browsing on Friday.
  for (let i = 0; i < 380; i++) {
    const u = pick(STAFF);
    fw(int(at(1, 8, 0), at(1, 17, 30)), `action=allow src=${ws[u]} dst=192.0.2.${int(100, 140)} dport=443 proto=tcp bytes_out=${int(800, 90000)} bytes_in=${int(4000, 4_000_000)} app=${pick(['ssl', 'ssl', 'web-browsing', 'ms-office365', 'dns'])}`);
  }

  logs.sort((a, b) => a.t - b.t || a.raw.localeCompare(b.raw));

  const note = [
    '---===  MAVUNO AGRITECH: YOUR FILES ARE ENCRYPTED  ===---',
    '',
    'All files on this network have been encrypted and given the .locked extension.',
    'We have also copied your data. If you do not contact us within 72 hours,',
    'it will be published.',
    '',
    'Do not rename files or try to restore them yourself. You will lose them.',
    '',
    'Contact: restore-desk@mailbox.example',
    'Your ID: MVN-7731-' + hex(6).toUpperCase(),
    '',
  ].join('\n');

  const files: Record<string, string> = {
    '/home/analyst/ticket.txt': [
      'INC-20602  P1 · Critical  Opened Mon Nov 23 2026, 08:15',
      'Reporter: Joseph Maina, Operations',
      '',
      'Nobody can open anything on the shared drive. Every file ends in .locked and',
      'there is a README_RESTORE.txt in every folder. The backup email says it failed',
      'on Saturday and Sunday. Was fine on Friday when I left.',
      '',
      'SOC note: FS-01 has been taken off the network. You have read-only copies of',
      'the Windows logs from RDS-01, FS-01 and DC-01 and the perimeter firewall log,',
      'Thu 20:00 to Mon 08:10, plus a copy of the Finance share.',
      '',
    ].join('\n'),
    '/home/analyst/notes/network.txt': [
      'Mavuno Agritech network                                   (IT wiki, Oct 2026)',
      '',
      `DC-01    ${DC.ip}   domain controller (MAVUNO)`,
      `FS-01    ${FS.ip}   file server, D:\\Shares`,
      `RDS-01   ${RDS.ip}   remote desktop server for staff working from home`,
      '         Public address ' + RDS.pub + ':3389 opened TEMPORARILY during the VPN',
      '         outage on 2 Oct. To be closed once the VPN is fixed. (VPN fixed 9 Oct.)',
      '',
      'Staff laptops 10.40.2.0/24, VPN clients 10.40.9.0/24.',
      '',
      `${ACCOUNT}: service account for the nightly backup (01:00) on FS-01.`,
      '         Member of Domain Admins "so backups never fail". Password set 2019.',
      '',
    ].join('\n'),
    '/home/analyst/notes/windows_event_ids.txt': [
      'Windows event IDs we see most                     (SOC cheat sheet)',
      '',
      '4624  An account logged on              4625  A logon failed',
      '4634  An account logged off             4672  Logon with admin privileges',
      '4688  A new process was started (CommandLine shows what ran)',
      '4663  A file was accessed (ObjectName, AccessList)',
      '4720  A user account was created        4732  Added to a local group',
      '4768  Kerberos ticket requested (logon to the domain)',
      '4769  Kerberos service ticket requested',
      '7045  A new service was installed (System log)',
      '1102  The Security log was cleared',
      '',
      'LogonType:  2 = at the keyboard   3 = network (file shares)',
      '            5 = a service started 10 = Remote Desktop (RDP)',
      '',
      '4625 Status: 0xC000006A = wrong password (the account exists)',
      '             0xC0000064 = no such user',
      '',
    ].join('\n'),
    '/evidence/FS-01/Shares/Finance/README_RESTORE.txt': note,
    '/var/log/winlog/RDS-01_Security.log': fileOf(logs, 'rds'),
    '/var/log/winlog/FS-01_Security.log': fileOf(logs, 'fs'),
    '/var/log/winlog/FS-01_System.log': fileOf(logs, 'fssys'),
    '/var/log/winlog/DC-01_Security.log': fileOf(logs, 'dc'),
    '/var/log/firewall/perimeter.log': fileOf(logs, 'fw'),
  };
  for (const f of lockedFiles) files[`/evidence/FS-01/Shares/Finance/${f}`] = BINARY;
  cached = { files, logs };
  facts = { uploadedBytes: upTotal };
  return cached;
}

let facts = { uploadedBytes: 0 };
export function countedFacts() {
  getEvidence();
  return facts;
}
