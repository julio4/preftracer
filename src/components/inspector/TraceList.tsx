import { EyeOff } from 'lucide-react';
import type { TraceEntry } from '@shared/types';

export function TraceList({ entries, masked }: { entries: TraceEntry[]; masked: boolean }) {
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-400">
        No trace events recorded yet. Click{' '}
        <span className="font-semibold text-slate-600">Record</span> in the top bar to execute and
        capture a replayable run.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {entries.map((entry) => (
        <div
          key={entry.id}
          className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                t{entry.tick}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase ${
                  entry.direction === 'inbound'
                    ? 'bg-blue-50 text-blue-700'
                    : entry.direction === 'outbound'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-700'
                }`}
              >
                {entry.direction} · {entry.kind}
              </span>
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              {entry.engine}
              {entry.latencyMs ? ` · ${entry.latencyMs}ms` : ''}
            </span>
          </div>

          {entry.peerName && (
            <div className="mt-1 text-[10px] text-slate-500">
              {entry.direction === 'inbound' ? 'From' : 'To'}:{' '}
              <span className="font-medium text-slate-700">{entry.peerName}</span>
            </div>
          )}

          <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
            {entry.message}
          </p>

          {entry.reasoning && !masked && (
            <details className="mt-2 rounded-md border border-slate-200/80 bg-slate-50 px-2 py-1.5">
              <summary className="cursor-pointer font-mono text-[10px] font-medium text-slate-600">
                Recorded Rationale
              </summary>
              <p className="mt-1.5 whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-slate-600">
                {entry.reasoning}
              </p>
            </details>
          )}
          {entry.reasoning && masked && (
            <div className="mt-2 flex items-center gap-1.5 rounded-md border border-dashed border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-400">
              <EyeOff className="h-3 w-3 shrink-0" />
              Rationale hidden in Auditor View
            </div>
          )}

          {entry.usage && (
            <div className="mt-1.5 flex gap-2 font-mono text-[10px] text-slate-400">
              <span>in:{entry.usage.promptTokens}</span>
              <span>out:{entry.usage.completionTokens}</span>
              {entry.usage.reasoningTokens > 0 && (
                <span className="text-indigo-600">reasoning:{entry.usage.reasoningTokens}</span>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
