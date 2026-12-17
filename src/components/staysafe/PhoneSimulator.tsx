import React, { useRef, useState } from 'react';
import {
  ArrowLeft, CheckCircle, XCircle, AlertTriangle, MessageSquare, MessageCircle, Phone, Paperclip,
  RotateCcw, Smartphone, Info, Delete,
} from 'lucide-react';
import { MESSAGES, STORY, dial, type App, type PhoneMessage, type Result } from './phoneMessages';
import { useSaved } from './useSaved';

type Tab = App | 'phone';
type Answers = Record<string, number>;

const RESULT_STYLE: Record<Result, { box: string; icon: React.ReactNode; title: string }> = {
  safe: { box: 'border-success/30 bg-success/10', icon: <CheckCircle size={16} className="text-success shrink-0" />, title: 'Safe choice' },
  harm: { box: 'border-error/30 bg-error/10', icon: <XCircle size={16} className="text-error shrink-0" />, title: 'You fell for it' },
  overcautious: { box: 'border-warning/30 bg-warning/10', icon: <AlertTriangle size={16} className="text-warning shrink-0" />, title: 'No harm done, but this one was real' },
};

export const PhoneSimulator: React.FC = () => {
  const [answers, setAnswers] = useSaved<Answers>('phone-answers', {});
  const [tab, setTab] = useState<Tab>('sms');
  const [openId, setOpenId] = useState<string | null>(null);

  const results = MESSAGES.filter(m => m.id in answers).map(m => m.choices[answers[m.id]].result);
  const harmed = results.filter(r => r === 'harm').length;
  const overcautious = results.filter(r => r === 'overcautious').length;
  const done = results.length === MESSAGES.length;
  const open = MESSAGES.find(m => m.id === openId) ?? null;
  const unread = (app: App) => MESSAGES.filter(m => m.app === app && !(m.id in answers)).length;

  const choose = (m: PhoneMessage, i: number) => setAnswers(a => (m.id in a ? a : { ...a, [m.id]: i }));
  const reset = () => {
    setAnswers({});
    setOpenId(null);
    setTab('sms');
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr] items-start">
      {/* The phone */}
      <div className="mx-auto w-full max-w-[22rem] sm:rounded-[2.2rem] sm:border-[10px] sm:border-base-300 sm:shadow-xl overflow-hidden bg-base-100 rounded-2xl border border-base-300">
        <div className="flex items-center justify-between px-4 py-1.5 text-[11px] text-base-content/60 bg-base-200">
          <span className="font-mono">9:41</span>
          <span className="flex items-center gap-1"><Smartphone size={11} /> Practice phone</span>
        </div>

        <div className="h-[30rem] flex flex-col">
          {tab === 'phone' ? (
            <Dialer />
          ) : open ? (
            <Thread key={open.id} m={open} answer={answers[open.id]} onChoose={i => choose(open, i)} onBack={() => setOpenId(null)} />
          ) : (
            <Inbox app={tab} answers={answers} onOpen={setOpenId} />
          )}
        </div>

        <nav className="grid grid-cols-3 border-t border-base-300 bg-base-200 text-[11px]" aria-label="Practice phone apps">
          {([
            ['sms', 'Messages', <MessageSquare size={16} key="s" />],
            ['whatsapp', 'WhatsApp', <MessageCircle size={16} key="w" />],
            ['phone', 'Phone', <Phone size={16} key="p" />],
          ] as const).map(([id, label, icon]) => (
            <button
              key={id}
              type="button"
              className={`relative flex flex-col items-center gap-0.5 py-2 ${tab === id ? 'text-success' : 'text-base-content/60'}`}
              onClick={() => {
                setTab(id);
                setOpenId(null);
              }}
              aria-current={tab === id ? 'page' : undefined}
            >
              {icon}
              {label}
              {id !== 'phone' && unread(id) > 0 && (
                <span className="absolute top-1 right-[30%] badge badge-error badge-xs text-[9px] px-1">{unread(id)}</span>
              )}
            </button>
          ))}
        </nav>
      </div>

      {/* Instructions and score: above the phone on small screens */}
      <div className="space-y-4 order-first lg:order-none">
        <div className="p-4 rounded-lg bg-base-300 text-sm text-base-content/80 leading-relaxed">
          <p className="font-semibold text-base-content mb-1">How it works</p>
          <p>{STORY}</p>
          <ul className="mt-2 space-y-1 text-xs text-base-content/70 list-disc pl-4">
            <li>Open each message in Messages and WhatsApp, and choose what you would really do.</li>
            <li>Press and hold a link to see where it really goes, just like on a real phone.</li>
            <li>Use the Phone tab to dial codes, such as <span className="font-mono">*334#</span> to see your real M-Pesa balance.</li>
          </ul>
        </div>

        <div className="p-4 rounded-lg border border-base-300 bg-base-200" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-base-content">
              {results.length} of {MESSAGES.length} messages handled
            </p>
            {results.length > 0 && (
              <button type="button" className="btn btn-xs btn-ghost gap-1" onClick={reset}>
                <RotateCcw size={12} /> Start again
              </button>
            )}
          </div>
          <progress className="progress progress-success w-full mt-2" value={results.length} max={MESSAGES.length} />
          <div className="flex flex-wrap gap-3 mt-2 text-xs text-base-content/70">
            <span className="flex items-center gap-1"><CheckCircle size={12} className="text-success" /> {results.length - harmed - overcautious} safe</span>
            <span className="flex items-center gap-1"><XCircle size={12} className="text-error" /> {harmed} fell for it</span>
            <span className="flex items-center gap-1"><AlertTriangle size={12} className="text-warning" /> {overcautious} real ones doubted</span>
          </div>
          {done && (
            <div className={`mt-3 p-3 rounded-lg text-sm border ${harmed ? 'border-warning/30 bg-warning/10' : 'border-success/30 bg-success/10'}`}>
              {harmed === 0
                ? 'You got through the whole morning without losing anything. The habit that did it: check through your own route (your balance, a phone call, the real link) before you act.'
                : `You fell for ${harmed} of the ${MESSAGES.filter(m => !m.real).length} scams. Open them to read the warning signs, then press Start again for another go.`}
              {overcautious > 0 && ` You also doubted ${overcautious} real ${overcautious === 1 ? 'message' : 'messages'}: a real message matches something you did and asks for nothing.`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ─── Inbox ────────────────────────────────────────────────────────────────────

const Inbox: React.FC<{ app: App; answers: Answers; onOpen: (id: string) => void }> = ({ app, answers, onOpen }) => {
  const list = MESSAGES.filter(m => m.app === app).slice().reverse();
  return (
    <div className="flex-1 overflow-y-auto">
      <p className="px-4 pt-3 pb-2 text-lg font-semibold text-base-content">{app === 'sms' ? 'Messages' : 'WhatsApp'}</p>
      <ul>
        {list.map(m => {
          const answered = m.id in answers;
          const result = answered ? m.choices[answers[m.id]].result : null;
          const preview = m.bubbles.filter(b => !b.note).map(b => b.text || b.attachment?.name).join(' ');
          return (
            <li key={m.id}>
              <button type="button" className="w-full text-left px-4 py-3 flex gap-3 hover:bg-base-200 border-b border-base-200" onClick={() => onOpen(m.id)}>
                <span className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold ${app === 'whatsapp' ? 'bg-success/20 text-success' : 'bg-info/20 text-info'}`}>
                  {/^[\d+]/.test(m.from) ? '#' : m.from.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className={`text-sm truncate ${answered ? 'text-base-content/70' : 'font-semibold text-base-content'}`}>{m.from}</span>
                    <span className="text-[11px] text-base-content/50 shrink-0">{m.time}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="text-xs text-base-content/60 truncate flex-1">{preview}</span>
                    {result === 'safe' && <CheckCircle size={13} className="text-success shrink-0" aria-label="Handled safely" />}
                    {result === 'harm' && <XCircle size={13} className="text-error shrink-0" aria-label="Fell for it" />}
                    {result === 'overcautious' && <AlertTriangle size={13} className="text-warning shrink-0" aria-label="Doubted a real message" />}
                    {!answered && <span className="w-2 h-2 rounded-full bg-success shrink-0" aria-label="Not handled yet" />}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

// ─── One conversation ─────────────────────────────────────────────────────────

const Thread: React.FC<{ m: PhoneMessage; answer: number | undefined; onChoose: (i: number) => void; onBack: () => void }> = ({
  m, answer, onChoose, onBack,
}) => {
  const [peek, setPeek] = useState(false);
  const holdTimer = useRef<number | null>(null);
  const held = useRef(false);
  const tapChoice = m.choices.findIndex(c => c.isTap);
  const chosen = answer === undefined ? null : m.choices[answer];

  const startHold = () => {
    held.current = false;
    holdTimer.current = window.setTimeout(() => {
      held.current = true;
      setPeek(true);
    }, 450);
  };
  const endHold = () => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
  };
  const tap = () => {
    if (held.current) return;
    if (tapChoice >= 0 && answer === undefined) onChoose(tapChoice);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center gap-2 px-2 py-2 border-b border-base-300 bg-base-200">
        <button type="button" className="btn btn-ghost btn-xs btn-circle" onClick={onBack} aria-label="Back to the inbox">
          <ArrowLeft size={16} />
        </button>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-base-content truncate">{m.from}</p>
          <p className="text-[11px] text-base-content/50 truncate">{m.fromNote}</p>
        </div>
      </div>

      <div className={`flex-1 overflow-y-auto p-3 space-y-2 ${m.app === 'whatsapp' ? 'bg-success/5' : ''}`}>
        {m.bubbles.map((b, i) =>
          b.note ? (
            <p key={i} className="text-[11px] text-center text-base-content/60 bg-base-200 rounded-lg px-3 py-2 mx-2 flex gap-1.5 items-start">
              <Info size={12} className="shrink-0 mt-0.5" /> {b.text}
            </p>
          ) : (
            <div key={i} className="max-w-[85%] rounded-2xl rounded-tl-sm bg-base-200 px-3 py-2 text-[13px] leading-snug text-base-content break-words">
              {b.text}
              {b.link && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="link link-info text-left break-all select-none"
                    onPointerDown={startHold}
                    onPointerUp={endHold}
                    onPointerLeave={endHold}
                    onContextMenu={e => {
                      e.preventDefault();
                      setPeek(true);
                    }}
                    onClick={tap}
                  >
                    {b.link.shown}
                  </button>
                  {peek && (
                    <span className="block mt-2 p-2 rounded-lg bg-base-300 text-[12px]" role="status">
                      This link really goes to <strong className="text-error font-mono">{b.link.realDomain}</strong>
                      <span className="block text-base-content/60 mt-0.5">Look at the end of the name, just before the first /. That is who really owns the site.</span>
                    </span>
                  )}
                </>
              )}
              {b.attachment && (
                <button type="button" className="flex items-center gap-2 p-2 rounded-lg bg-base-300 w-full text-left" onClick={tap}>
                  <Paperclip size={16} className="shrink-0" />
                  <span className="min-w-0">
                    <span className="block font-mono text-[12px] truncate">{b.attachment.name}</span>
                    <span className="block text-[11px] text-base-content/50">{b.attachment.size} · tap to open</span>
                  </span>
                </button>
              )}
            </div>
          ),
        )}
        {m.bubbles.some(b => b.link) && !peek && answer === undefined && (
          <p className="text-[11px] text-base-content/50 text-center">Tip: press and hold the link (or right-click it) to see where it goes.</p>
        )}
      </div>

      <div className="border-t border-base-300 p-3 bg-base-100 max-h-[55%] overflow-y-auto">
        {chosen ? (
          <div className={`p-3 rounded-lg border text-[13px] leading-snug ${RESULT_STYLE[chosen.result].box}`} aria-live="polite">
            <p className="flex items-center gap-1.5 font-semibold text-base-content mb-1">
              {RESULT_STYLE[chosen.result].icon} {RESULT_STYLE[chosen.result].title}
            </p>
            <p className="text-base-content/80">{chosen.outcome}</p>
            <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-base-content/60">{m.real ? 'Why it is real' : 'Warning signs'}</p>
            <ul className="mt-1 space-y-0.5">
              {m.signs.map(s => (
                <li key={s} className="text-[12px] text-base-content/70 flex gap-1.5">
                  <span aria-hidden>•</span> {s}
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-xs btn-ghost mt-2 gap-1" onClick={onBack}>
              <ArrowLeft size={12} /> Back to the inbox
            </button>
          </div>
        ) : (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-base-content/60 mb-2">What do you do?</p>
            <div className="space-y-1.5">
              {m.choices.map((c, i) => (
                <button key={c.label} type="button" className="btn btn-sm btn-outline w-full justify-start h-auto min-h-8 py-1.5 text-left normal-case font-normal" onClick={() => onChoose(i)}>
                  {c.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ─── Dialer ───────────────────────────────────────────────────────────────────

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

const Dialer: React.FC = () => {
  const [number, setNumber] = useState('');
  const [screen, setScreen] = useState<string | null>(null);

  if (screen)
    return (
      <div className="flex-1 flex flex-col p-4">
        <pre className="flex-1 whitespace-pre-wrap font-mono text-[12px] leading-relaxed p-3 rounded-lg bg-base-200 text-base-content overflow-y-auto">{screen}</pre>
        <button type="button" className="btn btn-sm btn-ghost mt-3" onClick={() => { setScreen(null); setNumber(''); }}>
          Close
        </button>
      </div>
    );

  return (
    <div className="flex-1 flex flex-col p-4">
      <div className="flex items-center gap-2 h-12 border-b border-base-300 mb-3">
        <input
          className="flex-1 bg-transparent text-2xl font-mono text-center text-base-content outline-none"
          value={number}
          onChange={e => setNumber(e.target.value.replace(/[^\d*#+]/g, ''))}
          onKeyDown={e => e.key === 'Enter' && setScreen(dial(number))}
          placeholder="Dial a code"
          aria-label="Number or code to dial"
          inputMode="tel"
        />
        {number && (
          <button type="button" className="btn btn-ghost btn-xs btn-circle" onClick={() => setNumber(n => n.slice(0, -1))} aria-label="Delete last digit">
            <Delete size={16} />
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 flex-1 content-center">
        {KEYS.map(k => (
          <button key={k} type="button" className="btn btn-ghost text-xl font-mono h-12" onClick={() => setNumber(n => n + k)}>
            {k}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-success btn-circle mx-auto mt-3" onClick={() => setScreen(dial(number))} aria-label="Call">
        <Phone size={18} />
      </button>
      <p className="text-[11px] text-center text-base-content/50 mt-2">Try *334#, *#06# or 100</p>
    </div>
  );
};
