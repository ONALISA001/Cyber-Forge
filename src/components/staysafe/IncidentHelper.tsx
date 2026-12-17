import React from 'react';
import {
  ArrowLeft, Banknote, CheckCircle, Circle, Download, Heart, KeyRound, MessageCircle, Phone, RotateCcw, Smartphone,
} from 'lucide-react';
import { useSaved } from './useSaved';

type When = 'now' | 'today' | 'soon';

interface Step {
  when: When;
  title: string;
  detail: string;
  call?: { label: string; number: string };
}

interface Situation {
  id: string;
  label: string;
  icon: React.ReactNode;
  calm: string;
  steps: Step[];
}

const WHEN: Record<When, { label: string; badge: string }> = {
  now: { label: 'Right now', badge: 'badge-error' },
  today: { label: 'Today', badge: 'badge-warning' },
  soon: { label: 'This week', badge: 'badge-info' },
};

const SAFARICOM = { label: 'Call Safaricom', number: '100' };
const DCI = { label: 'Call DCI', number: '0800722203' };

const EVIDENCE: Step = {
  when: 'today',
  title: 'Save the evidence',
  detail: 'Take screenshots of the messages, the sender’s number or profile, and any M-Pesa confirmation (with its transaction code). Do not delete the chat.',
};

const SITUATIONS: Situation[] = [
  {
    id: 'sent-money',
    label: 'I sent money to a scammer',
    icon: <Banknote size={18} />,
    calm: 'Speed matters most here. The sooner your provider knows, the better the chance they can hold the money.',
    steps: [
      { when: 'now', title: 'Call your mobile money provider', detail: 'Say you were defrauded and give the transaction code from the confirmation SMS. Ask them to stop or hold the transaction.', call: SAFARICOM },
      { when: 'now', title: 'Stop talking to the scammer', detail: 'Do not send more money, even if they promise to refund you or say there is a "fee" to get it back.' },
      EVIDENCE,
      { when: 'today', title: 'Report it to the police', detail: 'Report at a police station or to the DCI, and ask for an OB number. Your provider or bank may ask for it.', call: DCI },
      { when: 'today', title: 'Forward the scam SMS to 333', detail: 'This reports the sender to Safaricom for free, so the number can be blocked.' },
      { when: 'soon', title: 'Watch out for "recovery" offers', detail: 'People who contact you offering to get your money back for a fee are a second scam. Real help never charges upfront.' },
    ],
  },
  {
    id: 'gave-code',
    label: 'I gave someone a code or PIN',
    icon: <KeyRound size={18} />,
    calm: 'What you do depends on which code it was. Do the steps that match.',
    steps: [
      { when: 'now', title: 'If it was your M-Pesa PIN or a bank code', detail: 'Call your provider or bank now and ask them to block or freeze your account, then change your PIN.', call: SAFARICOM },
      { when: 'now', title: 'If it was a login code (WhatsApp, Google, Facebook…)', detail: 'Open that app or account yourself and change your password. Then use "Log out of all devices" in its security settings.' },
      { when: 'now', title: 'Check for money that has moved', detail: 'Dial *334# (or open your bank app) and look at your recent transactions.' },
      { when: 'today', title: 'Turn on two-step verification', detail: 'Do it on every account you just secured, so a code alone can never take it again. The checklist above shows how.' },
      { when: 'today', title: 'Warn your contacts', detail: 'Tell family and friends not to send money or codes to your accounts until you say they are safe.' },
    ],
  },
  {
    id: 'whatsapp',
    label: 'Someone took over my WhatsApp',
    icon: <MessageCircle size={18} />,
    calm: 'You can take it back. Signing in again with your number logs the other person out.',
    steps: [
      { when: 'now', title: 'Sign in to WhatsApp again with your number', detail: 'Open WhatsApp, enter your number, and type the SMS code you receive. That logs the other person out as soon as you verify.' },
      { when: 'now', title: 'If it asks for a PIN you never set', detail: 'The attacker turned on two-step verification. You will have to wait 7 days before you can sign in without that PIN, but they are still logged out once you verify your number.' },
      { when: 'now', title: 'Warn your contacts', detail: 'Use another phone, SMS or a status on another app: "My WhatsApp was hacked. Do not send money or codes to it."' },
      { when: 'today', title: 'Turn on your own two-step verification', detail: 'Once you are back in: Settings > Account > Two-step verification > Turn on, and add your email.' },
      { when: 'today', title: 'Check Linked devices', detail: 'Settings > Linked devices. Log out of any computer or browser you do not recognise.' },
      { when: 'soon', title: 'Contact WhatsApp if you cannot get back in', detail: 'In WhatsApp go to Settings > Help > Contact us, and explain your account was stolen.' },
    ],
  },
  {
    id: 'phone-stolen',
    label: 'My phone was stolen',
    icon: <Smartphone size={18} />,
    calm: 'Use a friend’s phone or a computer for these steps. Your SIM and M-Pesa come first.',
    steps: [
      { when: 'now', title: 'Block your SIM and M-Pesa', detail: 'From another phone, call your network and ask them to block your SIM and your M-Pesa until you replace the SIM.', call: SAFARICOM },
      { when: 'now', title: 'Lock or erase the phone', detail: 'Android: go to google.com/android/find. iPhone: go to icloud.com/find. Sign in, lock the phone and show a message. Erase it if it will not come back.' },
      { when: 'now', title: 'Change your email password', detail: 'From a safe device, change your Google or Apple password and log out of all devices.' },
      { when: 'today', title: 'Report it to the police', detail: 'Get a police abstract. Give them your IMEI (the number from *#06#) if you wrote it down.' },
      { when: 'today', title: 'Replace your SIM', detail: 'Go to an official shop with your ID to get a replacement SIM on the same number.' },
      { when: 'soon', title: 'Check your M-Pesa and bank statements', detail: 'Look for anything you did not do, and report it straight away.' },
    ],
  },
  {
    id: 'installed-app',
    label: 'I installed a suspicious app or file',
    icon: <Download size={18} />,
    calm: 'Cut it off from the internet first, then remove it.',
    steps: [
      { when: 'now', title: 'Turn on Airplane mode', detail: 'This stops the app sending anything while you deal with it.' },
      { when: 'now', title: 'Remove the app', detail: 'Settings > Apps, find the app and tap Uninstall. If Uninstall is greyed out, look in Settings for "Device admin apps" and turn it off for that app first.' },
      { when: 'now', title: 'Check special permissions', detail: 'In Settings, search for "Accessibility" and "SMS". Turn them off for any app you do not recognise.' },
      { when: 'today', title: 'Scan the phone', detail: 'Play Store > your profile > Play Protect > Scan.' },
      { when: 'today', title: 'Change your PINs and passwords from another device', detail: 'Change your M-Pesa PIN and your email password. If you typed a bank PIN while the app was installed, call your bank.', call: SAFARICOM },
    ],
  },
  {
    id: 'threatened',
    label: 'Someone is threatening to share my photos',
    icon: <Heart size={18} />,
    calm: 'This is not your fault, and you are not the one in trouble. You do not have to handle it alone.',
    steps: [
      { when: 'now', title: 'Do not pay, and stop replying', detail: 'Paying almost never stops it; it shows them you will pay again.' },
      EVIDENCE,
      { when: 'today', title: 'Block and report the account', detail: 'Report the profile on the app it came from, after you have saved your screenshots.' },
      { when: 'today', title: 'Tell someone you trust', detail: 'A friend, family member or counsellor. If you are under 18, you can call Childline Kenya on 116 for free.', call: { label: 'Call Childline', number: '116' } },
      { when: 'today', title: 'Report it to the police', detail: 'Threatening to share private images is a crime. Report to the police or the DCI.', call: DCI },
      { when: 'soon', title: 'Ask for help removing images', detail: 'If you are 18 or over, StopNCII.org can help stop intimate images being shared on many big platforms, without you sending the images to anyone.' },
    ],
  },
];

export const IncidentHelper: React.FC = () => {
  const [picked, setPicked] = useSaved<string | null>('incident', null);
  const [ticked, setTicked] = useSaved<Record<string, boolean>>('incident-steps', {});
  const s = SITUATIONS.find(x => x.id === picked);

  if (!s)
    return (
      <div>
        <p className="text-sm text-base-content/70 mb-3">What happened? Pick the closest one and you will get the steps in the order that matters.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {SITUATIONS.map(x => (
            <button key={x.id} type="button" className="btn btn-outline justify-start h-auto min-h-12 py-2 gap-3 normal-case font-medium text-left" onClick={() => setPicked(x.id)}>
              <span className="text-error shrink-0">{x.icon}</span>
              {x.label}
            </button>
          ))}
        </div>
      </div>
    );

  const key = (i: number) => `${s.id}:${i}`;
  const count = s.steps.filter((_, i) => ticked[key(i)]).length;
  const clear = () => setTicked(t => Object.fromEntries(Object.entries(t).filter(([k]) => !k.startsWith(`${s.id}:`))));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <button type="button" className="btn btn-ghost btn-xs gap-1" onClick={() => setPicked(null)}>
          <ArrowLeft size={12} /> Something else happened
        </button>
        {count > 0 && (
          <button type="button" className="btn btn-ghost btn-xs gap-1" onClick={clear}>
            <RotateCcw size={12} /> Clear ticks
          </button>
        )}
      </div>
      <h3 className="text-base font-semibold text-base-content flex items-center gap-2">
        <span className="text-error">{s.icon}</span> {s.label}
      </h3>
      <p className="text-sm text-base-content/70 mt-1 mb-3">{s.calm}</p>
      <ol className="space-y-2">
        {s.steps.map((step, i) => {
          const done = !!ticked[key(i)];
          const firstOfGroup = i === 0 || s.steps[i - 1].when !== step.when;
          return (
            <React.Fragment key={step.title}>
              {firstOfGroup && (
                <li aria-hidden className="pt-1">
                  <span className={`badge badge-sm ${WHEN[step.when].badge}`}>{WHEN[step.when].label}</span>
                </li>
              )}
              <li className={`flex items-start gap-3 p-3 rounded-lg ${done ? 'bg-success/5 border border-success/20' : 'bg-base-300'}`}>
                <button
                  type="button"
                  className="mt-0.5 shrink-0"
                  onClick={() => setTicked(t => ({ ...t, [key(i)]: !t[key(i)] }))}
                  aria-pressed={done}
                  aria-label={`${done ? 'Untick' : 'Tick'}: ${step.title}`}
                >
                  {done ? <CheckCircle size={20} className="text-success" /> : <Circle size={20} className="text-base-content/40" />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold ${done ? 'text-base-content/60 line-through' : 'text-base-content'}`}>
                    <span className="sr-only">{WHEN[step.when].label}: </span>
                    {step.title}
                  </p>
                  <p className="text-xs text-base-content/70 mt-0.5 leading-relaxed">{step.detail}</p>
                  {step.call && (
                    <a href={`tel:${step.call.number}`} className="btn btn-success btn-xs mt-2 gap-1 font-mono">
                      <Phone size={12} /> {step.call.label} ({step.call.number})
                    </a>
                  )}
                </div>
              </li>
            </React.Fragment>
          );
        })}
      </ol>
      <p className="text-sm mt-3 text-base-content/70" aria-live="polite">
        {count === s.steps.length ? 'You have done every step. Well done for acting quickly.' : `${count} of ${s.steps.length} steps done.`}
      </p>
    </div>
  );
};
