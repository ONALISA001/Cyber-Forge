import React, { useState } from 'react';
import { CheckCircle, ChevronDown, ChevronUp, Circle, RotateCcw, Zap } from 'lucide-react';
import { useSaved } from './useSaved';

type Device = 'android' | 'iphone';

interface CheckItem {
  id: string;
  title: string;
  why: string;
  android: string[];
  iphone: string[];
  /** Something you can do in under a minute, right now. */
  quick?: boolean;
  caution?: string;
}

// Menu names differ a little between phone makers and versions. The steps
// say so, and give a search word for the Settings app when the path differs.
const ITEMS: CheckItem[] = [
  {
    id: 'screen-lock',
    title: 'Lock your screen with a PIN or fingerprint',
    why: 'A thief with an unlocked phone can open M-Pesa, WhatsApp and your email in seconds.',
    android: ['Open Settings.', 'Tap Security (or Security & privacy) > Screen lock.', 'Choose PIN, and add your fingerprint if your phone has one.', 'Set the screen to lock after 30 seconds or less (Display > Screen timeout).'],
    iphone: ['Open Settings.', 'Tap Face ID & Passcode (or Touch ID & Passcode).', 'Tap Turn Passcode On and choose a 6-digit code.'],
    quick: true,
  },
  {
    id: 'imei',
    title: 'Write down your IMEI number',
    why: 'If your phone is stolen, your network and the police use the IMEI to block it.',
    android: ['Open the phone dialer and dial *#06#.', 'Write the number on paper at home, or save it in your email, not only on this phone.'],
    iphone: ['Open the phone dialer and dial *#06# (or Settings > General > About).', 'Write the number on paper at home, or save it in your email, not only on this phone.'],
    quick: true,
  },
  {
    id: 'whatsapp-2sv',
    title: 'Turn on WhatsApp two-step verification',
    why: 'Then nobody can take your WhatsApp with a stolen 6-digit SMS code alone.',
    android: ['Open WhatsApp > the three dots > Settings > Account > Two-step verification.', 'Tap Turn on, choose a 6-digit PIN you will remember, and add your email.'],
    iphone: ['Open WhatsApp > Settings > Account > Two-step verification.', 'Tap Turn On, choose a 6-digit PIN you will remember, and add your email.'],
    quick: true,
  },
  {
    id: 'find-phone',
    title: 'Make sure you can find, lock or erase your phone',
    why: 'If it is stolen, you can lock it and wipe your data from any other phone or computer.',
    android: ['Open Settings and search for "Find My Device".', 'Turn it on, and make sure Location is on.', 'Remember the address google.com/android/find for when you need it.'],
    iphone: ['Open Settings > your name > Find My > Find My iPhone.', 'Turn it on, and turn on Send Last Location.', 'Remember the address icloud.com/find for when you need it.'],
  },
  {
    id: 'account-2sv',
    title: 'Turn on 2-step verification for your Google or Apple account',
    why: 'Your email account can reset every other password you have. Protect it first.',
    android: ['Open Settings > Google > Manage your Google Account > Security.', 'Tap 2-Step Verification and follow the steps.', 'While there, check your recovery phone and email are current.'],
    iphone: ['Open Settings > your name > Sign-In & Security.', 'Make sure Two-Factor Authentication is On.', 'Check your trusted phone number is current.'],
  },
  {
    id: 'unique-email-password',
    title: 'Use a password for your email that you use nowhere else',
    why: 'When one website leaks passwords, criminals try them on email accounts first.',
    android: ['Use a long passphrase of 3–4 random words, like Mango-Bicycle-Rain-42.', 'Change it at myaccount.google.com > Security > Password.', 'Let Google Password Manager remember your other passwords.'],
    iphone: ['Use a long passphrase of 3–4 random words, like Mango-Bicycle-Rain-42.', 'Change your email password in that email provider’s security settings.', 'Let iCloud Keychain (Settings > Passwords) remember your other passwords.'],
  },
  {
    id: 'unknown-apps',
    title: 'Block apps from outside the official store',
    why: 'Fake apps sent on WhatsApp can read your SMS codes and empty your M-Pesa.',
    android: ['Open Settings and search for "Install unknown apps".', 'Make sure it is off for WhatsApp, Chrome, Files and every other app.', 'In the Play Store, tap your profile > Play Protect and make sure scanning is on.'],
    iphone: ['iPhones only install apps from the App Store, so keep it that way.', 'Never install a "profile" or test app someone sends you a link to.', 'Install iOS updates when they appear (Settings > General > Software Update).'],
  },
  {
    id: 'sim-pin',
    title: 'Put a PIN on your SIM card',
    why: 'Then a thief who puts your SIM in another phone cannot receive your codes and calls.',
    android: ['Open Settings and search for "SIM lock" (often Security > More security settings > SIM card lock).', 'Turn on Lock SIM card and enter the current SIM PIN.', 'Change it to a new 4–8 digit PIN.'],
    iphone: ['Open Settings > Mobile Data (or Cellular) > SIM PIN.', 'Turn it on, enter the current SIM PIN, then tap Change PIN.'],
    caution: 'You need your SIM’s current PIN first. Your network can tell you its default. Three wrong tries lock the SIM until you enter its PUK code, which your network can give you.',
  },
  {
    id: 'mpesa-pin',
    title: 'Make your M-Pesa PIN one nobody can guess',
    why: 'Not your birthday, your year of birth, or the same as your screen lock.',
    android: ['Dial *334# or open the M-PESA app.', 'Go to My Account > Change PIN and follow the steps.'],
    iphone: ['Dial *334# or open the M-PESA app.', 'Go to My Account > Change PIN and follow the steps.'],
  },
];

export const SafetyChecklist: React.FC = () => {
  const [done, setDone] = useSaved<Record<string, boolean>>('checklist', {});
  const [device, setDevice] = useSaved<Device>('device', 'android');
  const [open, setOpen] = useState<string | null>(null);
  const count = ITEMS.filter(i => done[i.id]).length;
  const toggle = (id: string) => setDone(d => ({ ...d, [id]: !d[id] }));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="join" role="group" aria-label="Your phone">
          {(['android', 'iphone'] as const).map(d => (
            <button key={d} type="button" className={`btn btn-xs join-item ${device === d ? 'btn-success' : 'btn-ghost border-base-300'}`} onClick={() => setDevice(d)} aria-pressed={device === d}>
              {d === 'android' ? 'Android' : 'iPhone'}
            </button>
          ))}
        </div>
        {count > 0 && (
          <button type="button" className="btn btn-xs btn-ghost gap-1" onClick={() => setDone({})}>
            <RotateCcw size={12} /> Clear ticks
          </button>
        )}
      </div>

      <div className="p-3 rounded-lg bg-base-300 mb-3" aria-live="polite">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-base-content">
            {count === ITEMS.length ? 'Your phone is well protected' : `${count} of ${ITEMS.length} done`}
          </span>
          <span className="text-xs text-base-content/50">Saved on this device only</span>
        </div>
        <progress className="progress progress-success w-full mt-2" value={count} max={ITEMS.length} />
      </div>

      <ul className="space-y-2">
        {ITEMS.map(item => {
          const isOpen = open === item.id;
          const isDone = !!done[item.id];
          return (
            <li key={item.id} className={`rounded-lg border ${isDone ? 'border-success/30 bg-success/5' : 'border-base-300 bg-base-300'}`}>
              <div className="flex items-start gap-3 p-3">
                <button
                  type="button"
                  className="mt-0.5 shrink-0"
                  onClick={() => toggle(item.id)}
                  aria-pressed={isDone}
                  aria-label={`${isDone ? 'Untick' : 'Tick'}: ${item.title}`}
                >
                  {isDone ? <CheckCircle size={20} className="text-success" /> : <Circle size={20} className="text-base-content/40" />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-semibold ${isDone ? 'text-base-content/60 line-through' : 'text-base-content'}`}>
                    {item.title}
                    {item.quick && !isDone && (
                      <span className="badge badge-warning badge-xs ml-2 gap-0.5 align-middle"><Zap size={9} /> 1 minute</span>
                    )}
                  </p>
                  <p className="text-xs text-base-content/60 mt-0.5">{item.why}</p>
                  <button type="button" className="btn btn-ghost btn-xs gap-1 px-1 mt-1 text-info" onClick={() => setOpen(isOpen ? null : item.id)} aria-expanded={isOpen}>
                    {isOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />} Show me how on {device === 'android' ? 'Android' : 'iPhone'}
                  </button>
                  {isOpen && (
                    <div className="mt-1">
                      <ol className="list-decimal pl-5 space-y-1 text-xs text-base-content/80">
                        {item[device].map(step => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                      {item.caution && (
                        <p className="mt-2 text-xs p-2 rounded bg-warning/10 border border-warning/20 text-base-content/80">{item.caution}</p>
                      )}
                      {!isDone && (
                        <button type="button" className="btn btn-success btn-xs mt-2 gap-1" onClick={() => toggle(item.id)}>
                          <CheckCircle size={12} /> I’ve done this
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] text-base-content/50 mt-2">Menu names differ a little between phone makers. If a step does not match, search the Settings app for the word in quotes.</p>
    </div>
  );
};
