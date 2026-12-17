// Small helpers shared by the case evidence generators. Every case uses a
// fixed seed, so everyone sees the same evidence and the answers never change.

export function rng(seed: number) {
  const rnd = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const hex = (n: number) => Array.from({ length: n }, () => '0123456789abcdef'[int(0, 15)]).join('');
  return { rnd, int, pick, hex };
}

/** A clock that starts at midnight UTC of the given day; times are seconds from then. */
export function clock(y: number, month: number, d: number) {
  const base = Date.UTC(y, month - 1, d);
  const ms = (t: number) => base + t * 1000;
  return {
    ms,
    iso: (t: number) => new Date(ms(t)).toISOString().replace('.000', ''),
    at: (day: number, h: number, m: number, s = 0) => day * 86400 + h * 3600 + m * 60 + s,
  };
}

export interface GenLog<K extends string = string> {
  kind: K;
  t: number;
  raw: string;
}

/** Joins the lines of one kind, oldest first, as a log file. */
export function fileOf<K extends string>(logs: GenLog<K>[], kind: K | ((l: GenLog<K>) => boolean)) {
  const keep = typeof kind === 'function' ? kind : (l: GenLog<K>) => l.kind === kind;
  return logs.filter(keep).map(l => l.raw).join('\n') + '\n';
}
