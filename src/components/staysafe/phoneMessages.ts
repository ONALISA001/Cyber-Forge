// The messages in the "Is this real?" practice phone.
//
// One ordinary morning: you have just paid for tea at a kiosk with M-Pesa, and
// you are signing in to Gmail on your new phone. Some messages are real, most
// are not. Phone numbers are masked with X, and every scam link uses a .example
// domain, so nothing here points at a real person or site.

export type App = 'sms' | 'whatsapp';
export type Result = 'safe' | 'harm' | 'overcautious';

export interface Choice {
  label: string;
  result: Result;
  outcome: string;
  /** Tapping the link or attachment in the message picks this choice. */
  isTap?: boolean;
}

export interface Bubble {
  text: string;
  /** A link at the end of the bubble: what it says and where it really goes. */
  link?: { shown: string; realDomain: string };
  attachment?: { name: string; size: string };
  /** A grey note about what happened just before, not a message. */
  note?: boolean;
}

export interface PhoneMessage {
  id: string;
  app: App;
  from: string;
  /** Shown under the name in the thread: is this a saved contact? */
  fromNote: string;
  time: string;
  bubbles: Bubble[];
  real: boolean;
  choices: Choice[];
  signs: string[];
}

export const STORY =
  'It is Thursday morning. You have just paid Ksh 350 for tea and mandazi at Mama Njeri’s kiosk with M-Pesa, ' +
  'and you are signing in to Gmail on your new phone. Then the messages start.';

export const MESSAGES: PhoneMessage[] = [
  {
    id: 'kiosk',
    app: 'sms',
    from: 'MPESA',
    fromNote: 'Official M-Pesa sender',
    time: '8:02',
    real: true,
    bubbles: [
      {
        text:
          'QLS9H2D7RE Confirmed. Ksh350.00 paid to MAMA NJERI KIOSK. on 17/12/26 at 8:02 AM. New M-PESA balance is Ksh230.00. Transaction cost, Ksh0.00.',
      },
    ],
    choices: [
      {
        label: 'Nothing to do: it matches what I paid',
        result: 'safe',
        outcome: 'Right. It comes from MPESA, it names the kiosk you paid, and the amount and new balance match. A real message matches something you actually did.',
      },
      {
        label: 'Report it as a scam',
        result: 'overcautious',
        outcome: 'This one is real: it is your own payment for tea. Being careful is good, but check what a message says against what you actually did.',
      },
    ],
    signs: ['Sent by MPESA, not by a phone number', 'It matches a payment you just made', 'It asks you to do nothing'],
  },
  {
    id: 'reversal',
    app: 'sms',
    from: '07XX XXX 482',
    fromNote: 'Not in your contacts',
    time: '8:14',
    real: false,
    bubbles: [
      {
        text:
          'QLT4K8M2XP Confirmed. You have received Ksh2,500.00 from JOHN KAMAU 07XX XXX 482 on 17/12/26 at 8:13 AM. New M-PESA balance is Ksh2,780.00.',
      },
      { text: 'Habari, nimetuma 2,500 kwa namba yako kimakosa. Tafadhali nirudishie, ni pesa ya hospitali 🙏' },
    ],
    choices: [
      {
        label: 'Send the Ksh 2,500 back',
        result: 'harm',
        outcome: 'You just sent Ksh 2,500 of your own money to a scammer. No money ever arrived: the "confirmation" was a text they typed, sent from an ordinary phone number.',
      },
      {
        label: 'Check my real balance first (dial *334#)',
        result: 'safe',
        outcome: 'Good move. Your real balance is still Ksh 230 and there is no Ksh 2,500 in your statement. Try it yourself: open the Phone tab and dial *334#.',
      },
      {
        label: 'Delete it, and forward it to 333',
        result: 'safe',
        outcome: 'Safe. Real M-Pesa messages come from MPESA, never from a 07XX number. Forwarding scam texts to 333 reports them to Safaricom for free.',
      },
    ],
    signs: ['The "M-PESA" message came from a phone number', 'The new balance (Ksh 2,780) is not what you have', 'A sad story to make you hurry'],
  },
  {
    id: 'code',
    app: 'whatsapp',
    from: 'Wanjiru (cousin)',
    fromNote: 'Saved contact',
    time: '8:20',
    real: false,
    bubbles: [
      { text: 'A minute ago you got an SMS: "Your WhatsApp code: 482-913. Don’t share this code with others." You did not ask for it.', note: true },
      { text: 'Hi dear 😊 nimetuma code ya 6 digits kwa namba yako kwa makosa' },
      { text: 'Tafadhali nitumie haraka, nataka kuingia kwa group ya chama 🙏' },
    ],
    choices: [
      {
        label: 'Send her the code',
        result: 'harm',
        outcome: 'That code was the key to your own WhatsApp. The person who took over Wanjiru’s account now has yours too, and will message all your contacts asking for money.',
      },
      {
        label: 'Call Wanjiru on her normal number',
        result: 'safe',
        outcome: 'Good. She has no idea what you mean: her WhatsApp was taken over yesterday. Do not send the code, and point her to the "Something went wrong?" steps on this page.',
      },
      {
        label: 'Ignore it',
        result: 'safe',
        outcome: 'Safe. A login code is only ever for you to type into your own app. Better still, turn on two-step verification so a code alone can never take your account.',
      },
    ],
    signs: ['A WhatsApp code arrived that you did not ask for', 'The person typing may not be your cousin', 'Pressure to be quick'],
  },
  {
    id: 'kyc',
    app: 'sms',
    from: '07XX XXX 109',
    fromNote: 'Not in your contacts',
    time: '9:05',
    real: false,
    bubbles: [
      {
        text: 'SAFARICOM: Dear customer, your line will be SUSPENDED in 24hrs due to incomplete registration. Update your details here:',
        link: { shown: 'https://safaricom.co.ke.kyc-update.example/verify', realDomain: 'kyc-update.example' },
      },
    ],
    choices: [
      {
        label: 'Tap the link and update my details',
        result: 'harm',
        isTap: true,
        outcome: 'The page looks just like Safaricom and asks for your ID number and M-Pesa PIN. You have just given both to a scammer. The site was really kyc-update.example.',
      },
      {
        label: 'Press and hold the link to see where it goes',
        result: 'safe',
        outcome: 'Smart. Read the address from the right, up to the first /. It ends in kyc-update.example, not safaricom.co.ke. Anything can be put in front of a domain name to fool you.',
      },
      {
        label: 'Ignore it, and forward it to 333',
        result: 'safe',
        outcome: 'Safe. Your network does not threaten to cut your line by a text from a 07XX number with a link. Forward scam texts to 333.',
      },
    ],
    signs: ['A threat with a deadline', 'Sent from a phone number, not SAFARICOM', 'The link does not end in safaricom.co.ke'],
  },
  {
    id: 'otp',
    app: 'sms',
    from: 'Google',
    fromNote: 'You asked for this code a moment ago',
    time: '9:31',
    real: true,
    bubbles: [
      { text: 'You are signing in to Gmail on your new phone, and it says "We sent a code to your phone".', note: true },
      { text: 'G-552190 is your Google verification code.' },
    ],
    choices: [
      {
        label: 'Type it into the Gmail screen I have open',
        result: 'safe',
        outcome: 'Correct. You asked for this code and you are typing it into the app you opened yourself. That is the only safe place for any code.',
      },
      {
        label: 'Ignore it: codes are always a trick',
        result: 'overcautious',
        outcome: 'This one is real: you asked for it a moment ago. Codes are not the danger. Giving a code to someone else is.',
      },
    ],
    signs: ['You started this sign-in yourself', 'Nobody is asking you to send the code anywhere'],
  },
  {
    id: 'job',
    app: 'whatsapp',
    from: '+44 7XXX XXX 031',
    fromNote: 'Not in your contacts · "Grace | TopTalent HR"',
    time: '10:12',
    real: false,
    bubbles: [
      { text: 'Hello! I’m Grace from TopTalent HR 👋 We have part-time online work: like YouTube videos and earn Ksh 3,000–8,000 daily. No experience needed!' },
      { text: 'To activate your account, pay Ksh 1,000 registration to Till 5XXXXX. Only 5 slots left today ⏳' },
    ],
    choices: [
      {
        label: 'Pay the Ksh 1,000 to start',
        result: 'harm',
        outcome: 'At first they pay you small amounts for "tasks" so it feels real. Then they ask for bigger "deposits" to unlock your earnings. That money never comes back.',
      },
      {
        label: 'Ask for the company name and look it up myself',
        result: 'safe',
        outcome: 'Good. There is no TopTalent HR with an office or a website, just this chat. A real employer pays you; it never charges you to start.',
      },
      {
        label: 'Block and report the number',
        result: 'safe',
        outcome: 'Safe. In WhatsApp, open the chat, tap the name, then Block and Report. That helps stop them reaching others.',
      },
    ],
    signs: ['You pay to start a job', 'Big pay for almost no work', 'A stranger on a foreign number', 'A countdown to rush you'],
  },
  {
    id: 'mum',
    app: 'whatsapp',
    from: 'Mum',
    fromNote: 'Saved contact',
    time: '10:40',
    real: true,
    bubbles: [{ text: 'Umefika salama kazini? Usisahau kununua unga jioni ❤️' }],
    choices: [
      {
        label: 'Reply to Mum',
        result: 'safe',
        outcome: 'Of course. It is your mum, on her usual number, and she asks for nothing but a reply. Not every message is a trick.',
      },
      {
        label: 'Report it as a scam',
        result: 'overcautious',
        outcome: 'This one is real. Scams nearly always ask for money, a code, a click or your details. This asks for none of them.',
      },
    ],
    signs: ['A saved contact you know', 'It asks for no money, code, link or details'],
  },
  {
    id: 'apk',
    app: 'whatsapp',
    from: '07XX XXX 556',
    fromNote: 'Not in your contacts',
    time: '11:30',
    real: false,
    bubbles: [
      { text: 'Karibu kwa harusi ya Kevin na Achieng! 💍 Fungua invitation hapa 👇' },
      { text: '', attachment: { name: 'Harusi_Invitation.apk', size: '4.2 MB' } },
    ],
    choices: [
      {
        label: 'Open the invitation',
        result: 'harm',
        isTap: true,
        outcome: 'A file ending in .apk is an app, not a document. Installing it asks for permission to read your SMS, so it can see your M-Pesa and bank codes as they arrive.',
      },
      {
        label: 'Ask Kevin himself if he sent it',
        result: 'safe',
        outcome: 'Good. Kevin knows nothing about it. A real invitation is a photo or a PDF, never an app.',
      },
      {
        label: 'Delete it',
        result: 'safe',
        outcome: 'Safe. Never install a .apk that someone sends you in a chat, whoever it seems to come from.',
      },
    ],
    signs: ['The file ends in .apk, which means it is an app', 'From a number you do not know', 'Uses names you might recognise'],
  },
  {
    id: 'loan',
    app: 'sms',
    from: '07XX XXX 377',
    fromNote: 'Not in your contacts',
    time: '12:45',
    real: false,
    bubbles: [{ text: 'HONGERA! Umepata mkopo wa Ksh 30,000 kutoka FastCash. Lipa ada ya usajili Ksh 450 kwa Till 5XXXXX kupokea pesa yako leo.' }],
    choices: [
      {
        label: 'Pay the Ksh 450 fee',
        result: 'harm',
        outcome: 'Real lenders take their fees out of the loan. They never ask you to pay first. The Ksh 450 is gone, and no loan is coming.',
      },
      {
        label: 'Check whether FastCash is a licensed lender',
        result: 'safe',
        outcome: 'Good. It is not on the Central Bank of Kenya list of licensed digital credit providers. And you never applied for a loan.',
      },
      {
        label: 'Delete it',
        result: 'safe',
        outcome: 'Safe. A loan you never applied for, with a fee to pay first, is always a scam.',
      },
    ],
    signs: ['A loan you never asked for', 'A fee to pay before you get anything', 'From a phone number'],
  },
];

/** What the practice phone answers when you dial something. */
export function dial(code: string): string {
  const c = code.replace(/\s/g, '');
  if (c === '*334#')
    return [
      'M-PESA (simplified)',
      'Balance: Ksh 230.00',
      '',
      'Mini statement',
      '17/12  MAMA NJERI KIOSK  -350.00',
      '16/12  MARY WANJIKU      +500.00',
      '16/12  Airtime            -50.00',
      '',
      'No Ksh 2,500 has come in.',
    ].join('\n');
  if (c === '*#06#') return 'IMEI\n352099001761481\n\nWrite your IMEI down somewhere other than this phone. If the phone is stolen, your network and the police can use it to block the phone.';
  if (c === '100')
    return 'Calling 100…\n\nThis is a practice phone, so no call is made. On a real phone, Safaricom customer care can check your transactions and block your SIM or M-Pesa.';
  if (c === '333') return '333 is for texts, not calls.\n\nTo report a scam SMS, open it, choose Forward, and send it to 333.';
  if (!c) return 'Type a number or code first.';
  return 'This practice phone knows *334# (M-Pesa balance), *#06# (your IMEI) and 100 (Safaricom).';
}
