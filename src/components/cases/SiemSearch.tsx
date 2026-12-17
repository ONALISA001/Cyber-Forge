import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { LogEvent, search, SearchResult, fmtTime } from '../../cases/spl';

// Examples teach the syntax without solving the case.
const EXAMPLES = [
  'index=linux sourcetype=linux_secure',
  'index=linux action=failure | stats count by src_ip | sort -count',
  'index=linux user=alice | table _time action src_ip',
  'index=linux sourcetype=syslog | top process',
];

const FIELDS = ['action', 'user', 'src_ip', 'auth_method', 'process', 'command', 'sourcetype'];

export const SiemSearch: React.FC<{ events: LogEvent[] }> = ({ events }) => {
  const [query, setQuery] = useState(EXAMPLES[0]);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [ran, setRan] = useState('');

  const runSearch = (q = query) => {
    setQuery(q);
    setRan(q);
    setResult(search(q, events));
  };

  const fieldValues = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const f of FIELDS) {
      const s = new Set<string>();
      for (const e of events) if (e[f] !== undefined) s.add(String(e[f]));
      out[f] = [...s].slice(0, 8);
    }
    return out;
  }, [events]);

  return (
    <div className="rounded-xl border border-base-300 bg-base-200 overflow-hidden">
      <div className="px-4 py-2 bg-base-300 text-xs text-base-content/60 flex justify-between">
        <span>Practice SIEM · Splunk-style search · {events.length.toLocaleString()} events from web-prod-01</span>
        <span>Time range: Nov 13 00:00 – Nov 14 09:45</span>
      </div>
      <div className="p-3 space-y-3">
        <form
          className="flex gap-2"
          onSubmit={e => {
            e.preventDefault();
            runSearch();
          }}
        >
          <input
            className="input input-bordered input-sm flex-1 font-mono text-xs"
            value={query}
            onChange={e => setQuery(e.target.value)}
            aria-label="Search query"
            spellCheck={false}
          />
          <button className="btn btn-success btn-sm gap-1" type="submit">
            <Search size={14} /> Search
          </button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map(q => (
            <button key={q} className="badge badge-ghost badge-sm font-mono cursor-pointer hover:badge-outline h-auto py-1" onClick={() => runSearch(q)}>
              {q.length > 60 ? q.slice(0, 58) + '…' : q}
            </button>
          ))}
        </div>
        <details className="text-xs text-base-content/70">
          <summary className="cursor-pointer">Fields and commands you can use</summary>
          <div className="mt-2 grid sm:grid-cols-2 gap-3">
            <div>
              <div className="font-semibold mb-1">Fields (search with field=value, * works as a wildcard)</div>
              {FIELDS.map(f => (
                <div key={f} className="font-mono">
                  <span className="text-success">{f}</span> <span className="text-base-content/50">e.g. {fieldValues[f].slice(0, 4).join(', ')}</span>
                </div>
              ))}
            </div>
            <div>
              <div className="font-semibold mb-1">After a |</div>
              <div className="font-mono space-y-0.5">
                <div>stats count by field1, field2</div>
                <div>stats dc(user) by src_ip</div>
                <div>top limit=5 field</div>
                <div>sort -count</div>
                <div>table _time user src_ip</div>
                <div>dedup field · head 20 · reverse</div>
              </div>
              <div className="mt-2">Plain words match anywhere in the event. Use quotes for phrases: "Accepted password". NOT excludes.</div>
            </div>
          </div>
        </details>

        {result && (
          <div>
            {result.error ? (
              <div className="alert alert-warning py-2 text-sm">{result.error}</div>
            ) : (
              <div className="text-xs text-base-content/60 mb-2">
                <span className="font-semibold text-base-content">{result.total.toLocaleString()}</span> {result.kind === 'table' ? 'results' : 'events'} for <span className="font-mono">{ran}</span>
              </div>
            )}
            {result.kind === 'table' && result.rows && (
              <div className="overflow-x-auto max-h-96">
                <table className="table table-xs table-pin-rows">
                  <thead>
                    <tr>
                      {result.columns!.map(c => (
                        <th key={c}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.slice(0, 500).map((r, i) => (
                      <tr key={i} className="font-mono">
                        {result.columns!.map(c => (
                          <td key={c} className="whitespace-nowrap">
                            {String(r[c] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {result.kind === 'events' && result.events && result.events.length > 0 && (
              <div className="max-h-96 overflow-y-auto divide-y divide-base-300 border border-base-300 rounded-lg">
                {result.events.slice(0, 200).map((e, i) => (
                  <div key={i} className="px-2 py-1 font-mono text-xs flex gap-3">
                    <span className="text-base-content/50 whitespace-nowrap">{fmtTime(e._time)}</span>
                    <span className="break-all">{e._raw}</span>
                  </div>
                ))}
                {result.events.length > 200 && (
                  <div className="px-2 py-2 text-xs text-base-content/60">Showing the newest 200. Add more search terms, or use | stats, to narrow it down.</div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
