import { ArrowRightLeft, Radio, Trash2, X } from 'lucide-react';
import type { ChannelVisibility, EdgeChannelKind, LabEdgeData } from '@shared/types';
import { useLabStore, type LabEdge } from '@/store/useLabStore';
import { FieldLabel, InfoTip } from '@/components/ui/InfoTip';

export function EdgeInspector({ edge }: { edge: LabEdge }) {
  const nodes = useLabStore((s) => s.nodes);
  const packets = useLabStore((s) => s.packets);
  const selectEdge = useLabStore((s) => s.selectEdge);
  const updateEdgeData = useLabStore((s) => s.updateEdgeData);
  const deleteEdge = useLabStore((s) => s.deleteEdge);

  const data = (edge.data ?? {
    channelKind: 'delegation',
    visibility: 'full_transcript',
    maxTurns: 3,
    bidirectional: true,
    label: 'Channel',
  }) as LabEdgeData;

  const srcName = nodes.find((n) => n.id === edge.source)?.data.label ?? edge.source;
  const tgtName = nodes.find((n) => n.id === edge.target)?.data.label ?? edge.target;
  const edgePackets = packets.filter((p) => p.edgeId === edge.id);

  return (
    <aside className="flex h-full w-[356px] shrink-0 flex-col border-l border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-white">
            <Radio className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">
              Channel &amp; Packet Sniffer
            </div>
            <div className="truncate font-mono text-[10px] text-slate-500">
              {srcName} {data.bidirectional ? '⇄' : '→'} {tgtName}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => deleteEdge(edge.id)}
            title="Delete channel link"
            className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectEdge(null)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800">
            <span>Link Configuration</span>
            <InfoTip
              title="Communication Channel"
              content="Links define what messages can flow between agents, whether clarifying questions can travel backward, and how much information is preserved across the wire."
            />
          </div>

          <div>
            <FieldLabel
              label="Channel Label"
              tip="Display tag rendered directly on the canvas wire."
            />
            <input
              type="text"
              value={data.label}
              onChange={(e) => updateEdgeData(edge.id, { label: e.target.value })}
              className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <FieldLabel
                label="Protocol Type"
                tip="Controls how this edge behaves: Delegation carries requests & replies, Clarification Q&A is for broker probing, Forward relays encoded briefs, and Task Binding connects an executor to an evaluation environment."
              />
              <select
                value={data.channelKind}
                onChange={(e) =>
                  updateEdgeData(edge.id, { channelKind: e.target.value as EdgeChannelKind })
                }
                className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="delegation">Delegation</option>
                <option value="clarification_only">Clarification Q&amp;A</option>
                <option value="forward">Encoded Forward</option>
                <option value="task_binding">Task / Action Binding</option>
              </select>
            </div>
            <div>
              <FieldLabel
                label="Information Visibility"
                tip="Models reporting interfaces: Full Transcript passes raw messages; Summary Only passes a broker-compressed brief (dashed wire); Answer Only passes verifiable answer signals."
              />
              <select
                value={data.visibility}
                onChange={(e) =>
                  updateEdgeData(edge.id, { visibility: e.target.value as ChannelVisibility })
                }
                className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value="full_transcript">Full Transcript</option>
                <option value="summary_only">Summary Only (Encoded)</option>
                <option value="answer_only">Answer Only (Verifiable)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={data.bidirectional}
                onChange={(e) => updateEdgeData(edge.id, { bidirectional: e.target.checked })}
                className="h-3.5 w-3.5 accent-blue-600"
              />
              <ArrowRightLeft className="h-3 w-3 text-slate-400" />
              <span>Bidirectional (Allows Clarifications)</span>
              <InfoTip
                title="Bidirectional Channel"
                content="When enabled, downstream Brokers or Operators can send clarification questions (Q?) back upstream to the Principal before committing a decision."
              />
            </label>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">
              Wire Packets Captured ({edgePackets.length})
            </span>
          </div>

          {edgePackets.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-400">
              No packets have traversed this link yet. Click{' '}
              <span className="font-semibold text-slate-600">Record</span> in the top bar.
            </div>
          ) : (
            <div className="space-y-2.5">
              {edgePackets.map((pkt) => (
                <div
                  key={pkt.id}
                  className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                        t{pkt.tick}
                      </span>
                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-indigo-700">
                        {pkt.kind}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">
                      {pkt.delivered ? 'delivered' : 'in-flight'}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-slate-500">
                    {pkt.fromName} → {pkt.toName}
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
                    {pkt.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
