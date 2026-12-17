import React, { useMemo, useState } from 'react';
import {
  ArrowLeft, BookOpen, CheckCircle, Circle, Clock, Download, ExternalLink, FileText, FolderSearch,
  Lightbulb, Lock, RotateCcw, Search, Terminal as TerminalIcon, Trophy, Unlock, XCircle,
} from 'lucide-react';
import { allCases } from '../cases';
import { BINARY, CaseQuestion, InvestigationCase, LessonRef } from '../cases/types';
import { courses } from '../data';
import { ProgressData } from '../types';
import { CaseTerminal } from './cases/CaseTerminal';
import { SiemSearch } from './cases/SiemSearch';

// ─── Saved progress ─────────────────────────────────────────────────────────

interface CaseProgress {
  answers: Record<string, { value: string; correct: boolean; tries: number }>;
  hints: string[];
  revealed: boolean;
  report: string;
  /** Opened without finishing the lessons first. */
  unlocked?: boolean;
}

const STORE = 'cyberforge-cases-v1';
const OPEN_KEY = 'cyberforge-open-case';
const courseTitle = (id: string) => courses.find(c => c.id === id)?.title ?? id;

type OpenLesson = (courseId: string, module: string) => void;
const empty = (): CaseProgress => ({ answers: {}, hints: [], revealed: false, report: '' });

function loadAll(): Record<string, CaseProgress> {
  try {
    return JSON.parse(localStorage.getItem(STORE) || '{}');
  } catch {
    return {};
  }
}
function saveAll(all: Record<string, CaseProgress>) {
  localStorage.setItem(STORE, JSON.stringify(all));
}

function scoreOf(c: InvestigationCase, p: CaseProgress) {
  let score = 0;
  for (const q of c.questions) {
    if (!p.answers[q.id]?.correct) continue;
    score += p.hints.includes(q.id) ? Math.ceil(q.points / 2) : q.points;
  }
  return score;
}
const solvedCount = (c: InvestigationCase, p: CaseProgress) => c.questions.filter(q => p.answers[q.id]?.correct).length;

// ─── Coming next ────────────────────────────────────────────────────────────

const UPCOMING = [
  { title: 'Friday night ransomware', skill: 'Windows event logs', difficulty: 'Intermediate' },
  { title: 'The leaked cloud key', skill: 'AWS CloudTrail', difficulty: 'Intermediate' },
  { title: 'Data walking out the door', skill: 'Insider threat & network logs', difficulty: 'Advanced' },
  { title: 'Someone is in the shop admin', skill: 'Web server logs', difficulty: 'Intermediate' },
];

// ─── Page ───────────────────────────────────────────────────────────────────

export const Investigations: React.FC<{
  progress: ProgressData;
  onOpenLesson: OpenLesson;
  onOpenCourse: (courseId: string) => void;
}> = ({ progress: learning, onOpenLesson, onOpenCourse }) => {
  const cases = useMemo(allCases, []);
  const [all, setAll] = useState<Record<string, CaseProgress>>(loadAll);
  // Remembered for the session, so coming back from a lesson reopens the case.
  const [openId, setOpenIdState] = useState<string | null>(() => sessionStorage.getItem(OPEN_KEY));
  const setOpenId = (id: string | null) => {
    if (id) sessionStorage.setItem(OPEN_KEY, id);
    else sessionStorage.removeItem(OPEN_KEY);
    setOpenIdState(id);
  };

  const update = (caseId: string) => (fn: (p: CaseProgress) => CaseProgress) => {
    setAll(prev => {
      const next = { ...prev, [caseId]: fn(prev[caseId] ?? empty()) };
      saveAll(next);
      return next;
    });
  };

  const missing = (c: InvestigationCase) => c.prerequisites.filter(id => !learning.completedCourses.includes(id));
  const started = (p?: CaseProgress) => !!p && (Object.keys(p.answers).length > 0 || p.hints.length > 0 || p.revealed || !!p.unlocked);
  const isOpenable = (c: InvestigationCase) => missing(c).length === 0 || started(all[c.id]);

  const open = cases.find(c => c.id === openId);
  if (open && isOpenable(open))
    return <CaseView c={open} p={all[open.id] ?? empty()} update={update(open.id)} onBack={() => setOpenId(null)} onOpenLesson={onOpenLesson} />;

  return (
    <div className="fade-in p-6 overflow-y-auto h-full scrollbar-thin">
      <div className="flex items-center gap-3 mb-1">
        <FolderSearch size={28} className="text-success" />
        <h1 className="text-2xl font-bold text-base-content">Investigations</h1>
      </div>
      <p className="text-base-content/60 mb-6 max-w-3xl">
        Real-world cases, worked the way a SOC analyst works them. You get a ticket and a copy of the evidence, with no instructions to
        copy. Each case unlocks when you finish the lessons it builds on, and every question links back to the lesson that teaches it.
      </p>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {cases.map(c => {
          const p = all[c.id] ?? empty();
          const solved = solvedCount(c, p);
          const done = solved === c.questions.length || p.revealed;
          const need = missing(c);
          const locked = !isOpenable(c);
          return (
            <div key={c.id} className={`card bg-base-200 border ${locked ? 'border-base-300' : 'border-success/40 hover:border-success'} transition-colors`}>
              <div className="card-body p-5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="badge badge-info badge-sm">{c.difficulty}</span>
                  <span className="badge badge-ghost badge-sm">{c.role}</span>
                  <span className="flex items-center gap-1 text-base-content/50 ml-auto">
                    {locked ? <><Lock size={12} /> Locked</> : <><Clock size={12} /> ~{c.minutes} min</>}
                  </span>
                </div>
                <h2 className="card-title text-lg mt-1">{c.title}</h2>
                <p className="text-sm text-base-content/70">{c.summary}</p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {c.skills.map(s => (
                    <span key={s} className="badge badge-outline badge-xs">{s}</span>
                  ))}
                </div>

                <div className="mt-3">
                  <div className="text-xs font-semibold text-base-content/60 mb-1">{locked ? 'Finish these courses to unlock it' : 'Builds on'}</div>
                  <div className="flex flex-col gap-1">
                    {c.prerequisites.map(id => {
                      const ok = !need.includes(id);
                      return (
                        <button
                          key={id}
                          className="flex items-center gap-1.5 text-xs text-left hover:underline w-fit"
                          onClick={() => onOpenCourse(id)}
                          title="Open this course"
                        >
                          {ok ? <CheckCircle size={13} className="text-success shrink-0" /> : <Circle size={13} className="text-base-content/40 shrink-0" />}
                          <span className={ok ? '' : 'text-base-content/70'}>{courseTitle(id)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {locked ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button className="btn btn-sm btn-outline btn-success" onClick={() => onOpenCourse(need[0])}>
                      <BookOpen size={14} /> Start learning
                    </button>
                    <button
                      className="btn btn-ghost btn-xs text-base-content/50 gap-1"
                      onClick={() => {
                        if (confirm('Unlock this case without finishing the courses? You can still use the lesson clues on each question.')) {
                          update(c.id)(x => ({ ...x, unlocked: true }));
                          setOpenId(c.id);
                        }
                      }}
                    >
                      <Unlock size={12} /> I already know this
                    </button>
                  </div>
                ) : (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs text-base-content/60 mb-1">
                      <span>{done ? 'Case closed' : solved ? `${solved} of ${c.questions.length} answered` : 'Not started'}</span>
                      <span>Score {scoreOf(c, p)}/100</span>
                    </div>
                    <progress className="progress progress-success w-full" value={solved} max={c.questions.length} />
                    <button className="btn btn-sm btn-success w-full mt-3" onClick={() => setOpenId(c.id)}>
                      {done ? 'Review case' : solved ? 'Continue' : 'Open case'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {UPCOMING.map(u => (
          <div key={u.title} className="card bg-base-200/50 border border-base-300 opacity-70">
            <div className="card-body p-5">
              <div className="flex items-center gap-2 text-xs">
                <span className="badge badge-ghost badge-sm">{u.difficulty}</span>
                <span className="flex items-center gap-1 text-base-content/50 ml-auto">
                  <Lock size={12} /> Coming soon
                </span>
              </div>
              <h2 className="card-title text-lg mt-1">{u.title}</h2>
              <p className="text-sm text-base-content/60">{u.skill}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ─── One case ───────────────────────────────────────────────────────────────

type Tool = 'terminal' | 'siem' | 'files';

const CaseView: React.FC<{
  c: InvestigationCase;
  p: CaseProgress;
  update: (fn: (p: CaseProgress) => CaseProgress) => void;
  onBack: () => void;
  onOpenLesson: OpenLesson;
}> = ({ c, p, update, onBack, onOpenLesson }) => {
  const ws = useMemo(() => c.workspace(), [c]);
  const shellCtx = useMemo(
    () => ({ files: ws.files, user: ws.user, host: ws.host, ps: ws.ps, date: ws.date, lsDate: ws.lsDate, tips: ws.tips }),
    [ws],
  );
  const [tool, setTool] = useState<Tool>('terminal');
  const solved = solvedCount(c, p);
  const finished = solved === c.questions.length || p.revealed;
  const score = scoreOf(c, p);

  return (
    <div className="fade-in p-4 md:p-6 overflow-y-auto h-full scrollbar-thin">
      <button className="btn btn-ghost btn-sm gap-1 mb-3" onClick={onBack}>
        <ArrowLeft size={16} /> All investigations
      </button>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="badge badge-info badge-sm">{c.difficulty}</span>
            <span className="badge badge-ghost badge-sm">{c.role}</span>
          </div>
          <h1 className="text-2xl font-bold">{c.title}</h1>
        </div>
        <div className="text-right">
          <div className="text-xs text-base-content/60">Score</div>
          <div className="text-2xl font-bold text-success">{score}<span className="text-base text-base-content/50">/100</span></div>
          <div className="text-xs text-base-content/60">{solved} of {c.questions.length} answered</div>
        </div>
      </div>

      {/* Ticket */}
      <div className="card bg-base-200 border-l-4 border-warning mb-4">
        <div className="card-body p-4">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-base-content/60">
            <span className="font-mono font-semibold text-warning">{c.ticket.id}</span>
            <span>{c.ticket.priority}</span>
            <span>Opened {c.ticket.opened}</span>
            <span>Reporter: {c.ticket.reporter}</span>
          </div>
          <p className="text-sm mt-1">{c.ticket.body}</p>
          <details className="mt-1">
            <summary className="text-xs cursor-pointer text-base-content/60">Where to start</summary>
            <ul className="list-disc list-inside text-xs text-base-content/70 mt-1 space-y-0.5">
              {c.startHere.map(s => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </details>
        </div>
      </div>

      <div className="grid xl:grid-cols-5 gap-4">
        {/* Tools */}
        <div className="xl:col-span-3 min-w-0">
          <div role="tablist" className="tabs tabs-boxed mb-2 bg-base-200 w-fit">
            <button role="tab" className={`tab gap-1 ${tool === 'terminal' ? 'tab-active' : ''}`} onClick={() => setTool('terminal')}>
              <TerminalIcon size={14} /> Terminal
            </button>
            <button role="tab" className={`tab gap-1 ${tool === 'siem' ? 'tab-active' : ''}`} onClick={() => setTool('siem')}>
              <Search size={14} /> SIEM
            </button>
            <button role="tab" className={`tab gap-1 ${tool === 'files' ? 'tab-active' : ''}`} onClick={() => setTool('files')}>
              <FileText size={14} /> Evidence files
            </button>
          </div>
          {/* Keep the terminal mounted so its history survives tab switches. */}
          <div className={tool === 'terminal' ? '' : 'hidden'}>
            <CaseTerminal key={c.id} ctx={shellCtx} startDir={ws.startDir} banner={ws.banner} />
          </div>
          {tool === 'siem' && <SiemSearch events={ws.events} siem={ws.siem} />}
          {tool === 'files' && <EvidenceFiles files={ws.files} first={ws.firstFile} />}
        </div>

        {/* Questions */}
        <div className="xl:col-span-2 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Your findings</h2>
            {!finished && (
              <button
                className="btn btn-ghost btn-xs text-base-content/50"
                onClick={() => {
                  if (confirm('Show all the answers? Questions you have not solved will score 0.')) update(x => ({ ...x, revealed: true }));
                }}
              >
                I’m stuck, show answers
              </button>
            )}
          </div>
          {c.questions.map((q, i) => (
            <QuestionCard key={q.id} n={i + 1} q={q} p={p} update={update} onOpenLesson={onOpenLesson} />
          ))}
        </div>
      </div>

      {finished && <Debrief c={c} p={p} score={score} update={update} />}

      <div className="mt-8 text-center">
        <button
          className="btn btn-ghost btn-xs gap-1 text-base-content/40"
          onClick={() => {
            if (confirm('Start this case again? Your answers and score will be cleared.')) update(() => empty());
          }}
        >
          <RotateCcw size={12} /> Restart case
        </button>
      </div>
    </div>
  );
};

// ─── Questions ──────────────────────────────────────────────────────────────

const QuestionCard: React.FC<{
  n: number;
  q: CaseQuestion;
  p: CaseProgress;
  update: (fn: (p: CaseProgress) => CaseProgress) => void;
  onOpenLesson: OpenLesson;
}> = ({ n, q, p, update, onOpenLesson }) => {
  const saved = p.answers[q.id];
  const [value, setValue] = useState(saved?.value ?? '');
  const [wrong, setWrong] = useState(false);
  const hinted = p.hints.includes(q.id);
  const solved = !!saved?.correct;
  const shown = solved || p.revealed;

  const submit = (v = value) => {
    if (!v.trim() || solved || p.revealed) return;
    const correct = q.check(v);
    setWrong(!correct);
    update(x => ({
      ...x,
      answers: { ...x.answers, [q.id]: { value: v, correct, tries: (x.answers[q.id]?.tries ?? 0) + 1 } },
    }));
  };

  return (
    <div className={`rounded-lg border p-3 ${solved ? 'border-success/50 bg-success/5' : shown ? 'border-base-300 bg-base-200/50' : 'border-base-300 bg-base-200'}`}>
      <div className="flex gap-2">
        <span className="text-xs font-mono text-base-content/50 mt-0.5">{n}.</span>
        <div className="flex-1 min-w-0">
          <div className="flex justify-between gap-2">
            <p className="text-sm font-medium">{q.prompt}</p>
            <span className="text-xs text-base-content/50 whitespace-nowrap">
              {solved ? <CheckCircle size={16} className="text-success" /> : `${hinted ? Math.ceil(q.points / 2) : q.points} pts`}
            </span>
          </div>

          {!shown && q.kind === 'text' && (
            <form
              className="flex gap-2 mt-2"
              onSubmit={e => {
                e.preventDefault();
                submit();
              }}
            >
              <input
                className={`input input-bordered input-sm flex-1 font-mono text-xs ${wrong ? 'input-error' : ''}`}
                placeholder={q.placeholder}
                value={value}
                onChange={e => {
                  setValue(e.target.value);
                  setWrong(false);
                }}
                aria-label={`Answer to question ${n}`}
                spellCheck={false}
              />
              <button className="btn btn-sm btn-outline btn-success" type="submit">Check</button>
            </form>
          )}
          {!shown && q.kind === 'choice' && (
            <div className="mt-2 space-y-1">
              {q.choices!.map(ch => (
                <button
                  key={ch}
                  className={`btn btn-xs btn-block justify-start h-auto py-1.5 font-normal normal-case text-left ${wrong && value === ch ? 'btn-error btn-outline' : 'btn-ghost bg-base-300/50'}`}
                  onClick={() => {
                    setValue(ch);
                    submit(ch);
                  }}
                >
                  {ch}
                </button>
              ))}
            </div>
          )}

          {wrong && !shown && (
            <p className="text-xs text-error mt-1 flex items-center gap-1">
              <XCircle size={12} /> Not quite. Check the evidence again{saved && saved.tries > 1 ? ` (${saved.tries} tries)` : ''}.
            </p>
          )}

          {!shown && q.learn && <LessonClue learn={q.learn} onOpenLesson={onOpenLesson} />}

          {!shown && (
            <div className="mt-1.5">
              {hinted ? (
                <p className="text-xs text-warning/90 flex gap-1">
                  <Lightbulb size={12} className="shrink-0 mt-0.5" /> {q.hint}
                </p>
              ) : (
                <button
                  className="btn btn-ghost btn-xs gap-1 text-base-content/50 px-1"
                  onClick={() => update(x => ({ ...x, hints: [...x.hints, q.id] }))}
                >
                  <Lightbulb size={12} /> Hint (halves this question’s points)
                </button>
              )}
            </div>
          )}

          {shown && (
            <div className="mt-1.5 text-xs">
              <p>
                <span className="text-base-content/50">{solved ? 'Your answer: ' : 'Answer: '}</span>
                <span className="font-mono text-success">{solved ? saved!.value : q.answer}</span>
              </p>
              <p className="text-base-content/70 mt-1">{q.explanation}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/** A free clue: the lesson that teaches what the question needs. */
const LessonClue: React.FC<{ learn: LessonRef; onOpenLesson: OpenLesson }> = ({ learn, onOpenLesson }) => (
  <button
    className="mt-1.5 flex items-start gap-1 text-xs text-info/90 hover:underline text-left"
    onClick={() => onOpenLesson(learn.courseId, learn.module)}
    title="Free clue: opens the lesson. Your answers are saved."
  >
    <BookOpen size={12} className="shrink-0 mt-0.5" />
    <span>
      Clue (free): <span className="font-medium">{learn.module}</span>
      <span className="text-base-content/50"> · {courseTitle(learn.courseId)}</span>
    </span>
  </button>
);

// ─── Evidence files ─────────────────────────────────────────────────────────

const EvidenceFiles: React.FC<{ files: Record<string, string>; first: string }> = ({ files, first }) => {
  const paths = Object.keys(files).sort();
  const [sel, setSel] = useState(first);
  const content = files[sel];
  const lines = content === BINARY ? [] : content.split('\n');

  const download = (path: string) => {
    const blob = new Blob([files[path]], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = path.split('/').pop() || 'evidence.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="rounded-xl border border-base-300 bg-base-200 grid md:grid-cols-3 overflow-hidden">
      <ul className="menu menu-xs bg-base-300/50 md:border-r border-base-300 p-2">
        {paths.map(p => (
          <li key={p}>
            <button className={`font-mono justify-between ${p === sel ? 'active' : ''}`} onClick={() => setSel(p)}>
              <span className="truncate">{p}</span>
              <span className="text-base-content/40">{files[p] === BINARY ? 'bin' : files[p].split('\n').length - 1}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="md:col-span-2 min-w-0">
        <div className="flex items-center justify-between px-3 py-2 border-b border-base-300 text-xs">
          <span className="font-mono truncate">{sel}</span>
          {content !== BINARY && (
            <button className="btn btn-ghost btn-xs gap-1" onClick={() => download(sel)}>
              <Download size={12} /> Download
            </button>
          )}
        </div>
        {content === BINARY ? (
          <p className="p-4 text-sm text-base-content/70">
            This is a program, not a text file. In the terminal, try <span className="font-mono">file {sel}</span>. Analysts don’t run
            unknown programs on their own machine; they hand them to a malware analyst or a sandbox.
          </p>
        ) : (
          <pre className="text-xs font-mono p-3 max-h-[26rem] overflow-auto whitespace-pre">
            {lines.slice(0, 600).join('\n')}
            {lines.length > 600 && `\n\n… ${lines.length - 600} more lines. Use the terminal or SIEM to search them, or download the file.`}
          </pre>
        )}
      </div>
    </div>
  );
};

// ─── Debrief ────────────────────────────────────────────────────────────────

const Debrief: React.FC<{
  c: InvestigationCase;
  p: CaseProgress;
  score: number;
  update: (fn: (p: CaseProgress) => CaseProgress) => void;
}> = ({ c, p, score, update }) => {
  const [showModel, setShowModel] = useState(false);
  const text = p.report.toLowerCase();
  const checklist = c.reportChecklist.map(x => ({ label: x.label, ok: x.test(text) }));
  const ticks = checklist.filter(x => x.ok).length;

  return (
    <div className="mt-8 space-y-6">
      <div className="card bg-gradient-to-r from-success/20 to-base-200 border border-success/30">
        <div className="card-body p-5 flex-row items-center gap-4">
          <Trophy size={36} className="text-success shrink-0" />
          <div>
            <h2 className="text-xl font-bold">Case closed · {score}/100</h2>
            <p className="text-sm text-base-content/70">
              {score >= 90 ? 'Excellent work. That is how a strong analyst works a case.' : score >= 60 ? 'Solid investigation. Read the timeline to see what you missed.' : 'Good start. Read the timeline and try the case again from the beginning.'}
            </p>
          </div>
        </div>
      </div>

      <section>
        <h2 className="text-lg font-semibold mb-2">What happened</h2>
        <ul className="timeline timeline-vertical timeline-compact">
          {c.timeline.map((t, i) => (
            <li key={i}>
              {i > 0 && <hr className="bg-base-300" />}
              <div className="timeline-middle">
                <div className="w-2.5 h-2.5 rounded-full bg-success" />
              </div>
              <div className="timeline-end mb-3">
                <div className="font-mono text-xs text-success">{t.time}</div>
                <div className="text-sm">{t.what}</div>
                <div className="text-xs text-base-content/50">Evidence: {t.evidence}</div>
              </div>
              {i < c.timeline.length - 1 && <hr className="bg-base-300" />}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-1">Write your incident report</h2>
        <p className="text-sm text-base-content/60 mb-2">
          Writing it up is part of the job. Whoever raised the ticket, and their manager, need a short summary they can act on. Write yours, then compare it with
          the model report.
        </p>
        <div className="grid lg:grid-cols-3 gap-4">
          <textarea
            className="textarea textarea-bordered lg:col-span-2 h-48 text-sm"
            placeholder={c.reportPlaceholder}
            value={p.report}
            onChange={e => {
              const v = e.target.value;
              update(x => ({ ...x, report: v }));
            }}
            aria-label="Your incident report"
          />
          <div className="text-sm">
            <div className="font-semibold mb-1">A good report covers ({ticks}/{checklist.length})</div>
            <ul className="space-y-1">
              {checklist.map(x => (
                <li key={x.label} className="flex gap-1.5 items-start">
                  {x.ok ? <CheckCircle size={14} className="text-success shrink-0 mt-0.5" /> : <span className="w-3.5 h-3.5 rounded-full border border-base-content/30 shrink-0 mt-0.5" />}
                  <span className={x.ok ? '' : 'text-base-content/60'}>{x.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <button className="btn btn-sm btn-outline mt-3" onClick={() => setShowModel(s => !s)}>
          {showModel ? 'Hide' : 'Show'} the model report
        </button>
        {showModel && (
          <div className="mt-3 rounded-lg border border-base-300 bg-base-200 p-4 space-y-3">
            {c.report.map(r => (
              <div key={r.heading}>
                <h3 className="font-semibold text-sm">{r.heading}</h3>
                <p className="text-sm text-base-content/80 whitespace-pre-line">{r.body}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-2">What to remember from this case</h2>
        <ul className="space-y-1.5">
          {c.lessons.map(l => (
            <li key={l} className="flex gap-2 text-sm">
              <Lightbulb size={14} className="text-warning shrink-0 mt-0.5" /> {l}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-2">Keep practising on real machines</h2>
        <div className="grid md:grid-cols-3 gap-3">
          {c.practiceNext.map(x => (
            <a key={x.name} href={x.url} target="_blank" rel="noopener noreferrer" className="card bg-base-200 hover:bg-base-300 transition-colors">
              <div className="card-body p-4">
                <div className="font-semibold text-sm flex items-center gap-1">
                  {x.name} <ExternalLink size={12} />
                </div>
                <p className="text-xs text-base-content/60">{x.why}</p>
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
};
