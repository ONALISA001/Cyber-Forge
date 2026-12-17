import { ACCOUNT, ATTACKER_IP, BREAK_IN, C, EXFIL_IP, FS, NEW_ADMIN, PAYLOAD, RDS, SCANNERS, countedFacts, getEvidence } from './evidence';
import { InvestigationCase, Workspace, exact, norm } from '../types';
import { kvEvent } from '../spl';

const SOURCES = {
  rds: { index: 'wineventlog', sourcetype: 'WinEventLog:Security', source: '/var/log/winlog/RDS-01_Security.log' },
  fs: { index: 'wineventlog', sourcetype: 'WinEventLog:Security', source: '/var/log/winlog/FS-01_Security.log' },
  fssys: { index: 'wineventlog', sourcetype: 'WinEventLog:System', source: '/var/log/winlog/FS-01_System.log' },
  dc: { index: 'wineventlog', sourcetype: 'WinEventLog:Security', source: '/var/log/winlog/DC-01_Security.log' },
  fw: { index: 'firewall', sourcetype: 'pan:traffic', source: '/var/log/firewall/perimeter.log' },
} as const;

function workspace(): Workspace {
  const ev = getEvidence();
  return {
    files: ev.files,
    events: ev.logs.map(l => {
      const e = kvEvent(l.raw, SOURCES[l.kind]);
      e._time = C.ms(l.t);
      return e;
    }),
    user: 'analyst',
    host: 'ir-ws-02',
    startDir: '/home/analyst',
    banner: [
      'Connected to ir-ws-02, the incident response workstation.',
      'Windows logs are in /var/log/winlog, the firewall log in /var/log/firewall, and a copy of the Finance share in /evidence.',
      'Start with ls and notes/. Type help for commands.',
      '',
    ],
    date: 'Mon Nov 23 09:02:44 UTC 2026',
    lsDate: 'Nov 23 08:55',
    tips: [
      '  grep "EventCode=4625" /var/log/winlog/RDS-01_Security.log | grep -o "IpAddress=[^ ]*" | sort | uniq -c | sort -rn',
      '  grep "EventCode=4688" /var/log/winlog/FS-01_Security.log | grep -o "CommandLine=\\"[^\\"]*\\""',
    ].join('\n'),
    firstFile: '/home/analyst/ticket.txt',
    siem: {
      label: 'Mavuno Agritech',
      timeRange: 'Nov 19 20:00 – Nov 23 08:10',
      indexHint: 'wineventlog',
      examples: [
        'index=wineventlog host=DC-01',
        'index=wineventlog EventCode=4624 | stats count by host, LogonType',
        'index=wineventlog EventCode=4688 host=RDS-01 | table _time SubjectUserName CommandLine',
        'index=firewall dport=443 | stats count by src',
      ],
      fields: ['host', 'EventCode', 'LogonType', 'TargetUserName', 'SubjectUserName', 'IpAddress', 'CommandLine', 'NewProcessName', 'ServiceName', 'src', 'dst', 'dport', 'bytes_out'],
    },
  };
}

const fmt = (t: number) => C.iso(t).slice(11, 19);
const winPath = (a: string) => norm(a).replace(/\//g, '\\').replace(/^"|"$/g, '');

export function ransomwareCase(): InvestigationCase {
  const gb = (countedFacts().uploadedBytes / 1e9).toFixed(1);
  return {
    id: 'ransomware-fs-01',
    title: 'Friday night ransomware',
    difficulty: 'Intermediate',
    role: 'Incident Responder',
    minutes: 60,
    skills: ['Windows event IDs', 'Logon types', 'RDP attacks', 'Process command lines', 'Firewall logs', 'Ransomware response'],
    prerequisites: ['os-basics', 'incident-response'],
    summary: 'Monday morning, every file on the shared drive ends in .locked. Trace the attack back to how it started, and find out whether data was stolen first.',
    ticket: {
      id: 'INC-20602',
      priority: 'P1 · Critical',
      opened: 'Mon Nov 23 2026, 08:15',
      reporter: 'Joseph Maina, Operations',
      body:
        'Nobody can open anything on the shared drive. Every file ends in .locked and there is a README_RESTORE.txt in every folder. ' +
        'The backup email says it failed on Saturday and Sunday. It was fine on Friday when I left.',
    },
    startHere: [
      'Read notes/network.txt and notes/windows_event_ids.txt first. The cheat sheet explains every event ID in this case.',
      'Work backwards: when did the files on FS-01 start changing (EventCode=4663 with .locked), and who was logged on just before?',
      'Every 4624 has a LogonType and an IpAddress. They tell you how and from where someone logged on.',
      'The same logs are in the SIEM under index=wineventlog and index=firewall.',
    ],
    questions: [
      {
        id: 'entry-host',
        prompt: 'Which server did the attacker get in through first?',
        kind: 'text',
        placeholder: 'SERVER-NAME',
        points: 10,
        hint: 'The attacker logged on to FS-01 from an internal address. Look that address up in notes/network.txt.',
        learn: { courseId: 'os-basics', module: 'Windows Fundamentals' },
        check: exact(RDS.name, 'rds01', 'rds-01.mavuno.example'),
        answer: RDS.name,
        explanation: `${RDS.name} is the remote desktop server. Its RDP port was opened to the internet "temporarily" during a VPN outage in October and never closed, even though the VPN was fixed a week later.`,
      },
      {
        id: 'attacker-ip',
        prompt: 'What public IP address did the attacker come from?',
        kind: 'text',
        placeholder: '0.0.0.0',
        points: 10,
        hint: `grep "EventCode=4624" /var/log/winlog/RDS-01_Security.log and look for an IpAddress that is not one of the 10.40.x.x addresses.`,
        learn: { courseId: 'siem-log-analysis', module: 'Log Sources & Parsing' },
        check: exact(ATTACKER_IP),
        answer: ATTACKER_IP,
        explanation: `${SCANNERS.join(' and ')} also hammered the RDP port all weekend, but never got in. ${ATTACKER_IP} is the only outside address with a successful logon.`,
      },
      {
        id: 'account',
        prompt: 'Which account did they log on with?',
        kind: 'text',
        placeholder: 'username',
        points: 10,
        hint: 'Look at TargetUserName on the 4624 from the attacker’s IP.',
        learn: { courseId: 'os-basics', module: 'Windows Command Line & PowerShell' },
        check: a => exact(ACCOUNT)(norm(a).replace(/^mavuno\\/, '')),
        answer: ACCOUNT,
        explanation: `${ACCOUNT} is the backup service account. Its password was from 2019, and it was in Domain Admins "so backups never fail", so one guessed password gave the attacker control of the whole domain.`,
      },
      {
        id: 'logon-type',
        prompt: 'What LogonType number does Windows record for a Remote Desktop logon?',
        kind: 'text',
        placeholder: 'number',
        points: 5,
        hint: 'It is on the cheat sheet. Compare it with the LogonType of svc_backup’s normal 01:00 logon each night.',
        learn: { courseId: 'os-basics', module: 'System Logging Basics' },
        check: exact('10'),
        answer: '10',
        explanation: `Every night at 01:00 ${ACCOUNT} logs on with LogonType 5, a service starting on FS-01 itself. On Friday it logged on with LogonType 10, Remote Desktop, from the internet. Same account, completely different behaviour. (The failed guesses show LogonType 3, because RDP checks the password at the network level before the desktop opens.)`,
      },
      {
        id: 'time',
        prompt: 'At what time on Friday did the attacker first log on successfully? (HH:MM:SS)',
        kind: 'text',
        placeholder: 'HH:MM:SS',
        points: 10,
        hint: `grep "${ATTACKER_IP}" /var/log/winlog/RDS-01_Security.log | grep "EventCode=4624"`,
        learn: { courseId: 'incident-response', module: 'Detection & Analysis' },
        check: a => norm(a).replace(/^(fri(day)?|nov 20|2026-11-20)[ t,]*/i, '').replace(/z$/, '') === fmt(BREAK_IN),
        answer: `${fmt(BREAK_IN)} (Fri Nov 20)`,
        explanation: 'It came after about 100 minutes of password guessing. The files were locked 35 minutes later, at 23:16. Ransomware moves fast once the attacker is in, which is why alerts at night matter.',
      },
      {
        id: 'new-admin',
        prompt: 'What local admin account did the attacker create on FS-01?',
        kind: 'text',
        placeholder: 'username',
        points: 10,
        hint: 'Event 4720 is "a user account was created". Search FS-01’s Security log for it.',
        learn: { courseId: 'siem-log-analysis', module: 'Incident Investigation with SIEM' },
        check: exact(NEW_ADMIN),
        answer: NEW_ADMIN,
        explanation: `${NEW_ADMIN} was created at 23:05 and added to Administrators, a way back in if ${ACCOUNT}'s password were changed. It was also the account that cleared the Security log at 23:58 (event 1102). The SIEM already had a copy, which is why central logging matters.`,
      },
      {
        id: 'recovery',
        prompt: 'Which built-in Windows program did the attacker use to delete the shadow copies (the snapshots used to restore files)?',
        kind: 'text',
        placeholder: 'program name',
        points: 10,
        hint: 'Look at the CommandLine of every 4688 on FS-01 between 23:00 and 23:16.',
        learn: { courseId: 'incident-response', module: 'Eradication & Recovery' },
        check: a => /^vssadmin(\.exe)?\b/.test(norm(a)),
        answer: 'vssadmin (vssadmin.exe delete shadows /all /quiet)',
        explanation: 'Right before encrypting, the attacker deleted the shadow copies (vssadmin), the backup catalog (wbadmin) and turned off Windows recovery (bcdedit). That is why the backups failed on Saturday and Sunday. Offline or immutable backups are the only ones an attacker with admin rights cannot wipe.',
      },
      {
        id: 'payload',
        prompt: 'What is the full path of the program that encrypted the files?',
        kind: 'text',
        placeholder: 'C:\\...',
        points: 10,
        hint: 'Every 4663 with a .locked file records the ProcessName that wrote it. The System log shows how that program was set to start.',
        learn: { courseId: 'os-basics', module: 'Process & Service Management' },
        check: a => winPath(a) === PAYLOAD.toLowerCase(),
        answer: PAYLOAD,
        explanation: `The real svchost.exe only lives in C:\\Windows\\System32. A copy in C:\\ProgramData\\winupd is a fake. It was installed as a service called "Windows Update Helper" (event 7045), so it would start again even after a reboot.`,
      },
      {
        id: 'exfil',
        prompt: 'Before encrypting, did the attacker take any data out?',
        kind: 'choice',
        choices: [
          'No. The firewall shows nothing unusual',
          `Yes, about ${gb} GB from FS-01 to ${EXFIL_IP}`,
          `Yes, about 1.8 GB from RDS-01 to ${ATTACKER_IP}`,
          'Only the ransom note was sent out',
        ],
        points: 15,
        hint: `Search the firewall log for traffic from FS-01 (${FS.ip}) to the internet on Friday night, and look at bytes_out. A process on FS-01 started just before it.`,
        learn: { courseId: 'incident-response', module: 'Detection & Analysis' },
        check: a => a.startsWith('Yes, about') && a.includes(EXFIL_IP),
        answer: `Yes, about ${gb} GB from FS-01 to ${EXFIL_IP}`,
        explanation: `At 22:53 a renamed copy tool (sync.exe copy D:\\Shares remote:fs01) started, and eight long connections sent about ${gb} GB to ${EXFIL_IP}. This is "double extortion": even if you restore from backup, they threaten to publish the data. It changes the response: legal, data protection and possibly customers must be told.`,
      },
      {
        id: 'mitre',
        prompt: 'Which MITRE ATT&CK technique ID covers deleting shadow copies and backups?',
        kind: 'text',
        placeholder: 'T....',
        points: 10,
        hint: 'On attack.mitre.org it sits in the Impact tactic, and its name is about stopping the victim from recovering.',
        learn: { courseId: 'threat-intel', module: 'MITRE ATT&CK Framework' },
        check: a => /^t1490$/.test(norm(a)),
        answer: 'T1490 (Inhibit System Recovery)',
        explanation: 'T1490, Inhibit System Recovery. The rest of the attack maps too: T1110 Brute Force and T1133 External Remote Services to get in, T1136 Create Account, T1543.003 Windows Service, T1567 Exfiltration Over Web Service, T1486 Data Encrypted for Impact and T1070.001 Clear Windows Event Logs.',
      },
    ],
    timeline: [
      { time: 'Oct 2', what: `RDP on ${RDS.name} opened to the internet for the VPN outage, and never closed.`, evidence: 'notes/network.txt' },
      { time: 'Fri 21:02', what: `${ATTACKER_IP} starts guessing passwords for common account names over RDP.`, evidence: 'RDS-01 Security (4625)' },
      { time: `Fri ${fmt(BREAK_IN)}`, what: `Correct password for ${ACCOUNT}. RDP logon (LogonType 10) with admin rights.`, evidence: 'RDS-01 Security (4624, 4672)' },
      { time: '22:43 – 22:47', what: 'Checks its groups, lists Domain Admins and domain controllers, then opens RDP to FS-01.', evidence: 'RDS-01 Security (4688)' },
      { time: '22:47:40', what: `Logs on to FS-01 from ${RDS.ip} (RDS-01).`, evidence: 'FS-01 Security (4624)' },
      { time: '22:53 – 23:07', what: `Copies the shares out: about ${gb} GB to ${EXFIL_IP}.`, evidence: 'FS-01 Security (4688), firewall' },
      { time: '23:05', what: `Creates ${NEW_ADMIN} and makes it a local admin.`, evidence: 'FS-01 Security (4720, 4732)' },
      { time: '23:09', what: `Installs ${PAYLOAD} as the "Windows Update Helper" service.`, evidence: 'FS-01 System (7045)' },
      { time: '23:15', what: 'Deletes shadow copies and the backup catalog, turns off recovery.', evidence: 'FS-01 Security (4688)' },
      { time: '23:16 – 23:52', what: 'Encrypts about 850 files on the shares and leaves ransom notes.', evidence: 'FS-01 Security (4663)' },
      { time: '23:58', what: 'Clears the Security log on FS-01. The SIEM already has a copy.', evidence: 'FS-01 Security (1102)' },
      { time: 'Sat, Sun 01:00', what: 'The nightly backup fails: the catalog is gone.', evidence: 'FS-01 System' },
    ],
    reportPlaceholder: 'Summary: On Friday Nov 20 at 22:41 an attacker …',
    reportChecklist: [
      { label: `Says how they got in (RDP on ${RDS.name}, password guessing)`, test: t => /rdp|remote desktop/.test(t) && /rds-?01/.test(t) },
      { label: `Names the account and the attacker IP (${ACCOUNT}, ${ATTACKER_IP})`, test: t => t.includes(ACCOUNT) && t.includes(ATTACKER_IP) },
      { label: 'Says data was stolen before encryption', test: t => /exfil|stole|stolen|copied|upload/.test(t) && t.includes(EXFIL_IP) },
      { label: 'Mentions that backups and shadow copies were deleted', test: t => /shadow|vssadmin|backup/.test(t) },
      { label: `Lists the persistence (${NEW_ADMIN}, the service)`, test: t => t.includes(NEW_ADMIN) && /service/.test(t) },
      { label: 'Recommends closing RDP to the internet', test: t => /(close|block|remove|shut|disable).{0,40}(rdp|3389)|(rdp|3389).{0,40}(close|block|remove|vpn)/.test(t) },
    ],
    report: [
      {
        heading: 'Summary',
        body: `On Friday Nov 20 at ${fmt(BREAK_IN)} an attacker from ${ATTACKER_IP} logged on to ${RDS.name} over RDP, which had been left open to the internet, after guessing the password of the backup account ${ACCOUNT} (a Domain Admin). From there they moved to the file server FS-01, copied about ${gb} GB of shared files to ${EXFIL_IP}, created a local admin ${NEW_ADMIN}, deleted shadow copies and the backup catalog, and at 23:16 ran ransomware (${PAYLOAD}) that encrypted about 850 files. They cleared FS-01's Security log at 23:58.`,
      },
      {
        heading: 'Impact',
        body: `All files on the FS-01 shares are encrypted. Shadow copies and the local backup catalog were deleted, so the weekend backups failed. About ${gb} GB of company data, including Finance and HR, was copied out and may be published. The attacker held Domain Admin rights, so every system in the domain must be treated as at risk until checked.`,
      },
      {
        heading: 'Root cause',
        body: `RDP on ${RDS.name} was opened to the internet as a temporary fix in October and never closed. The ${ACCOUNT} account had an old, guessable password, no MFA, and far more rights than a backup job needs. Nothing alerted on 400+ failed RDP logons followed by a success from the same IP.`,
      },
      {
        heading: 'Actions recommended',
        body: [
          `1. Keep FS-01 and ${RDS.name} isolated. Take disk and memory images before rebuilding anything.`,
          `2. Close port 3389 to the internet now. Remote staff use the VPN only.`,
          `3. Reset ${ACCOUNT}, remove it from Domain Admins, and give it only the rights backups need. Delete ${NEW_ADMIN} and the "Windows Update Helper" service.`,
          '4. Because the attacker had Domain Admin, reset all admin passwords and the KRBTGT account (twice), and check every server for the same signs.',
          `5. Block ${ATTACKER_IP} and ${EXFIL_IP}. Tell legal and the data protection officer that data was stolen: there may be a duty to report it.`,
          '6. Restore from an offline backup, and keep one copy of backups that admin accounts cannot delete.',
          '7. Alert on: many failed logons then a success, LogonType 10 from outside, vssadmin/wbadmin delete, new services, and event 1102.',
        ].join('\n'),
      },
    ],
    lessons: [
      'Temporary firewall rules become permanent unless someone owns closing them.',
      'Service accounts are targets. Old passwords and too many rights turn one guess into a domain-wide breach.',
      'The same account can look normal or alarming depending on how it logs on: LogonType and source IP matter as much as the name.',
      'Ransomware is the last step, not the first. Look for what happened in the hour before: discovery, new accounts, data leaving.',
      'Check whether data was stolen. Double extortion means restoring from backup does not end the incident.',
      'Attackers clear logs at the end. Logs sent to a SIEM as they happen survive that.',
    ],
    practiceNext: [
      { name: 'Blue Team Labs Online', url: 'https://blueteamlabs.online/', why: 'Windows event log investigations with real exported logs.' },
      { name: 'Splunk Boss of the SOC (BOTS)', url: 'https://github.com/splunk/botsv3', why: 'Includes a ransomware scenario with real Windows event data.' },
      { name: 'CISA #StopRansomware Guide', url: 'https://www.cisa.gov/stopransomware/ransomware-guide', why: 'The checklist real responders follow, from first hour to recovery.' },
    ],
    workspace,
  };
}
