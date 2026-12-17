import { ATTACKER_IP, MINER_PATH, NEW_USER, NOISY_IP, SECOND_IP, countedFacts } from './evidence';

export interface CaseQuestion {
  id: string;
  prompt: string;
  kind: 'text' | 'choice';
  choices?: string[];
  placeholder?: string;
  points: number;
  hint: string;
  check: (answer: string) => boolean;
  /** Shown once answered or revealed. */
  answer: string;
  explanation: string;
}

export interface InvestigationCase {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  role: string;
  minutes: number;
  skills: string[];
  summary: string;
  ticket: { id: string; priority: string; opened: string; reporter: string; body: string };
  startHere: string[];
  questions: CaseQuestion[];
  timeline: { time: string; what: string; evidence: string }[];
  report: { heading: string; body: string }[];
  lessons: string[];
  practiceNext: { name: string; url: string; why: string }[];
}

const norm = (s: string) => s.trim().toLowerCase().replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ');
const exact = (...ok: string[]) => (a: string) => ok.map(norm).includes(norm(a));

export function sshBreakinCase(): InvestigationCase {
  const { attackerFailures } = countedFacts();

  return {
    id: 'ssh-breakin-web-prod-01',
    title: "Who's mining on web-prod-01?",
    difficulty: 'Beginner',
    role: 'SOC Analyst (Tier 1)',
    minutes: 45,
    skills: ['Linux logs', 'grep and pipes', 'SIEM searches', 'Timeline building', 'MITRE ATT&CK'],
    summary: 'A production web server is stuck at 100% CPU. Work out what is running, how it got there, and what else the attacker did.',
    ticket: {
      id: 'INC-20481',
      priority: 'P2 · High',
      opened: 'Sat Nov 14 2026, 09:38',
      reporter: 'Alice Mwangi, Infrastructure',
      body:
        'web-prod-01 has been at 100% CPU since early this morning and the shop is slow. Nothing was deployed overnight. ' +
        'I grabbed a process list at 09:45 (ps_aux_0945.txt in your home folder) but have not touched anything else. ' +
        'Please find out what is going on.',
    },
    startHere: [
      'Read the process list first: cat ~/ps_aux_0945.txt',
      'The login records are in /var/log/auth.log (about 3,000 lines) and scheduled jobs are in /var/log/syslog.',
      'The same logs are in the SIEM tab. Try index=linux sourcetype=linux_secure',
      'This copy of the server is read-only, just like evidence should be.',
    ],
    questions: [
      {
        id: 'process',
        prompt: 'Which program is eating the CPU? Give its full path.',
        kind: 'text',
        placeholder: '/path/to/program',
        points: 10,
        hint: 'Look at the %CPU column in ps_aux_0945.txt. Two processes are called kswapd0, but only one is real: the real one is a kernel thread, shown in [brackets] and owned by root.',
        check: a => norm(a).replace(/\/+$/, '') === MINER_PATH,
        answer: MINER_PATH,
        explanation:
          'It runs at 398% CPU (all four cores) from a hidden folder in /tmp. Attackers name malware after real system processes, here the kernel memory thread kswapd0, so a quick look at a process list does not raise alarms.',
      },
      {
        id: 'account',
        prompt: 'Which user account is the program running as?',
        kind: 'text',
        placeholder: 'username',
        points: 10,
        hint: 'The first column of ps aux is the user that owns the process.',
        check: exact('deploy'),
        answer: 'deploy',
        explanation: 'deploy is the account the CI pipeline uses to ship code. It should never run anything from /tmp.',
      },
      {
        id: 'attacker-ip',
        prompt: 'Which IP address broke in to that account?',
        kind: 'text',
        placeholder: '0.0.0.0',
        points: 10,
        hint: 'Search auth.log for successful logins to the account: grep "Accepted" /var/log/auth.log | grep deploy. The CI server (10.20.8.30) always logs in with a key. Which login is different?',
        check: exact(ATTACKER_IP),
        answer: ATTACKER_IP,
        explanation: `Every normal deploy login comes from the CI server 10.20.8.30 with "Accepted publickey". One login came from ${ATTACKER_IP} with "Accepted password", which this account never uses.`,
      },
      {
        id: 'method',
        prompt: 'How did the attacker get in?',
        kind: 'choice',
        choices: [
          'They stole the CI server’s SSH key',
          'They guessed the password by trying many over SSH',
          'They exploited a bug in the web shop',
          'An employee logged in and installed it',
        ],
        points: 10,
        hint: `Count how many times ${ATTACKER_IP} appears with "Failed password" before its successful login.`,
        check: a => a.startsWith('They guessed'),
        answer: 'They guessed the password by trying many over SSH',
        explanation: `${ATTACKER_IP} tried a few common usernames, then ran a password list against deploy until one worked. A stolen key would show "Accepted publickey", not "Accepted password" after a run of failures.`,
      },
      {
        id: 'time',
        prompt: 'At what time did the attacker first log in successfully? (HH:MM:SS)',
        kind: 'text',
        placeholder: 'HH:MM:SS',
        points: 10,
        hint: `grep "Accepted password" /var/log/auth.log | grep ${ATTACKER_IP}`,
        check: a => /^0?3:07:52$/.test(norm(a).replace(/^nov 14 /, '')),
        answer: '03:07:52 (Nov 14)',
        explanation: 'This is the moment the incident really started, and it is the anchor for the timeline in your report.',
      },
      {
        id: 'failures',
        prompt: 'How many failed password attempts did that IP make before it got in?',
        kind: 'text',
        placeholder: 'number',
        points: 15,
        hint: `Count lines that contain both "Failed password" and the IP: grep "Failed password" /var/log/auth.log | grep -c "${ATTACKER_IP} ". The space after the IP stops it matching longer IPs.`,
        check: a => norm(a).replace(/,/g, '') === String(attackerFailures),
        answer: String(attackerFailures),
        explanation: `${attackerFailures} failures in about 27 minutes. That is easy to alert on, but only if someone is watching for many failures followed by a success from the same IP.`,
      },
      {
        id: 'new-user',
        prompt: 'The attacker created a new account so they could come back. What is it called?',
        kind: 'text',
        placeholder: 'username',
        points: 10,
        hint: 'Look at what deploy did with sudo after logging in: grep "sudo" /var/log/auth.log | grep deploy. You can also check /etc/passwd.',
        check: exact(NEW_USER),
        answer: NEW_USER,
        explanation: `They named it ${NEW_USER} so it looks like it belongs there, gave it a password and added it to the sudo group, so it has full admin rights.`,
      },
      {
        id: 'second-ip',
        prompt: 'From which IP did someone later log in with that new account?',
        kind: 'text',
        placeholder: '0.0.0.0',
        points: 10,
        hint: `grep "Accepted" /var/log/auth.log | grep ${NEW_USER}`,
        check: exact(SECOND_IP),
        answer: SECOND_IP,
        explanation: `The attacker came back at 03:58 from a different address, ${SECOND_IP}, and read /etc/shadow, the file of password hashes. Blocking only the first IP would not have kept them out.`,
      },
      {
        id: 'persistence',
        prompt: 'How does the miner keep starting again on its own?',
        kind: 'choice',
        choices: ['A cron job that runs it every 5 minutes', 'A systemd service', 'A line in .bashrc', 'An extra SSH key'],
        points: 5,
        hint: 'Search /var/log/syslog for the program’s path, or look at /var/spool/cron/crontabs/.',
        check: a => a.startsWith('A cron job'),
        answer: 'A cron job that runs it every 5 minutes',
        explanation: 'If you only kill the process, cron starts it again within 5 minutes. The crontab entry has to go too.',
      },
      {
        id: 'mitre',
        prompt: 'Which MITRE ATT&CK technique ID describes how the attacker got in?',
        kind: 'text',
        placeholder: 'T....',
        points: 10,
        hint: 'Search attack.mitre.org for "Brute Force". Guessing passwords for one account has its own sub-technique.',
        check: a => /^t1110(\.001)?$/.test(norm(a)),
        answer: 'T1110.001 (Brute Force: Password Guessing)',
        explanation: 'T1110 is Brute Force. T1110.001, Password Guessing, is the precise one: many passwords against one account. Writing the ID in your report lets other teams match it to their detections.',
      },
    ],
    timeline: [
      { time: 'Nov 13, 21:04 → Nov 14, 05:38', what: `${NOISY_IP} tries passwords for root all night. It never gets in, because root can only log in with a key.`, evidence: 'auth.log' },
      { time: 'Nov 14, 02:41:09', what: `${ATTACKER_IP} tries admin, test, ubuntu and oracle, then starts guessing passwords for deploy.`, evidence: 'auth.log' },
      { time: '03:07:52', what: `Password guessed. ${ATTACKER_IP} logs in as deploy after ${attackerFailures} failed attempts.`, evidence: 'auth.log' },
      { time: '03:08:40', what: 'Checks that deploy can use sudo (sudo id).', evidence: 'auth.log, .bash_history' },
      { time: '≈03:10', what: `Downloads the miner from ${ATTACKER_IP}:8080 into /tmp/.x and starts it.`, evidence: '.bash_history, ps aux' },
      { time: '03:11:02 – 03:11:41', what: `Creates ${NEW_USER}, sets its password and adds it to sudo.`, evidence: 'auth.log, /etc/passwd, /etc/group' },
      { time: '03:12:55', what: 'Adds a cron job to restart the miner every 5 minutes.', evidence: 'syslog, crontabs/deploy' },
      { time: '03:16:40', what: 'Logs out. The miner keeps running.', evidence: 'auth.log' },
      { time: '03:58:14', what: `Logs in as ${NEW_USER} from ${SECOND_IP} and reads /etc/shadow.`, evidence: 'auth.log' },
      { time: '09:38', what: 'CPU alert ticket opened. Six and a half hours after the break-in.', evidence: 'ticket' },
    ],
    report: [
      {
        heading: 'Summary',
        body: `On Nov 14 at 03:07 an attacker guessed the password of the deploy account on web-prod-01 over SSH (MITRE T1110.001) after ${attackerFailures} failed attempts from ${ATTACKER_IP}. They installed a cryptocurrency miner disguised as kswapd0, kept it running with a cron job, and created a backdoor admin account, ${NEW_USER}, which was used again from ${SECOND_IP} to read /etc/shadow.`,
      },
      {
        heading: 'Impact',
        body: 'The server has run at full CPU since about 03:10, slowing the shop. The attacker had root-level access through sudo and has a copy of the password hashes in /etc/shadow, so every local password must be treated as known. No sign so far of access to customer data, but this has not been ruled out.',
      },
      {
        heading: 'Root cause',
        body: 'Password login over SSH was left on (PasswordAuthentication yes, with a TODO to turn it off), the deploy account had a guessable password and unrestricted sudo, and there was no alert for many failed logins followed by a success.',
      },
      {
        heading: 'Actions recommended',
        body: [
          '1. Isolate web-prod-01 from the network and take a disk and memory image before changing anything.',
          `2. Block ${ATTACKER_IP} and ${SECOND_IP} at the firewall, and check other servers for logins from them.`,
          `3. Remove the ${NEW_USER} account, the deploy crontab entry and /tmp/.x. Rebuilding the server from a clean image is safer.`,
          '4. Reset every password on the server, rotate the deploy account’s SSH key, and limit its sudo rights to what deploys need.',
          '5. Turn off PasswordAuthentication on all servers, and add fail2ban or an allow-list for SSH.',
          '6. Add a SIEM alert for more than 20 failed logins followed by a success from the same IP, and for any password login to a service account.',
        ].join('\n'),
      },
    ],
    lessons: [
      `The noisiest IP (${NOISY_IP}, over 500 failures) was a red herring. The IP that matters is the one that failed and then succeeded.`,
      'Malware hides behind real process names. Check who owns a process and where it runs from, not just its name.',
      'Killing the process is not the fix. Attackers almost always leave a way back in: here a cron job and a new admin account.',
      'Blocking one IP is not enough. The attacker returned from a different address within an hour.',
      'The break-in sat in the logs for six and a half hours. A single alert rule would have caught it at 03:07.',
    ],
    practiceNext: [
      { name: 'TryHackMe: Linux Forensics', url: 'https://tryhackme.com/room/linuxforensics', why: 'More practice finding persistence and users on a real Linux machine.' },
      { name: 'Blue Team Labs Online', url: 'https://blueteamlabs.online/', why: 'Free investigation challenges in the same style, with real files.' },
      { name: 'Splunk Boss of the SOC (BOTS)', url: 'https://github.com/splunk/botsv3', why: 'A large real-world dataset to practise SIEM searches on.' },
    ],
  };
}
