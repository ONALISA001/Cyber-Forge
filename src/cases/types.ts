// Shared shapes for investigation cases.

import type { LogEvent } from './spl';

/** A file that exists but can't be printed (like a real binary). */
export const BINARY = '\u0000BINARY';

/** A pointer to one module of a course on the Learning Paths page. */
export interface LessonRef {
  courseId: string;
  module: string;
}

export interface CaseQuestion {
  id: string;
  prompt: string;
  kind: 'text' | 'choice';
  choices?: string[];
  placeholder?: string;
  points: number;
  hint: string;
  /** The lesson that teaches what this question needs. Shown as a free clue. */
  learn?: LessonRef;
  check: (answer: string) => boolean;
  /** Shown once answered or revealed. */
  answer: string;
  explanation: string;
}

/** Everything the learner's tools work on: files for the terminal, events for the SIEM. */
export interface Workspace {
  files: Record<string, string>;
  events: LogEvent[];
  user: string;
  host: string;
  startDir: string;
  banner: string[];
  /** Output of `ps aux`, if the case has one. */
  ps?: string;
  /** What `date` prints, and the date `ls -l` shows. */
  date: string;
  lsDate: string;
  /** Examples shown by `help`. */
  tips: string;
  firstFile: string;
  siem: {
    label: string;
    timeRange: string;
    indexHint: string;
    examples: string[];
    fields: string[];
  };
}

export interface InvestigationCase {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  role: string;
  minutes: number;
  skills: string[];
  summary: string;
  /** Courses to finish before the case unlocks. */
  prerequisites: string[];
  ticket: { id: string; priority: string; opened: string; reporter: string; body: string };
  startHere: string[];
  questions: CaseQuestion[];
  timeline: { time: string; what: string; evidence: string }[];
  reportPlaceholder: string;
  reportChecklist: { label: string; test: (text: string) => boolean }[];
  report: { heading: string; body: string }[];
  lessons: string[];
  practiceNext: { name: string; url: string; why: string }[];
  workspace: () => Workspace;
}

export const norm = (s: string) => s.trim().toLowerCase().replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ');
export const exact = (...ok: string[]) => (a: string) => ok.map(norm).includes(norm(a));
