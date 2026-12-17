import React, { useEffect, useRef, useState } from 'react';
import { run, ShellContext, ShellState } from '../../cases/shell';

interface Line {
  id: number;
  kind: 'input' | 'output' | 'error' | 'info';
  text: string;
}

let nextId = 1;

export const CaseTerminal: React.FC<{ ctx: ShellContext; startDir: string; banner: string[] }> = ({ ctx, startDir, banner }) => {
  const state = useRef<ShellState>({ cwd: startDir, history: [] });
  const [lines, setLines] = useState<Line[]>(() => banner.map(text => ({ id: nextId++, kind: 'info' as const, text })));
  const [input, setInput] = useState('');
  const [histIdx, setHistIdx] = useState(-1);
  const [cwd, setCwd] = useState(startDir);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, left: 0 });
  }, [lines]);

  const home = `/home/${ctx.user}`;
  const shortCwd = cwd === home ? '~' : cwd.startsWith(home + '/') ? '~' + cwd.slice(home.length) : cwd;
  const prompt = `${ctx.user}@${ctx.host}:${shortCwd}$`;

  const submit = () => {
    const cmd = input;
    setInput('');
    setHistIdx(-1);
    if (!cmd.trim()) {
      setLines(l => [...l, { id: nextId++, kind: 'input', text: prompt }]);
      return;
    }
    const res = run(cmd, ctx, state.current);
    setCwd(state.current.cwd);
    if (res.clear) {
      setLines([]);
      return;
    }
    setLines(l => [
      ...l,
      { id: nextId++, kind: 'input', text: `${prompt} ${cmd}` },
      ...(res.out ? [{ id: nextId++, kind: res.error ? ('error' as const) : ('output' as const), text: res.out.replace(/\n$/, '') }] : []),
    ]);
  };

  const complete = () => {
    // Complete the last word as a file or folder path.
    const m = input.match(/^(.*?)(\S*)$/);
    if (!m) return;
    const [, before, word] = m;
    const cwdNow = state.current.cwd;
    const base = word.startsWith('/') ? '' : word.startsWith('~/') ? home : cwdNow;
    const typed = word.startsWith('~/') ? word.slice(1) : word;
    const full = (word.startsWith('/') ? typed : `${base}/${typed}`).replace(/\/+/g, '/');
    const dirPart = full.slice(0, full.lastIndexOf('/') + 1);
    const namePart = full.slice(full.lastIndexOf('/') + 1);
    const names = new Set<string>();
    for (const f of Object.keys(ctx.files)) {
      if (!f.startsWith(dirPart)) continue;
      const rest = f.slice(dirPart.length);
      const [first, ...more] = rest.split('/');
      if (first.startsWith(namePart)) names.add(first + (more.length ? '/' : ''));
    }
    const opts = [...names];
    if (opts.length === 1) {
      setInput(before + word.slice(0, word.length - namePart.length) + opts[0]);
    } else if (opts.length > 1) {
      let common = opts[0];
      for (const o of opts) while (!o.startsWith(common)) common = common.slice(0, -1);
      if (common.length > namePart.length) setInput(before + word.slice(0, word.length - namePart.length) + common);
      else setLines(l => [...l, { id: nextId++, kind: 'input', text: `${prompt} ${input}` }, { id: nextId++, kind: 'output', text: opts.join('  ') }]);
    }
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const hist = state.current.history;
    if (e.key === 'Enter') submit();
    else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!hist.length) return;
      const i = histIdx === -1 ? hist.length - 1 : Math.max(0, histIdx - 1);
      setHistIdx(i);
      setInput(hist[i]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx === -1) return;
      const i = histIdx + 1;
      if (i >= hist.length) {
        setHistIdx(-1);
        setInput('');
      } else {
        setHistIdx(i);
        setInput(hist[i]);
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      complete();
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      setLines([]);
    }
  };

  const color = (k: Line['kind']) => (k === 'input' ? 'text-cyan-300' : k === 'error' ? 'text-red-400' : k === 'info' ? 'text-lime-400' : 'text-gray-200');

  return (
    <div className="flex flex-col rounded-xl overflow-hidden border border-gray-700 bg-gray-950" style={{ fontFamily: 'monospace' }}>
      <div className="flex items-center gap-2 px-4 py-2 bg-gray-900 border-b border-gray-700">
        <div className="flex gap-1.5">
          <div className="w-3 h-3 rounded-full bg-red-500" />
          <div className="w-3 h-3 rounded-full bg-yellow-500" />
          <div className="w-3 h-3 rounded-full bg-green-500" />
        </div>
        <span className="flex-1 text-center text-xs text-gray-400">
          {ctx.user}@{ctx.host} — read-only evidence copy
        </span>
        <span className="text-xs text-gray-600 hidden sm:inline">↑↓ history · Tab complete · Ctrl+L clear</span>
      </div>
      <div ref={scrollRef} className="h-[26rem] overflow-auto p-3 cursor-text" onClick={() => inputRef.current?.focus()}>
        {lines.map(l => (
          <pre key={l.id} className={`text-xs leading-relaxed whitespace-pre w-max min-w-full ${color(l.kind)}`}>
            {l.text || ' '}
          </pre>
        ))}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-cyan-300 shrink-0">{prompt}</span>
          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={onKey}
            className="flex-1 bg-transparent text-gray-100 outline-none"
            aria-label="Terminal command"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </div>
      </div>
    </div>
  );
};
