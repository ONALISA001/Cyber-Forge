// Evidence for "The leaked cloud key".
//
// A weekend at a fictional payments start-up, Tembo Pay. CloudTrail records
// (one JSON object per line) from Friday 00:00 to Sunday 07:40. The access
// keys and account ID are the example values AWS publishes in its own
// documentation, and public IPs come from the documentation ranges.

import { GenLog, clock, fileOf, rng } from '../gen';

export const ACCOUNT_ID = '111122223333';
export const LEAKED_KEY = 'AKIAIOSFODNN7EXAMPLE';
export const LEAKED_SECRET = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY';
export const NEW_KEY = 'AKIAI44QH8DHBEXAMPLE';
export const LEAKED_USER = 'ci-deploy';
export const NEW_USER = 'backup-svc';
export const ATTACKER_IP = '198.51.100.91';
export const CI_IP = '192.0.2.30';
export const OFFICE_IP = '192.0.2.40';
export const HOME_REGION = 'af-south-1';
export const MINING_REGION = 'ap-southeast-1';
export const KYC_BUCKET = 'tembopay-kyc-documents';

/** Days are counted from Friday Dec 4 2026. */
export const C = clock(2026, 12, 4);
const { at } = C;
export const PUSH = at(1, 10, 14, 22);
export const FIRST_USE = at(1, 10, 19, 41);
const END = at(2, 7, 40);

export interface CloudEvidence {
  files: Record<string, string>;
  logs: GenLog<'ct'>[];
}

let cached: CloudEvidence | null = null;
let facts = { stolenObjects: 0, instances: 0 };

export function countedFacts() {
  getEvidence();
  return facts;
}

export function getEvidence(): CloudEvidence {
  if (cached) return cached;
  const { rnd, int, pick, hex } = rng(20261205);
  const logs: GenLog<'ct'>[] = [];

  const iam = (userName: string, accessKeyId: string) => ({
    type: 'IAMUser', principalId: `AIDA${hex(16).toUpperCase()}`.slice(0, 21), arn: `arn:aws:iam::${ACCOUNT_ID}:user/${userName}`, accountId: ACCOUNT_ID, accessKeyId, userName,
  });
  const role = (name: string, session: string) => ({
    type: 'AssumedRole', arn: `arn:aws:sts::${ACCOUNT_ID}:assumed-role/${name}/${session}`, accountId: ACCOUNT_ID, accessKeyId: `ASIA${hex(16).toUpperCase()}`,
    sessionContext: { sessionIssuer: { type: 'Role', userName: name } },
  });
  const ids: Record<string, ReturnType<typeof iam>> = {
    ci: iam(LEAKED_USER, LEAKED_KEY),
    alice: iam('alice.ops', 'AKIAEXAMPLEALICE0001'),
    bob: iam('bob.dev', 'AKIAEXAMPLEBOB000002'),
    newUser: iam(NEW_USER, NEW_KEY),
  };
  const CLI = 'aws-cli/2.17.12 md/Botocore#1.34.140 ua/2.0 os/linux#6.5.0 md/arch#x86_64 lang/python#3.11.9 exec-env/GitHubActions';
  const BOTO = 'Boto3/1.34.0 md/Botocore#1.34.0 ua/2.0 os/linux#6.1.0 md/arch#x86_64 lang/python#3.12.1';
  const CONSOLE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

  const ct = (
    t: number,
    who: object,
    source: string,
    name: string,
    o: { region?: string; ip: string; ua: string; params?: object | null; error?: [string, string]; readOnly?: boolean; data?: boolean; response?: object },
  ) => {
    const rec: Record<string, unknown> = {
      eventTime: C.iso(t),
      eventSource: `${source}.amazonaws.com`,
      eventName: name,
      awsRegion: o.region ?? HOME_REGION,
      sourceIPAddress: o.ip,
      userAgent: o.ua,
      userIdentity: who,
      requestParameters: o.params ?? null,
    };
    if (o.response) rec.responseElements = o.response;
    if (o.error) {
      rec.errorCode = o.error[0];
      rec.errorMessage = o.error[1];
    }
    rec.readOnly = o.readOnly ?? /^(Get|List|Describe|Head)/.test(name);
    rec.eventCategory = o.data ? 'Data' : 'Management';
    rec.eventID = `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`;
    rec.recipientAccountId = ACCOUNT_ID;
    logs.push({ kind: 'ct', t, raw: JSON.stringify(rec) });
  };

  // ── The payments app: a Lambda role that reads KYC documents all day (normal) ──
  const app = role('payments-api-role', 'payments-api');
  for (let t = at(0, 0, int(0, 4)); t < END; t += int(240, 420)) {
    ct(t, app, 'sts', 'AssumeRole', { ip: 'lambda.amazonaws.com', ua: 'lambda.amazonaws.com', params: { roleArn: `arn:aws:iam::${ACCOUNT_ID}:role/payments-api-role`, roleSessionName: 'payments-api' }, readOnly: true });
    if (rnd() < 0.7) ct(t + 2, app, 'kms', 'Decrypt', { ip: 'lambda.amazonaws.com', ua: 'lambda.amazonaws.com', params: { encryptionAlgorithm: 'SYMMETRIC_DEFAULT' }, readOnly: true });
    const n = rnd() < 0.5 ? int(1, 3) : 0;
    for (let i = 0; i < n; i++)
      ct(t + 3 + i, app, 's3', 'GetObject', { ip: '10.60.12.' + int(10, 40), ua: '[aws-sdk-nodejs/3.600.0]', params: { bucketName: KYC_BUCKET, key: `kyc/2026/${int(10, 12)}/ID_${int(100000, 999999)}.jpg` }, data: true });
  }

  // ── CI deploys on Friday: the same key, from the CI runner ──
  for (let i = 0; i < 14; i++) {
    const t = at(0, 9, 0) + i * int(1800, 2400);
    const cmd = (c: string) => `${CLI} command/${c}`;
    ct(t, ids.ci, 'sts', 'GetCallerIdentity', { ip: CI_IP, ua: cmd('sts.get-caller-identity') });
    const build = `build-${4100 + i}`;
    ct(t + 20, ids.ci, 's3', 'PutObject', { ip: CI_IP, ua: cmd('s3.cp'), params: { bucketName: 'tembopay-artifacts', key: `payments-api/${build}.zip` }, data: true });
    ct(t + 31, ids.ci, 'lambda', 'UpdateFunctionCode20150331v2', { ip: CI_IP, ua: cmd('lambda.update-function-code'), params: { functionName: 'payments-api', s3Bucket: 'tembopay-artifacts', s3Key: `payments-api/${build}.zip` } });
    ct(t + 45, ids.ci, 'lambda', 'GetFunctionConfiguration20150331v2', { ip: CI_IP, ua: cmd('lambda.get-function-configuration'), params: { functionName: 'payments-api' } });
  }
  // Nightly artifact clean-up job (also the CI key).
  for (const day of [1, 2]) {
    const t = at(day, 2, 0, 5);
    ct(t, ids.ci, 's3', 'ListObjects', { ip: CI_IP, ua: `${CLI} command/s3.ls`, params: { bucketName: 'tembopay-artifacts', prefix: 'payments-api/' }, data: true });
    for (let i = 0; i < 4; i++) ct(t + 10 + i, ids.ci, 's3', 'DeleteObject', { ip: CI_IP, ua: `${CLI} command/s3.rm`, params: { bucketName: 'tembopay-artifacts', key: `payments-api/build-${4000 + i}.zip` }, data: true, readOnly: false });
  }

  // ── People in the console ──
  const consoleSession = (t: number, who: typeof ids.alice, n: number, ip: string) => {
    ct(t, who, 'signin', 'ConsoleLogin', { ip, ua: CONSOLE, region: 'us-east-1', response: { ConsoleLogin: 'Success' }, params: null, readOnly: false });
    for (let i = 0; i < n; i++) {
      const [src, name, params] = pick([
        ['ec2', 'DescribeInstances', null],
        ['lambda', 'ListFunctions20150331', null],
        ['cloudwatch', 'GetMetricData', null],
        ['s3', 'ListBuckets', null],
        ['logs', 'FilterLogEvents', { logGroupName: '/aws/lambda/payments-api' }],
        ['dynamodb', 'DescribeTable', { tableName: 'payments' }],
      ] as const);
      ct(t + 30 + i * int(30, 240), who, src, name, { ip, ua: CONSOLE, params });
    }
  };
  consoleSession(at(0, 8, 12, 4), ids.alice, 22, OFFICE_IP);
  consoleSession(at(0, 13, 40, 30), ids.alice, 14, OFFICE_IP);
  consoleSession(at(0, 10, 5, 9), ids.bob, 12, OFFICE_IP);
  // Bob tries something he is not allowed to do (red herring: an innocent AccessDenied).
  ct(at(0, 10, 21, 44), ids.bob, 'iam', 'ListUsers', { ip: OFFICE_IP, ua: CONSOLE, region: 'us-east-1', error: ['AccessDenied', 'User: arn:aws:iam::111122223333:user/bob.dev is not authorized to perform: iam:ListUsers'] });
  ct(at(0, 10, 22, 2), ids.bob, 'iam', 'ListRoles', { ip: OFFICE_IP, ua: CONSOLE, region: 'us-east-1', error: ['AccessDenied', 'User: arn:aws:iam::111122223333:user/bob.dev is not authorized to perform: iam:ListRoles'] });

  // ── The attack, after the key is pushed to a public repo at 10:14:22 ──
  const A = { ip: ATTACKER_IP, ua: BOTO };
  ct(FIRST_USE, ids.ci, 'sts', 'GetCallerIdentity', A);
  ct(at(1, 10, 20, 5), ids.ci, 's3', 'ListBuckets', A);
  ct(at(1, 10, 20, 31), ids.ci, 'iam', 'ListAttachedUserPolicies', { ...A, region: 'us-east-1', params: { userName: LEAKED_USER } });
  for (const b of ['tembopay-artifacts', KYC_BUCKET, 'tembopay-finance-reports'])
    ct(at(1, 10, 20, 50) + b.length, ids.ci, 's3', 'GetBucketLocation', { ...A, params: { bucketName: b } });
  ct(at(1, 10, 21, 40), ids.ci, 's3', 'ListObjects', {
    ...A, params: { bucketName: 'tembopay-finance-reports' }, data: true, error: ['AccessDenied', 'Access Denied (bucket policy allows the finance-reports role only)'],
  });
  ct(at(1, 10, 21, 58), ids.ci, 's3', 'ListObjects', { ...A, params: { bucketName: KYC_BUCKET, prefix: 'kyc/' }, data: true });
  let t = at(1, 10, 22, 10);
  let stolen = 0;
  while (t < at(1, 10, 39, 30)) {
    ct(t, ids.ci, 's3', 'GetObject', { ...A, params: { bucketName: KYC_BUCKET, key: `kyc/2026/${int(1, 12)}/ID_${int(100000, 999999)}.jpg` }, data: true });
    stolen++;
    t += int(1, 5);
  }
  ct(at(1, 10, 44, 10), ids.ci, 'iam', 'CreateUser', { ...A, region: 'us-east-1', params: { userName: NEW_USER }, readOnly: false });
  ct(at(1, 10, 44, 31), ids.ci, 'iam', 'AttachUserPolicy', { ...A, region: 'us-east-1', params: { userName: NEW_USER, policyArn: 'arn:aws:iam::aws:policy/AdministratorAccess' }, readOnly: false });
  ct(at(1, 10, 44, 52), ids.ci, 'iam', 'CreateAccessKey', { ...A, region: 'us-east-1', params: { userName: NEW_USER }, response: { accessKey: { accessKeyId: NEW_KEY, status: 'Active', userName: NEW_USER } }, readOnly: false });
  // Switch to the new key.
  const B = { ip: ATTACKER_IP, ua: BOTO };
  ct(at(1, 10, 47, 3), ids.newUser, 'ec2', 'DescribeRegions', B);
  ct(at(1, 10, 47, 40), ids.newUser, 'ec2', 'DescribeInstanceTypeOfferings', { ...B, region: MINING_REGION });
  ct(at(1, 10, 48, 12), ids.newUser, 'ec2', 'RunInstances', {
    ...B, region: HOME_REGION, params: { instanceType: 'g5.12xlarge', minCount: 10, maxCount: 10 }, readOnly: false,
    error: ['Client.Unsupported', 'The requested instance type is not supported in this region.'],
  });
  let instances = 0;
  for (let i = 0; i < 3; i++) {
    const n = [8, 8, 4][i];
    instances += n;
    ct(at(1, 10, 49, 5) + i * 95, ids.newUser, 'ec2', 'RunInstances', {
      ...B, region: MINING_REGION, params: { instanceType: 'g5.12xlarge', minCount: n, maxCount: n, imageId: 'ami-0abcdef1234567890' }, readOnly: false,
      response: { instancesSet: { items: Array.from({ length: Math.min(n, 2) }, () => ({ instanceId: `i-0${hex(16)}` })) }, requestId: hex(8) },
    });
  }
  ct(at(1, 10, 58, 14), ids.newUser, 'cloudtrail', 'StopLogging', {
    ...B, params: { name: 'org-trail' }, readOnly: false,
    error: ['AccessDenied', 'User: arn:aws:iam::111122223333:user/backup-svc is not authorized to perform: cloudtrail:StopLogging with an explicit deny in a service control policy'],
  });
  ct(at(1, 10, 58, 40), ids.newUser, 'cloudtrail', 'DeleteTrail', {
    ...B, params: { name: 'org-trail' }, readOnly: false,
    error: ['AccessDenied', 'User: arn:aws:iam::111122223333:user/backup-svc is not authorized to perform: cloudtrail:DeleteTrail with an explicit deny in a service control policy'],
  });
  // The attacker checks in on the miners overnight.
  for (let tt = at(1, 13, 0); tt < END; tt += int(5400, 9000))
    ct(tt, ids.newUser, 'ec2', 'DescribeInstances', { ...B, region: MINING_REGION });

  logs.sort((a, b) => a.t - b.t || a.raw.localeCompare(b.raw));
  facts = { stolenObjects: stolen, instances };

  const files: Record<string, string> = {
    '/home/analyst/ticket.txt': [
      'INC-20655  P1 · Critical  Opened Sun Dec 6 2026, 07:40',
      'Reporter: Alice Ouma, Platform Ops (on call)',
      '',
      'Woke up to an AWS billing alarm: estimated charges for December are over',
      '$6,000. We normally spend about $40 a day. There is also a GuardDuty email',
      'about crypto mining. I have not touched anything yet. Nobody here launched',
      'any big instances.',
      '',
      'SOC note: CloudTrail for the account (Fri 00:00 - Sun 07:40) is in',
      '/var/log/cloudtrail. GuardDuty findings, the IAM user list and a git log',
      'from a developer are in evidence/.',
      '',
    ].join('\n'),
    '/home/analyst/evidence/iam_users.txt': [
      `IAM users in account ${ACCOUNT_ID}                       (exported Fri Dec 4)`,
      '',
      'user        access key            console  MFA  attached policy',
      `${LEAKED_USER}   ${LEAKED_KEY}  no       no   ci-deploy-policy`,
      'alice.ops   AKIAEXAMPLEALICE0001  yes      yes  PlatformOps',
      'bob.dev     AKIAEXAMPLEBOB000002  yes      yes  Developer',
      '',
      'ci-deploy-policy (inline):',
      '  "Action": ["s3:*", "lambda:*", "iam:*", "ec2:*"], "Resource": "*"',
      '  # TODO narrow this down once the pipeline is stable (2025-03)',
      '',
      'Organization SCP "protect-logging" denies cloudtrail:StopLogging and',
      'cloudtrail:DeleteTrail for everyone in member accounts.',
      '',
    ].join('\n'),
    '/home/analyst/evidence/git_log_sdk-examples.txt': [
      'Repository: github.com/tembopay/sdk-examples  (visibility: PUBLIC)',
      '',
      'commit 1b77ad0c4e5f0a9d2e7c6b5a4f3e2d1c0b9a8f7e',
      'Author: Kevin Mutua <kevin.mutua@tembopay.example>',
      'Date:   Sat Dec 5 10:41:03 2026 +0000',
      '',
      '    remove secrets',
      '',
      'diff --git a/examples/.env b/examples/.env',
      '-AWS_ACCESS_KEY_ID=' + LEAKED_KEY,
      '-AWS_SECRET_ACCESS_KEY=' + LEAKED_SECRET,
      '+AWS_ACCESS_KEY_ID=<your key here>',
      '+AWS_SECRET_ACCESS_KEY=<your secret here>',
      '',
      'commit 9f3c2e1a7b6d5c4e3f2a1b0c9d8e7f6a5b4c3d2e',
      'Author: Kevin Mutua <kevin.mutua@tembopay.example>',
      'Date:   Sat Dec 5 10:14:22 2026 +0000',
      '',
      '    add example config so the SDK demo runs',
      '',
      'diff --git a/examples/.env b/examples/.env',
      'new file mode 100644',
      '+AWS_ACCESS_KEY_ID=' + LEAKED_KEY,
      '+AWS_SECRET_ACCESS_KEY=' + LEAKED_SECRET,
      `+AWS_REGION=${HOME_REGION}`,
      '',
    ].join('\n'),
    '/home/analyst/evidence/guardduty_findings.json':
      JSON.stringify(
        [
          {
            type: 'CryptoCurrency:EC2/BitcoinTool.B!DNS', severity: 8, region: MINING_REGION, createdAt: C.iso(at(1, 11, 6, 30)),
            title: 'EC2 instance is querying a domain name associated with cryptocurrency mining.',
            resource: { instanceDetails: { instanceType: 'g5.12xlarge', launchTime: C.iso(at(1, 10, 49, 5)) } },
          },
          {
            type: 'Discovery:S3/AnomalousBehavior', severity: 5, region: HOME_REGION, createdAt: C.iso(at(1, 10, 52, 0)),
            title: `An IAM entity invoked an S3 API in a suspicious way.`,
            resource: { accessKeyDetails: { accessKeyId: LEAKED_KEY, userName: LEAKED_USER } },
          },
        ],
        null,
        2,
      ) + '\n',
    '/var/log/cloudtrail/cloudtrail.jsonl': fileOf(logs, 'ct'),
  };
  cached = { files, logs };
  return cached;
}
