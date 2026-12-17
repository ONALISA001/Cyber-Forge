import {
  ACCOUNT_ID, ATTACKER_IP, C, CI_IP, FIRST_USE, HOME_REGION, KYC_BUCKET, LEAKED_KEY, LEAKED_USER, MINING_REGION, NEW_KEY, NEW_USER, PUSH,
  countedFacts, getEvidence,
} from './evidence';
import { InvestigationCase, Workspace, exact, norm } from '../types';
import { jsonEvent } from '../spl';

const BASE = { index: 'aws', sourcetype: 'aws:cloudtrail', source: '/var/log/cloudtrail/cloudtrail.jsonl' };

function workspace(): Workspace {
  const ev = getEvidence();
  return {
    files: ev.files,
    events: ev.logs.map(l => jsonEvent(l.raw, C.ms(l.t), BASE)),
    user: 'analyst',
    host: 'cloud-ir-01',
    startDir: '/home/analyst',
    banner: [
      'Connected to cloud-ir-01. Read-only copy of CloudTrail for AWS account ' + ACCOUNT_ID + '.',
      'Each line of /var/log/cloudtrail/cloudtrail.jsonl is one API call. Your notes and evidence are in this folder.',
      'Type ls to start, or help for commands.',
      '',
    ],
    date: 'Sun Dec 6 08:05:19 UTC 2026',
    lsDate: 'Dec 6 07:58',
    tips: [
      '  grep \'"eventName":"ConsoleLogin"\' /var/log/cloudtrail/cloudtrail.jsonl',
      '  grep -o \'"sourceIPAddress":"[^"]*"\' /var/log/cloudtrail/cloudtrail.jsonl | sort | uniq -c | sort -rn',
    ].join('\n'),
    firstFile: '/home/analyst/ticket.txt',
    siem: {
      label: 'AWS account ' + ACCOUNT_ID,
      timeRange: 'Dec 4 00:00 – Dec 6 07:40',
      indexHint: 'aws',
      examples: [
        'index=aws eventName=ConsoleLogin | table _time userIdentity.userName sourceIPAddress',
        'index=aws | stats count by userIdentity.userName',
        'index=aws errorCode=AccessDenied | table _time userIdentity.userName eventName',
        'index=aws eventSource=lambda.amazonaws.com | top eventName',
      ],
      fields: ['eventName', 'eventSource', 'awsRegion', 'sourceIPAddress', 'userAgent', 'userIdentity.userName', 'userIdentity.accessKeyId', 'requestParameters.bucketName', 'errorCode'],
    },
  };
}

const hhmmss = (t: number) => C.iso(t).slice(11, 19);

export function cloudKeyCase(): InvestigationCase {
  const { stolenObjects, instances } = countedFacts();
  const minutes = Math.floor((FIRST_USE - PUSH) / 60);
  return {
    id: 'cloud-key-tembopay',
    title: 'The leaked cloud key',
    difficulty: 'Intermediate',
    role: 'Cloud Security Analyst',
    minutes: 50,
    skills: ['AWS CloudTrail', 'IAM access keys', 'Reading JSON logs', 'Cloud persistence', 'Secrets in code'],
    prerequisites: ['cloud-security-basics', 'siem-log-analysis'],
    summary: 'The AWS bill jumped from $40 a day to over $6,000 overnight. Find the leaked key, what the attacker read, and everything they left running.',
    ticket: {
      id: 'INC-20655',
      priority: 'P1 · Critical',
      opened: 'Sun Dec 6 2026, 07:40',
      reporter: 'Alice Ouma, Platform Ops (on call)',
      body:
        'Woke up to an AWS billing alarm: estimated charges for December are over $6,000. We normally spend about $40 a day. ' +
        'There is also a GuardDuty email about crypto mining. Nobody here launched any big instances, and I have not touched anything yet.',
    },
    startHere: [
      'Read evidence/guardduty_findings.json first. It names a key and a region.',
      'Every CloudTrail line has userIdentity (who), sourceIPAddress (from where), userAgent (with what) and eventName (did what).',
      'A key is not a person. The same key can be used by your CI runner and by an attacker. Tell them apart by IP and user agent.',
      'The SIEM has every record under index=aws, with nested fields like userIdentity.userName.',
    ],
    questions: [
      {
        id: 'key',
        prompt: 'Which access key ID was leaked?',
        kind: 'text',
        placeholder: 'AKIA...',
        points: 10,
        hint: 'GuardDuty names it, and so does the developer’s git log in evidence/.',
        learn: { courseId: 'cloud-security-basics', module: 'Identity & Access Management' },
        check: a => norm(a).toUpperCase() === LEAKED_KEY,
        answer: LEAKED_KEY,
        explanation: `At 10:14 on Saturday a developer pushed examples/.env, with a real access key and secret, to a public GitHub repo. Deleting it 27 minutes later did not help: the old commit is still in the history, and the key was still valid.`,
      },
      {
        id: 'user',
        prompt: 'Which IAM user does that key belong to?',
        kind: 'text',
        placeholder: 'user name',
        points: 10,
        hint: 'evidence/iam_users.txt lists every user and their keys.',
        learn: { courseId: 'cloud-security-basics', module: 'Identity & Access Management' },
        check: exact(LEAKED_USER),
        answer: LEAKED_USER,
        explanation: `${LEAKED_USER} is the pipeline's user. Its policy allows s3:*, lambda:*, iam:* and ec2:* on everything, with a 2025 TODO to narrow it. A deploy key that can create admin users and launch any machine is a key to the whole account.`,
      },
      {
        id: 'ip',
        prompt: 'From which IP address did the attacker use the key?',
        kind: 'text',
        placeholder: '0.0.0.0',
        points: 10,
        hint: `The CI runner always calls from ${CI_IP} with aws-cli. Look for ${LEAKED_USER} calls from anywhere else.`,
        learn: { courseId: 'cloud-security-basics', module: 'Cloud Security Monitoring' },
        check: exact(ATTACKER_IP),
        answer: ATTACKER_IP,
        explanation: `Same key, but a different IP (${ATTACKER_IP}) and a different tool (Boto3, Python's AWS library, instead of aws-cli from GitHub Actions). User agent and source IP are how you split one key's activity into "us" and "them".`,
      },
      {
        id: 'minutes',
        prompt: 'How many minutes passed between the key being pushed and the attacker first using it?',
        kind: 'text',
        placeholder: 'minutes',
        points: 10,
        hint: `The push time is in the git log. Find the attacker's first call: grep ${ATTACKER_IP} /var/log/cloudtrail/cloudtrail.jsonl | head -1`,
        learn: { courseId: 'cloud-security-basics', module: 'Shared Responsibility Model' },
        check: a => {
          const v = norm(a).replace(/\s*(min(ute)?s?|m)$/, '');
          return v === String(minutes) || v === `${minutes}:${String((FIRST_USE - PUSH) % 60).padStart(2, '0')}` || v === String(minutes + 1);
        },
        answer: `${minutes} (pushed ${hhmmss(PUSH)}, first used ${hhmmss(FIRST_USE)})`,
        explanation: 'Bots watch public GitHub pushes and try any key they find within minutes. Once a key is public, assume it is already being used. The fix is to deactivate it immediately, not to delete the commit.',
      },
      {
        id: 'bucket',
        prompt: 'Which S3 bucket did the attacker download files from?',
        kind: 'text',
        placeholder: 'bucket name',
        points: 10,
        hint: `Look at the bucketName on GetObject calls from ${ATTACKER_IP}. One bucket they tried refused them.`,
        learn: { courseId: 'cloud-security-basics', module: 'Data Protection & Encryption' },
        check: a => norm(a).replace(/^s3:\/\//, '').replace(/\/.*$/, '') === KYC_BUCKET,
        answer: KYC_BUCKET,
        explanation: `${KYC_BUCKET} holds customers' ID document scans. tembopay-finance-reports refused them (AccessDenied) because its bucket policy only lets one role in. That is the control the KYC bucket was missing.`,
      },
      {
        id: 'objects',
        prompt: 'How many files did the attacker download from that bucket?',
        kind: 'text',
        placeholder: 'number',
        points: 15,
        hint: `The payments app reads this bucket all day too, so do not just count GetObject. Count only the attacker's: grep '"eventName":"GetObject"' /var/log/cloudtrail/cloudtrail.jsonl | grep -c ${ATTACKER_IP}`,
        learn: { courseId: 'siem-log-analysis', module: 'Writing Search Queries' },
        check: a => norm(a).replace(/,/g, '') === String(stolenObjects),
        answer: String(stolenObjects),
        explanation: `${stolenObjects} ID documents in 17 minutes. That number is what legal and the data protection officer need: it decides who must be told, and possibly the regulator. The app's own GetObject calls (from inside the VPC, with the payments-api-role) are normal.`,
      },
      {
        id: 'new-user',
        prompt: 'What IAM user did the attacker create so they could keep access?',
        kind: 'text',
        placeholder: 'user name',
        points: 10,
        hint: 'Search for eventName CreateUser, then look at what was attached to it.',
        learn: { courseId: 'cloud-security-basics', module: 'Identity & Access Management' },
        check: exact(NEW_USER),
        answer: NEW_USER,
        explanation: `${NEW_USER} got AdministratorAccess and its own access key (${NEW_KEY}), and from then on the attacker used that key instead. Deactivating only the leaked key would leave them in full control.`,
      },
      {
        id: 'region',
        prompt: 'In which AWS region did they launch the mining machines?',
        kind: 'text',
        placeholder: 'region',
        points: 10,
        hint: 'Search for RunInstances and look at awsRegion. One attempt failed, and the rest went somewhere else.',
        learn: { courseId: 'cloud-security-basics', module: 'Cloud Computing Overview' },
        check: exact(MINING_REGION),
        answer: MINING_REGION,
        explanation: `${instances} GPU instances (g5.12xlarge) in ${MINING_REGION}, far from Tembo Pay's home region ${HOME_REGION}, where nobody would be looking. Teams that only check their own region miss this. Block regions you do not use.`,
      },
      {
        id: 'logging',
        prompt: 'The attacker tried to turn off CloudTrail. Did it work?',
        kind: 'choice',
        choices: [
          'Yes, logging stopped at 10:58',
          'No. A service control policy denied it, so logging continued',
          'Yes, but only in ap-southeast-1',
          'We cannot tell from CloudTrail',
        ],
        points: 5,
        hint: 'Search for StopLogging and look at errorCode and errorMessage.',
        learn: { courseId: 'cloud-security-basics', module: 'Cloud Security Monitoring' },
        check: a => a.startsWith('No.'),
        answer: 'No. A service control policy denied it, so logging continued',
        explanation: 'StopLogging and DeleteTrail both failed with an explicit deny from the "protect-logging" SCP, which even an account admin cannot override. That one guardrail is why this investigation is possible at all.',
      },
      {
        id: 'mitre',
        prompt: 'Which MITRE ATT&CK technique ID describes how the attacker got the credentials?',
        kind: 'text',
        placeholder: 'T....',
        points: 10,
        hint: 'On attack.mitre.org look under Credential Access for "Unsecured Credentials". There is a sub-technique for credentials left in files.',
        learn: { courseId: 'threat-intel', module: 'MITRE ATT&CK Framework' },
        check: a => /^t1552(\.001)?$/.test(norm(a)),
        answer: 'T1552.001 (Unsecured Credentials: Credentials In Files)',
        explanation: 'T1552.001 is how they got the key. Using it is T1078.004 (Valid Accounts: Cloud Accounts), the new admin user is T1136.003 (Create Account: Cloud Account), the miners are T1496 (Resource Hijacking) and the S3 downloads are T1530 (Data from Cloud Storage).',
      },
    ],
    timeline: [
      { time: 'Fri 09:00 – 17:00', what: `Normal deploys: ${LEAKED_USER} from the CI runner ${CI_IP}, with aws-cli.`, evidence: 'CloudTrail' },
      { time: `Sat ${hhmmss(PUSH)}`, what: 'The key and secret are pushed to a public GitHub repo in examples/.env.', evidence: 'git log' },
      { time: hhmmss(FIRST_USE), what: `${ATTACKER_IP} uses the key: GetCallerIdentity, then ListBuckets.`, evidence: 'CloudTrail' },
      { time: '10:21', what: 'Finance reports bucket refuses them. KYC documents bucket does not.', evidence: 'CloudTrail (AccessDenied)' },
      { time: '10:22 – 10:39', what: `Downloads ${stolenObjects} customer ID documents.`, evidence: 'CloudTrail (GetObject)' },
      { time: '10:41', what: 'The developer deletes the key from the repo. The key itself stays active.', evidence: 'git log' },
      { time: '10:44', what: `Creates ${NEW_USER} with AdministratorAccess and a new access key.`, evidence: 'CloudTrail (IAM)' },
      { time: '10:48 – 10:52', what: `Launches ${instances} GPU instances in ${MINING_REGION} after one fails in ${HOME_REGION}.`, evidence: 'CloudTrail (RunInstances)' },
      { time: '10:58', what: 'Tries to stop and delete CloudTrail. Denied by the SCP.', evidence: 'CloudTrail' },
      { time: 'Sat 11:06', what: 'GuardDuty flags crypto mining. Nobody is watching on a Saturday.', evidence: 'GuardDuty' },
      { time: 'Sun 07:40', what: 'Billing alarm wakes the on-call engineer.', evidence: 'ticket' },
    ],
    reportPlaceholder: 'Summary: On Saturday Dec 5 at 10:14 an AWS access key was …',
    reportChecklist: [
      { label: `Names the leaked key and how it leaked (${LEAKED_KEY}, public repo)`, test: t => t.includes(LEAKED_KEY.toLowerCase()) && /github|repo|commit|git/.test(t) },
      { label: `Gives the attacker IP (${ATTACKER_IP})`, test: t => t.includes(ATTACKER_IP) },
      { label: `Says customer KYC documents were downloaded (${stolenObjects})`, test: t => t.includes(String(stolenObjects)) && /kyc|id doc|identity/.test(t) },
      { label: `Lists the persistence (${NEW_USER} and its key)`, test: t => t.includes(NEW_USER) },
      { label: `Mentions the miners in ${MINING_REGION}`, test: t => t.includes(MINING_REGION) },
      { label: 'Recommends deactivating both keys and narrowing the CI permissions', test: t => /(deactivate|disable|revoke|rotate|delete).{0,40}(key|akia)/.test(t) && /(least privilege|narrow|limit|restrict|reduce)/.test(t) },
    ],
    report: [
      {
        heading: 'Summary',
        body: `On Saturday Dec 5 at ${hhmmss(PUSH)} the access key ${LEAKED_KEY} for the CI user ${LEAKED_USER} was pushed to a public GitHub repo. ${minutes} minutes later it was used from ${ATTACKER_IP} (MITRE T1552.001, T1078.004). The attacker downloaded ${stolenObjects} customer ID documents from ${KYC_BUCKET}, created an admin user ${NEW_USER} with its own key, and launched ${instances} GPU instances in ${MINING_REGION} to mine cryptocurrency. An attempt to stop CloudTrail was blocked by the organization's SCP.`,
      },
      {
        heading: 'Impact',
        body: `Personal data: ${stolenObjects} customer identity documents were taken. This is likely a reportable data breach and legal and the data protection officer must decide on notifying customers and the regulator. Cost: the mining instances have run since 10:49 Saturday, so far over $6,000. The attacker had full admin rights in the account through ${NEW_USER}.`,
      },
      {
        heading: 'Root cause',
        body: `A long-lived access key was stored in a file and committed to a public repo. The CI user had far more permission than deploying needs (iam:* and ec2:* on everything), the KYC bucket had no bucket policy limiting who could read it, and nothing alerted on a known key being used from a new IP and tool. GuardDuty did alert, but nobody was on call for it.`,
      },
      {
        heading: 'Actions recommended',
        body: [
          `1. Deactivate ${LEAKED_KEY} and ${NEW_KEY} now. Then delete the ${NEW_USER} user and check for any other new users, roles, keys or policies.`,
          `2. Terminate the ${instances} instances in ${MINING_REGION}, and check every region for anything else that was launched.`,
          '3. Tell legal and the data protection officer about the KYC downloads today, with the list of object keys from CloudTrail.',
          `4. Replace the CI key with short-lived credentials (OIDC from GitHub Actions to an IAM role) and give that role only what deploying needs: least privilege.`,
          `5. Add a bucket policy to ${KYC_BUCKET} so only the payments-api-role can read it.`,
          '6. Turn on secret scanning and push protection for every repo, and deny regions the company does not use with an SCP.',
          '7. Send GuardDuty high-severity findings to the on-call pager, and ask AWS Support about the charges caused by the compromise.',
        ].join('\n'),
      },
    ],
    lessons: [
      'A key pushed to a public repo is used within minutes. Deleting the commit does nothing; deactivate the key.',
      'A key is not a person. Split its activity by source IP and user agent to see who really used it.',
      'Attackers create their own keys and users straight away. Revoking the leaked key alone does not lock them out.',
      'Look in every region, not just yours. Miners go where nobody is looking.',
      'Too-wide permissions turn a small leak into a full takeover. Least privilege limits the blast radius.',
      'Guardrails like the SCP that protected CloudTrail are what make an investigation possible afterwards.',
    ],
    practiceNext: [
      { name: 'flAWS.cloud', url: 'http://flaws.cloud/', why: 'A free, safe AWS playground built to teach exactly these mistakes.' },
      { name: 'AWS: Exposed access key runbook', url: 'https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_access-keys.html', why: 'How to rotate, deactivate and replace access keys properly.' },
      { name: 'Splunk Boss of the SOC (BOTS)', url: 'https://github.com/splunk/botsv3', why: 'Version 3 includes real AWS CloudTrail data to investigate.' },
    ],
    workspace,
  };
}
