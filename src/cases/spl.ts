// A small Splunk-style search over the case's log lines. It supports the parts
// of SPL an entry-level analyst uses every day: keyword and field searches,
// then `| stats count by`, `| top`, `| sort`, `| table`, `| dedup`, `| head`.

export interface LogEvent {
  _time: number; // epoch ms
  _raw: string;
  [field: string]: string | number;
}

export interface SearchResult {
  kind: 'events' | 'table';
  events?: LogEvent[];
  columns?: string[];
  rows?: Record<string, string | number>[];
  total: number;
  error?: string;
}

// ─── Field extraction ───────────────────────────────────────────────────────

const HEADER = /^(\w{3}) +(\d+) (\d\d:\d\d:\d\d) (\S+) ([^:\[]+)(?:\[(\d+)\])?: (.*)$/;

export function toEvent(raw: string, sourcetype: string, epochMs: number): LogEvent {
  const e: LogEvent = { _time: epochMs, _raw: raw, index: 'linux', sourcetype, source: sourcetype === 'linux_secure' ? '/var/log/auth.log' : '/var/log/syslog' };
  const h = raw.match(HEADER);
  if (!h) return e;
  e.host = h[4];
  e.process = h[5].trim();
  if (h[6]) e.pid = h[6];
  const msg = h[7];
  let m: RegExpMatchArray | null;

  if (e.process === 'sshd') {
    if ((m = msg.match(/^Failed (\S+) for (?:invalid user )?(\S+) from (\S+) port (\d+)/))) {
      Object.assign(e, { action: 'failure', auth_method: m[1], user: m[2], src_ip: m[3], src_port: m[4] });
      if (msg.includes('invalid user')) e.user_type = 'invalid';
    } else if ((m = msg.match(/^Accepted (\S+) for (\S+) from (\S+) port (\d+)/))) {
      Object.assign(e, { action: 'success', auth_method: m[1], user: m[2], src_ip: m[3], src_port: m[4] });
    } else if ((m = msg.match(/^Invalid user (\S+) from (\S+) port (\d+)/))) {
      Object.assign(e, { action: 'invalid_user', user: m[1], src_ip: m[2], src_port: m[3] });
    } else if ((m = msg.match(/authentication failure;.*rhost=(\S+)(?:\s+user=(\S+))?/))) {
      Object.assign(e, { action: 'auth_failure', src_ip: m[1] });
      if (m[2]) e.user = m[2];
    } else if ((m = msg.match(/(?:Received disconnect from|Disconnected from user \S+|Connection closed by(?: invalid| authenticating)? user \S+|Disconnecting authenticating user \S+) (\S+?)(?: port (\d+))?[: ]/))) {
      e.action = 'disconnect';
      e.src_ip = m[1];
      if (m[2]) e.src_port = m[2];
      const u = msg.match(/user (\S+) /);
      if (u) e.user = u[1];
    } else if ((m = msg.match(/session (opened|closed) for user (\w+)/))) {
      e.action = `session_${m[1]}`;
      e.user = m[2];
    }
  } else if (e.process === 'sudo') {
    if ((m = msg.match(/^\s*(\S+) : TTY=(\S+) ; PWD=(\S+) ; USER=(\S+) ; COMMAND=(.*)$/))) {
      Object.assign(e, { action: 'sudo', user: m[1], tty: m[2], pwd: m[3], run_as: m[4], command: m[5] });
    } else if ((m = msg.match(/session (opened|closed) for user (\w+)/))) {
      e.action = `session_${m[1]}`;
      e.user = m[2];
    }
  } else if (e.process === 'CRON') {
    if ((m = msg.match(/^\((\S+)\) CMD \((.*)\)$/))) Object.assign(e, { action: 'cron_run', user: m[1], command: m[2].trim() });
    else if ((m = msg.match(/session (opened|closed) for user (\w+)/))) {
      e.action = `session_${m[1]}`;
      e.user = m[2];
    }
  } else if (e.process === 'crontab' || e.process === 'cron') {
    if ((m = msg.match(/^\((\S+)\) (\w+)/))) Object.assign(e, { user: m[1], action: `crontab_${m[2].toLowerCase()}` });
  } else if (e.process === 'useradd') {
    if ((m = msg.match(/new user: name=([^,]+)/))) Object.assign(e, { action: 'user_created', user: m[1] });
    else if ((m = msg.match(/new group: name=([^,]+)/))) Object.assign(e, { action: 'group_created', group: m[1] });
  } else if (e.process === 'usermod') {
    if ((m = msg.match(/add '([^']+)' to (?:shadow )?group '([^']+)'/))) Object.assign(e, { action: 'group_add', user: m[1], group: m[2] });
  } else if (e.process === 'passwd') {
    if ((m = msg.match(/password changed for (\S+)/))) Object.assign(e, { action: 'password_change', user: m[1] });
  } else if (e.process === 'systemd-logind') {
    if ((m = msg.match(/New session (\d+) of user (\S+)\./))) Object.assign(e, { action: 'session_new', session: m[1], user: m[2] });
  }
  return e;
}

// ─── Query parsing ──────────────────────────────────────────────────────────

function splitPipes(q: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote = false;
  for (const c of q) {
    if (c === '"') quote = !quote;
    if (c === '|' && !quote) {
      out.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

function tokens(s: string): string[] {
  return s.match(/(?:[^\s"=!]+(?:!=|=))?"(?:[^"])*"|[^\s"]+/g) ?? [];
}

const unquote = (v: string) => (v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v);
const wildcard = (v: string) => new RegExp('^' + v.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
const contains = (v: string) => new RegExp(v.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'), 'i');

type Pred = (e: LogEvent) => boolean;

function searchPredicate(text: string): Pred {
  const preds: Pred[] = [];
  let negate = false;
  for (const tok of tokens(text)) {
    if (tok === 'NOT') {
      negate = true;
      continue;
    }
    if (tok === 'AND') continue;
    if (tok === 'OR') throw new Error('OR is not supported in this practice SIEM yet. Run two searches instead.');
    let p: Pred;
    const fm = tok.match(/^([\w.{}]+)(!=|=)(.*)$/);
    if (fm) {
      const [, field, op, rawVal] = fm;
      const re = wildcard(unquote(rawVal));
      const test: Pred = e => e[field] !== undefined && re.test(String(e[field]));
      p = op === '!=' ? e => e[field] !== undefined && !test(e) : test;
    } else {
      const re = contains(unquote(tok));
      p = e => re.test(e._raw);
    }
    preds.push(negate ? e => !p(e) : p);
    negate = false;
  }
  return e => preds.every(p => p(e));
}

// ─── Running ────────────────────────────────────────────────────────────────

const fmtTime = (ms: number) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);

/**
 * Parses a `2026-11-17T09:12:44Z proc: key=value key="two words"` line, the
 * shape mail gateways, web proxies and identity providers commonly log in.
 */
export function kvEvent(raw: string, base: { index: string; sourcetype: string; source: string }): LogEvent {
  const m = raw.match(/^(\S+Z) ([\w-]+): (.*)$/);
  const e: LogEvent = { _time: m ? Date.parse(m[1]) : 0, _raw: raw, ...base };
  if (!m) return e;
  e.process = m[2];
  for (const kv of m[3].matchAll(/(\w+)=(?:"([^"]*)"|(\S+))/g)) e[kv[1]] = kv[2] ?? kv[3];
  return e;
}

/** Parses one JSON log line (like a CloudTrail record), flattening nested fields to dotted names. */
export function jsonEvent(raw: string, epochMs: number, base: { index: string; sourcetype: string; source: string }): LogEvent {
  const e: LogEvent = { _time: epochMs, _raw: raw, ...base };
  const walk = (v: unknown, path: string) => {
    if (v === null || v === undefined) return;
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}{${i}}`));
    else if (typeof v === 'object') for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, path ? `${path}.${k}` : k);
    else e[path] = typeof v === 'number' ? v : String(v);
  };
  try {
    walk(JSON.parse(raw), '');
  } catch {
    /* keep the raw line searchable */
  }
  return e;
}

export function search(query: string, all: LogEvent[], indexHint = 'linux'): SearchResult {
  try {
    const stages = splitPipes(query.trim());
    let first = stages.shift() ?? '';
    if (first.toLowerCase().startsWith('search ')) first = first.slice(7);

    // index= / sourcetype= in the first stage behave like any other field.
    let events = all.filter(searchPredicate(first));
    if (!/\bindex\s*=/.test(first)) {
      return { kind: 'events', events: [], total: 0, error: `Start your search with an index, for example: index=${indexHint}` };
    }
    // Splunk shows newest events first.
    events = [...events].sort((a, b) => b._time - a._time);

    let rows: Record<string, string | number>[] | null = null;
    let columns: string[] = [];

    const current = (): Record<string, string | number>[] => rows ?? events.map(e => ({ ...e, _time: fmtTime(e._time) }));

    for (const stage of stages) {
      const [cmd, ...rest] = stage.split(/\s+/);
      const args = rest.join(' ');
      switch (cmd.toLowerCase()) {
        case 'search':
        case 'where': {
          const pred = searchPredicate(args);
          if (rows) rows = rows.filter(r => pred({ _raw: Object.values(r).join(' '), _time: 0, ...r } as LogEvent));
          else events = events.filter(pred);
          break;
        }
        case 'stats': {
          const m = args.match(/^(count|dc\(([\w.{}]+)\))(?:\s+as\s+(\w+))?(?:\s+by\s+(.+))?$/i);
          if (!m) throw new Error('stats: try  | stats count by src_ip   or   | stats dc(user) by src_ip');
          const dcField = m[2];
          const name = m[3] ?? (dcField ? `dc(${dcField})` : 'count');
          const by = m[4] ? m[4].split(/[\s,]+/).filter(Boolean) : [];
          const src = current();
          const groups = new Map<string, { key: Record<string, string | number>; n: number; set: Set<string> }>();
          for (const r of src) {
            if (by.some(f => r[f] === undefined)) continue;
            const key = Object.fromEntries(by.map(f => [f, r[f]]));
            const k = JSON.stringify(key);
            const g = groups.get(k) ?? { key, n: 0, set: new Set<string>() };
            g.n++;
            if (dcField && r[dcField] !== undefined) g.set.add(String(r[dcField]));
            groups.set(k, g);
          }
          rows = [...groups.values()].map(g => ({ ...g.key, [name]: dcField ? g.set.size : g.n }));
          rows.sort((a, b) => by.map(f => String(a[f]).localeCompare(String(b[f]))).find(x => x !== 0) ?? 0);
          columns = [...by, name];
          break;
        }
        case 'top': {
          const m = args.match(/^(?:limit=(\d+)\s+)?([\w.{}]+)(?:\s+by\s+[\w.]+)?$/i);
          if (!m) throw new Error('top: try  | top src_ip   or   | top limit=5 user');
          const field = m[2];
          const limit = m[1] ? parseInt(m[1], 10) : 10;
          const src = current().filter(r => r[field] !== undefined);
          const counts = new Map<string, number>();
          for (const r of src) counts.set(String(r[field]), (counts.get(String(r[field])) ?? 0) + 1);
          rows = [...counts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, limit)
            .map(([v, n]) => ({ [field]: v, count: n, percent: ((n / src.length) * 100).toFixed(2) }));
          columns = [field, 'count', 'percent'];
          break;
        }
        case 'sort': {
          const specs = args.replace(/^\d+\s+/, '').split(/[\s,]+/).filter(Boolean).map(s => ({ desc: s.startsWith('-'), f: s.replace(/^[-+]/, '') }));
          const src = current();
          const cmp = (a: Record<string, string | number>, b: Record<string, string | number>) => {
            for (const { desc, f } of specs) {
              const x = a[f];
              const y = b[f];
              const nx = Number(x);
              const ny = Number(y);
              const d = !isNaN(nx) && !isNaN(ny) ? nx - ny : String(x ?? '').localeCompare(String(y ?? ''));
              if (d !== 0) return desc ? -d : d;
            }
            return 0;
          };
          if (rows) rows = [...src].sort(cmp);
          else {
            const order = src.map((r, i) => ({ r, e: events[i] })).sort((a, b) => cmp(a.r, b.r));
            events = order.map(o => o.e);
          }
          break;
        }
        case 'head':
        case 'tail': {
          const n = parseInt(args || '10', 10);
          if (rows) rows = cmd === 'head' ? rows.slice(0, n) : rows.slice(-n);
          else events = cmd === 'head' ? events.slice(0, n) : events.slice(-n);
          break;
        }
        case 'reverse':
          if (rows) rows = [...rows].reverse();
          else events = [...events].reverse();
          break;
        case 'dedup': {
          const fs = args.split(/[\s,]+/).filter(Boolean);
          const seen = new Set<string>();
          const keep = (r: Record<string, string | number>) => {
            const k = JSON.stringify(fs.map(f => r[f]));
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          };
          if (rows) rows = rows.filter(keep);
          else events = events.filter(e => keep(e));
          break;
        }
        case 'table':
        case 'fields': {
          const fs = args.split(/[\s,]+/).filter(Boolean);
          rows = current().map(r => Object.fromEntries(fs.map(f => [f, r[f] ?? ''])));
          columns = fs;
          break;
        }
        default:
          throw new Error(`Unknown command "${cmd}". This practice SIEM supports: search, stats, top, sort, head, tail, dedup, table, reverse.`);
      }
    }

    if (rows) return { kind: 'table', rows, columns, total: rows.length };
    return { kind: 'events', events, total: events.length };
  } catch (err) {
    return { kind: 'events', events: [], total: 0, error: (err as Error).message };
  }
}

export { fmtTime };
