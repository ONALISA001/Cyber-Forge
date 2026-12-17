// A small, honest shell for investigation cases. Commands really run against
// the case's files, and pipes work, so `grep ... | sort | uniq -c` finds the
// same things it would on a real Linux server.

import { BINARY } from './types';

export interface ShellState {
  cwd: string;
  history: string[];
}

export interface ShellContext {
  files: Record<string, string>;
  user: string;
  host: string;
  /** Output of `ps aux`, if the case has one. */
  ps?: string;
  /** What `date` prints and the date `ls -l` shows. */
  date?: string;
  lsDate?: string;
  /** Example commands shown at the end of `help`. */
  tips?: string;
}

export interface ShellResult {
  out: string;
  error?: boolean;
  clear?: boolean;
}

class ShellError extends Error {}
const fail = (msg: string): never => {
  throw new ShellError(msg);
};

// ─── Paths ──────────────────────────────────────────────────────────────────

function normalize(path: string, cwd: string, home: string): string {
  if (path === '~' || path.startsWith('~/')) path = home + path.slice(1);
  const parts = (path.startsWith('/') ? path : `${cwd}/${path}`).split('/');
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return '/' + out.join('/');
}

function isDir(files: Record<string, string>, path: string) {
  if (path === '/') return true;
  const prefix = path.endsWith('/') ? path : path + '/';
  return Object.keys(files).some(f => f.startsWith(prefix));
}

function listDir(files: Record<string, string>, path: string) {
  const prefix = path === '/' ? '/' : path + '/';
  const names = new Map<string, boolean>(); // name -> isDir
  for (const f of Object.keys(files)) {
    if (!f.startsWith(prefix)) continue;
    const rest = f.slice(prefix.length);
    const [first, ...more] = rest.split('/');
    names.set(first, names.get(first) || more.length > 0);
  }
  return [...names.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

// ─── Parsing ────────────────────────────────────────────────────────────────

/** Splits a command line into pipeline stages of arguments, honouring quotes. */
export function parse(line: string): string[][] {
  const stages: string[][] = [[]];
  let cur = '';
  let inToken = false;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && i + 1 < line.length && '"\\$'.includes(line[i + 1])) cur += line[++i];
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      inToken = true;
    } else if (c === '\\' && i + 1 < line.length) {
      cur += line[++i];
      inToken = true;
    } else if (c === '|') {
      if (inToken) stages[stages.length - 1].push(cur);
      cur = '';
      inToken = false;
      stages.push([]);
    } else if (/\s/.test(c)) {
      if (inToken) stages[stages.length - 1].push(cur);
      cur = '';
      inToken = false;
    } else {
      cur += c;
      inToken = true;
    }
  }
  if (quote) fail('syntax error: unterminated quote');
  if (inToken) stages[stages.length - 1].push(cur);
  if (stages.some(s => s.length === 0)) fail("syntax error near unexpected token `|'");
  return stages;
}

/** Splits `-n5`, `-vi` style flags. Returns flags, values for flags that take one, and the rest. */
function flags(args: string[], withValue: string[] = []) {
  const set = new Set<string>();
  const values: Record<string, string> = {};
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') {
      rest.push(...args.slice(i + 1));
      break;
    }
    if (a.startsWith('-') && a.length > 1 && !/^-\d+$/.test(a)) {
      for (let j = 1; j < a.length; j++) {
        const f = a[j];
        if (withValue.includes(f)) {
          const v = a.slice(j + 1) || args[++i];
          if (v === undefined) fail(`option requires an argument -- '${f}'`);
          values[f] = v;
          break;
        }
        set.add(f);
      }
    } else rest.push(a);
  }
  return { set, values, rest };
}

const toLines = (text: string) => (text === '' ? [] : text.replace(/\n$/, '').split('\n'));
const fromLines = (lines: string[]) => (lines.length ? lines.join('\n') + '\n' : '');

/** Turns a basic (grep without -E) pattern into a JS regex source. */
function basicToRegex(p: string) {
  // In basic regex, + ? | ( ) { } are literal unless escaped.
  let out = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '\\' && i + 1 < p.length) {
      const n = p[++i];
      out += '+?|(){}'.includes(n) ? n : '\\' + n;
    } else if ('+?|(){}'.includes(c)) out += '\\' + c;
    else out += c;
  }
  return out;
}

// ─── Commands ───────────────────────────────────────────────────────────────

type Cmd = (args: string[], stdin: string | null, env: Env) => string;
interface Env {
  ctx: ShellContext;
  state: ShellState;
  home: string;
  read: (path: string, cmd: string) => string;
  inputs: (paths: string[], stdin: string | null, cmd: string) => string;
}

const HELP = `Commands you can use (pipes with | work, and so do && and ;):
  ls [-la] [dir]        cd <dir>        pwd        cat <file>...
  head [-n N] [file]    tail [-n N] [file]         wc [-l] [file]
  grep [-i -v -c -n -o -E -r] [-A N -B N -C N] <pattern> [file or folder]...
  sort [-n -r -u] [-k N] [-t C]     uniq [-c]      cut -d C -f N[,M]
  awk [-F C] '[/regex/] {print $N, ...}' [file]
  sed -n 'Np' / sed -n 'N,Mp' [file]    base64 -d [file]    file <file>
  Paths can use *, like /var/log/*/*.log, to read several files at once.
  ps aux    whoami    hostname    date    history    clear`;

const commands: Record<string, Cmd> = {
  help: (_a, _s, env) => HELP + (env.ctx.tips ? `\n\nTips:\n${env.ctx.tips}` : '') + '\n',
  pwd: (_a, _s, env) => env.state.cwd + '\n',
  whoami: (_a, _s, env) => env.ctx.user + '\n',
  hostname: (_a, _s, env) => env.ctx.host + '\n',
  date: (_a, _s, env) => (env.ctx.date ?? 'Sat Nov 14 09:52:10 UTC 2026') + '\n',
  history: (_a, _s, env) => fromLines(env.state.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`)),
  echo: args => args.join(' ') + '\n',

  cd: (args, _s, env) => {
    const target = normalize(args[0] ?? '~', env.state.cwd, env.home);
    if (env.ctx.files[target] !== undefined) fail(`cd: ${args[0]}: Not a directory`);
    if (!isDir(env.ctx.files, target)) fail(`cd: ${args[0]}: No such file or directory`);
    env.state.cwd = target;
    return '';
  },

  ls: (args, _s, env) => {
    const { set, rest } = flags(args);
    const long = set.has('l');
    const all = set.has('a');
    const targets = rest.length ? rest : ['.'];
    const out: string[] = [];
    for (const t of targets) {
      const path = normalize(t, env.state.cwd, env.home);
      if (env.ctx.files[path] !== undefined) {
        out.push(long ? longLine(path.split('/').pop()!, false, env.ctx.files[path], env.ctx.lsDate) : t);
        continue;
      }
      if (!isDir(env.ctx.files, path)) fail(`ls: cannot access '${t}': No such file or directory`);
      if (targets.length > 1) out.push(`${t}:`);
      const entries = listDir(env.ctx.files, path).filter(([n]) => all || !n.startsWith('.'));
      if (long) {
        out.push(`total ${entries.length * 4}`);
        if (all) out.push(longLine('.', true, '', env.ctx.lsDate), longLine('..', true, '', env.ctx.lsDate));
        for (const [n, d] of entries) out.push(longLine(n, d, d ? '' : env.ctx.files[`${path === '/' ? '' : path}/${n}`], env.ctx.lsDate));
      } else out.push(entries.map(([n, d]) => (d ? n + '/' : n)).join('  '));
    }
    return fromLines(out.filter(l => l !== ''));
  },

  cat: (args, stdin, env) => env.inputs(flags(args).rest, stdin, 'cat'),
  less: (args, stdin, env) => env.inputs(flags(args).rest, stdin, 'less'),
  more: (args, stdin, env) => env.inputs(flags(args).rest, stdin, 'more'),

  head: (args, stdin, env) => {
    const { values, rest } = flags(args.map(a => (/^-\d+$/.test(a) ? `-n${a.slice(1)}` : a)), ['n']);
    const n = parseInt(values.n ?? '10', 10);
    if (isNaN(n)) fail(`head: invalid number of lines: '${values.n}'`);
    return fromLines(toLines(env.inputs(rest, stdin, 'head')).slice(0, n));
  },

  tail: (args, stdin, env) => {
    const { values, rest } = flags(args.map(a => (/^-\d+$/.test(a) ? `-n${a.slice(1)}` : a)), ['n']);
    const raw = values.n ?? '10';
    const lines = toLines(env.inputs(rest, stdin, 'tail'));
    if (raw.startsWith('+')) return fromLines(lines.slice(Math.max(0, parseInt(raw.slice(1), 10) - 1)));
    const n = parseInt(raw, 10);
    if (isNaN(n)) fail(`tail: invalid number of lines: '${raw}'`);
    return fromLines(n === 0 ? [] : lines.slice(-n));
  },

  wc: (args, stdin, env) => {
    const { set, rest } = flags(args);
    const text = env.inputs(rest, stdin, 'wc');
    const lines = (text.match(/\n/g) || []).length;
    if (set.has('l')) return `${lines}\n`;
    const words = text.split(/\s+/).filter(Boolean).length;
    if (set.has('w')) return `${words}\n`;
    if (set.has('c')) return `${text.length}\n`;
    return `${String(lines).padStart(7)} ${String(words).padStart(7)} ${String(text.length).padStart(7)}\n`;
  },

  grep: (args, stdin, env) => {
    const { set, values, rest } = flags(args, ['e', 'A', 'B', 'C']);
    const pattern = values.e ?? rest.shift();
    const after = parseInt(values.A ?? values.C ?? '0', 10) || 0;
    const before = parseInt(values.B ?? values.C ?? '0', 10) || 0;
    if (pattern === undefined) fail('Usage: grep [OPTION]... PATTERNS [FILE]...');
    const extended = set.has('E');
    let re: RegExp;
    try {
      const src = set.has('F') ? pattern!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : extended ? pattern! : basicToRegex(pattern!);
      re = new RegExp(src, set.has('i') ? 'gi' : 'g');
    } catch {
      return fail(`grep: invalid regular expression: ${pattern}`);
    }
    const many = rest.length > 1 || set.has('r') || set.has('R');
    const out: string[] = [];
    let count = 0;
    const scan = (text: string, label: string) => {
      let c = 0;
      const lines = toLines(text);
      let lastShown = -1;
      const show = (i: number, sep: string) => {
        if (i <= lastShown) return;
        if ((after || before) && lastShown >= 0 && i > lastShown + 1) out.push('--');
        out.push((many ? label + sep : '') + (set.has('n') ? `${i + 1}${sep}` : '') + lines[i]);
        lastShown = i;
      };
      lines.forEach((line, i) => {
        re.lastIndex = 0;
        const hit = re.test(line);
        if (hit === set.has('v')) return;
        c++;
        if (set.has('c')) return;
        const prefix = (many ? label + ':' : '') + (set.has('n') ? `${i + 1}:` : '');
        if (set.has('o') && !set.has('v')) {
          re.lastIndex = 0;
          for (const m of line.matchAll(re)) if (m[0]) out.push(prefix + m[0]);
        } else if (after || before) {
          for (let j = Math.max(0, i - before); j < i; j++) show(j, '-');
          show(i, ':');
          for (let j = i + 1; j <= Math.min(lines.length - 1, i + after); j++) show(j, '-');
        } else out.push(prefix + line);
      });
      if (set.has('c')) out.push((many ? label + ':' : '') + c);
      count += c;
    };
    if (rest.length === 0) {
      if (stdin === null) fail('grep: no file given (try: grep "pattern" /var/log/auth.log)');
      scan(stdin!, '(standard input)');
    } else for (const f of rest) {
      const path = normalize(f, env.state.cwd, env.home);
      if ((set.has('r') || set.has('R')) && env.ctx.files[path] === undefined && isDir(env.ctx.files, path)) {
        const inside = Object.keys(env.ctx.files).filter(k => k.startsWith(path === '/' ? '/' : path + '/') && env.ctx.files[k] !== BINARY).sort();
        for (const k of inside) scan(env.ctx.files[k], k);
      } else scan(env.read(f, 'grep'), f);
    }
    return fromLines(out);
  },

  sort: (args, stdin, env) => {
    const { set, values, rest } = flags(args, ['k', 't']);
    const lines = toLines(env.inputs(rest, stdin, 'sort'));
    const key = values.k ? parseInt(values.k, 10) : 0;
    const sep = values.t;
    const keyOf = (l: string) => {
      if (!key) return l;
      const fields = sep ? l.split(sep) : l.trim().split(/\s+/);
      return fields.slice(key - 1).join(sep ?? ' ');
    };
    const numeric = set.has('n') || set.has('h');
    lines.sort((a, b) => {
      const ka = keyOf(a);
      const kb = keyOf(b);
      if (numeric) {
        const d = (parseFloat(ka) || 0) - (parseFloat(kb) || 0);
        if (d !== 0) return d;
      }
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    if (set.has('r')) lines.reverse();
    return fromLines(set.has('u') ? lines.filter((l, i) => i === 0 || keyOf(l) !== keyOf(lines[i - 1])) : lines);
  },

  uniq: (args, stdin, env) => {
    const { set, rest } = flags(args);
    const lines = toLines(env.inputs(rest, stdin, 'uniq'));
    const groups: [string, number][] = [];
    for (const l of lines) {
      const last = groups[groups.length - 1];
      if (last && last[0] === l) last[1]++;
      else groups.push([l, 1]);
    }
    const kept = groups.filter(([, n]) => (set.has('d') ? n > 1 : set.has('u') ? n === 1 : true));
    return fromLines(kept.map(([l, n]) => (set.has('c') ? `${String(n).padStart(7)} ${l}` : l)));
  },

  cut: (args, stdin, env) => {
    const { values, rest } = flags(args, ['d', 'f', 'c']);
    const lines = toLines(env.inputs(rest, stdin, 'cut'));
    const ranges = (spec: string) =>
      spec.split(',').flatMap(r => {
        const [a, b] = r.split('-');
        const from = a ? parseInt(a, 10) : 1;
        const to = r.includes('-') ? (b ? parseInt(b, 10) : 9999) : from;
        return Array.from({ length: Math.max(0, Math.min(to, 9999) - from + 1) }, (_, i) => from + i);
      });
    if (values.c) {
      const cols = ranges(values.c);
      return fromLines(lines.map(l => cols.map(c => l[c - 1] ?? '').join('')));
    }
    if (!values.f) fail('cut: you must specify a list of fields (for example: cut -d " " -f 1)');
    const d = values.d ?? '\t';
    if (d.length !== 1) fail('cut: the delimiter must be a single character');
    const fields = ranges(values.f!);
    return fromLines(lines.map(l => (l.includes(d) ? fields.map(f => l.split(d)[f - 1]).filter(x => x !== undefined).join(d) : l)));
  },

  awk: (args, stdin, env) => {
    const { values, rest } = flags(args, ['F']);
    const prog = rest.shift();
    if (!prog) fail("Usage: awk '{print $1}' [file]");
    const m = prog!.trim().match(/^(?:\/((?:\\.|[^/])*)\/)?\s*(?:\{\s*print\s*([^}]*)\}|)\s*$/);
    if (!m) fail("awk: this practice shell supports programs like '{print $1, $5}' or '/Failed/ {print $NF}'");
    const filter = m![1] !== undefined ? new RegExp(m![1]) : null;
    const printSpec = m![2] === undefined ? '$0' : m![2].trim() || '$0';
    const parts = printSpec.match(/"(?:\\.|[^"])*"|\$\((?:NF)(?:\s*-\s*\d+)?\)|\$(?:NF|\d+)|NR|NF|,|[^\s,"]+/g) ?? [];
    const sep = values.F === undefined ? null : values.F === '\\t' ? '\t' : values.F;
    const lines = toLines(env.inputs(rest, stdin, 'awk'));
    const out: string[] = [];
    lines.forEach((line, i) => {
      if (filter && !filter.test(line)) return;
      const f = sep === null ? line.trim().split(/\s+/) : line.split(sep);
      const val = (tok: string): string => {
        if (tok.startsWith('"')) return tok.slice(1, -1).replace(/\\t/g, '\t').replace(/\\n/g, '\n');
        if (tok === 'NR') return String(i + 1);
        if (tok === 'NF') return String(f.length);
        const nf = tok.match(/^\$\(NF(?:\s*-\s*(\d+))?\)$/);
        if (nf) return f[f.length - 1 - (nf[1] ? parseInt(nf[1], 10) : 0)] ?? '';
        if (tok === '$NF') return f[f.length - 1] ?? '';
        const n = tok.match(/^\$(\d+)$/);
        if (n) return n[1] === '0' ? line : f[parseInt(n[1], 10) - 1] ?? '';
        return fail(`awk: this practice shell does not support '${tok}' in print`);
      };
      let s = '';
      let pendingSpace = false;
      for (const p of parts) {
        if (p === ',') {
          pendingSpace = true;
          continue;
        }
        s += (pendingSpace ? ' ' : '') + val(p);
        pendingSpace = false;
      }
      out.push(s);
    });
    return fromLines(out);
  },

  ps: (_a, _s, env) => env.ctx.ps ?? fail('ps: no process list available'),
  top: (_a, _s, env) => env.ctx.ps ?? fail('top: no process list available'),

  file: (args, _s, env) =>
    fromLines(
      args.map(a => {
        const c = env.read(a, 'file');
        if (c === BINARY) return /\.(locked|enc)$/i.test(a) ? `${a}: data` : `${a}: ELF 64-bit LSB executable, x86-64, statically linked, stripped`;
        if (/\.eml$/i.test(a) || /^(Return-Path|Received):/m.test(c.slice(0, 300))) return `${a}: SMTP mail, ASCII text`;
        if (/\.html?$/i.test(a)) return `${a}: HTML document, ASCII text`;
        return `${a}: ASCII text`;
      }),
    ),

  sed: (args, stdin, env) => {
    const { set, rest } = flags(args);
    const script = rest.shift();
    const m = script?.match(/^(\d+)(?:,(\d+|\$))?p$/);
    if (!set.has('n') || !m) fail("sed: this practice shell supports printing lines: sed -n '5p' file  or  sed -n '10,20p' file");
    const lines = toLines(env.inputs(rest, stdin, 'sed'));
    const from = parseInt(m![1], 10);
    const to = m![2] === undefined ? from : m![2] === '$' ? lines.length : parseInt(m![2], 10);
    return fromLines(lines.slice(from - 1, to));
  },

  base64: (args, stdin, env) => {
    const { set, rest } = flags(args);
    const text = env.inputs(rest, stdin, 'base64');
    if (set.has('d')) {
      const clean = text.replace(/\s+/g, '');
      if (/[^A-Za-z0-9+/=_-]/.test(clean)) fail('base64: invalid input (only feed it the encoded block, not the headers around it)');
      try {
        const bin = atob(clean.replace(/-/g, '+').replace(/_/g, '/'));
        const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
        const out = new TextDecoder().decode(bytes);
        return out.endsWith('\n') ? out : out + '\n';
      } catch {
        return fail('base64: invalid input');
      }
    }
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    bytes.forEach(b => (bin += String.fromCharCode(b)));
    return (btoa(bin).match(/.{1,76}/g) ?? []).join('\n') + '\n';
  },

  sudo: () => fail('sudo: you are investigating, so this shell is read-only. Look, but do not change anything.'),
};
for (const c of ['rm', 'mv', 'cp', 'kill', 'pkill', 'chmod', 'chown', 'touch', 'mkdir', 'nano', 'vi', 'vim', 'crontab', 'systemctl', 'userdel', 'passwd'])
  commands[c] = () => fail(`${c}: this shell is read-only. In a real incident you preserve evidence before changing anything.`);
for (const c of ['wget', 'curl', 'ssh', 'scp', 'ping', 'nc'])
  commands[c] = () =>
    fail(`${c}: network access is disabled on this evidence copy. To look at a suspicious link safely, analysts use a sandbox such as urlscan.io, never their own browser.`);

function longLine(name: string, dir: boolean, content: string, date = 'Nov 14 09:45') {
  const size = dir ? 4096 : content === BINARY ? 2847216 : content.length;
  return `${dir ? 'drwxr-xr-x' : '-rw-r-----'} 1 root root ${String(size).padStart(8)} ${date} ${name}`;
}

// ─── Running ────────────────────────────────────────────────────────────────

/** Splits `a && b ; c` into steps, ignoring separators inside quotes. */
function splitSteps(line: string): { cmd: string; onlyIfOk: boolean }[] {
  const steps: { cmd: string; onlyIfOk: boolean }[] = [];
  let cur = '';
  let quote: string | null = null;
  let nextOnlyIfOk = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
      cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      cur += c;
    } else if (c === ';' || (c === '&' && line[i + 1] === '&')) {
      steps.push({ cmd: cur.trim(), onlyIfOk: nextOnlyIfOk });
      nextOnlyIfOk = c === '&';
      if (c === '&') i++;
      cur = '';
    } else cur += c;
  }
  steps.push({ cmd: cur.trim(), onlyIfOk: nextOnlyIfOk });
  return steps.filter(s => s.cmd);
}

/** Expands a path with * in it (such as /var/log/x/*.log) to the files it matches. Anything else is left alone. */
function expandGlob(arg: string, ctx: ShellContext, cwd: string, home: string): string[] {
  if (!arg.includes('*') || !/^[/~.]/.test(arg)) return [arg];
  const pattern = normalize(arg, cwd, home);
  const re = new RegExp('^' + pattern.split('*').map(p => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + '$');
  const hits = Object.keys(ctx.files).filter(k => re.test(k)).sort();
  return hits.length ? hits : [arg];
}

export function run(line: string, ctx: ShellContext, state: ShellState): ShellResult {
  const trimmed = line.trim();
  if (!trimmed) return { out: '' };
  state.history.push(trimmed);
  const steps = splitSteps(trimmed);
  if (steps.length > 1) {
    let out = '';
    let ok = true;
    for (const s of steps) {
      if (s.onlyIfOk && !ok) break;
      if (s.cmd === 'clear') return { out: '', clear: true };
      const r = runOne(s.cmd, ctx, state);
      out += r.out;
      ok = !r.error;
    }
    return { out, error: !ok };
  }
  return runOne(trimmed, ctx, state);
}

function runOne(trimmed: string, ctx: ShellContext, state: ShellState): ShellResult {
  if (trimmed === 'clear') return { out: '', clear: true };
  if (/(^|[^<>])>{1,2}/.test(trimmed.replace(/'[^']*'|"[^"]*"/g, ''))) {
    return { out: 'This shell is read-only, so > and >> redirection are turned off.\n', error: true };
  }

  const home = `/home/${ctx.user}`;
  const env: Env = {
    ctx,
    state,
    home,
    read: (p, cmd) => {
      const path = normalize(p, state.cwd, home);
      const c = ctx.files[path];
      if (c === undefined) {
        if (isDir(ctx.files, path)) fail(`${cmd}: ${p}: Is a directory`);
        fail(`${cmd}: ${p}: No such file or directory`);
      }
      if (c === BINARY && cmd !== 'file') fail(`${cmd}: ${p}: binary file (try: file ${p})`);
      return c!;
    },
    inputs: (paths, stdin, cmd) => {
      if (paths.length === 0) {
        if (stdin === null) fail(`${cmd}: give it a file, or pipe something into it`);
        return stdin!;
      }
      return paths.map(p => env.read(p, cmd)).join('');
    },
  };

  try {
    let data: string | null = null;
    for (const [name, ...raw] of parse(trimmed)) {
      const args = raw.flatMap(a => expandGlob(a, ctx, state.cwd, home));
      const cmd = commands[name];
      if (!cmd) fail(`${name}: command not found (type help to see what you can use)`);
      data = cmd(args, data, env);
    }
    const out = data ?? '';
    // Keep the screen usable if someone cats a 3,000-line log.
    const lines = toLines(out);
    if (lines.length > 400) {
      return {
        out: fromLines(lines.slice(0, 400)) + `\n… ${lines.length - 400} more lines not shown. Narrow it down with grep, head or tail.\n`,
      };
    }
    return { out };
  } catch (e) {
    if (e instanceof ShellError) return { out: e.message + '\n', error: true };
    throw e;
  }
}
