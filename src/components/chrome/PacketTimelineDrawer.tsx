import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Maximize2,
  Minimize2,
  Radio,
  Sparkles,
  Terminal,
} from 'lucide-react';
import type { PacketKind, WirePacket } from '@shared/types';
import { useLabStore } from '@/store/useLabStore';

const KIND_BADGE: Record<PacketKind, { cls: string; short: string }> = {
  request: { cls: 'bg-blue-50 text-blue-700 ring-blue-200', short: 'REQ' },
  clarify_q: { cls: 'bg-amber-50 text-amber-800 ring-amber-200', short: 'Q?' },
  clarify_a: { cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', short: 'ANS' },
  forward: { cls: 'bg-violet-50 text-violet-700 ring-violet-200', short: 'FWD' },
  decision: { cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200', short: 'ACT' },
};

const FILTER_KINDS: Array<{ id: 'all' | PacketKind; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'request', label: 'REQ' },
  { id: 'clarify_q', label: 'Q?' },
  { id: 'clarify_a', label: 'ANS' },
  { id: 'forward', label: 'FWD' },
  { id: 'decision', label: 'ACT' },
];

export function PacketTimelineDrawer() {
  const [kindFilter, setKindFilter] = useState<'all' | PacketKind>('all');

  const recordingFrames = useLabStore((s) => s.recordingFrames);
  const replayIndex = useLabStore((s) => s.replayIndex);
  const currentTick = useLabStore((s) => s.tick);
  const packets = useLabStore((s) => s.packets);
  const inFlightPacketIds = useLabStore((s) => s.inFlightPacketIds);
  const selectedPacketId = useLabStore((s) => s.selectedPacketId);
  const selectPacket = useLabStore((s) => s.selectPacket);
  const seekToFrame = useLabStore((s) => s.seekToFrame);
  const selectNode = useLabStore((s) => s.selectNode);
  const selectEdge = useLabStore((s) => s.selectEdge);
  const viewMode = useLabStore((s) => s.viewMode);
  const timelineMode = useLabStore((s) => s.timelineMode);
  const setTimelineMode = useLabStore((s) => s.setTimelineMode);

  const masked = viewMode === 'auditor';

  // Show the full recorded packet history so users can click ANY past/future tick to jump!
  const fullTimelinePackets: WirePacket[] =
    recordingFrames.length > 0 ? recordingFrames[recordingFrames.length - 1].packets : packets;

  const filteredPackets =
    kindFilter === 'all'
      ? fullTimelinePackets
      : fullTimelinePackets.filter((p) => p.kind === kindFilter);

  const selectedPacket =
    fullTimelinePackets.find((p) => p.id === selectedPacketId) ??
    packets[packets.length - 1] ??
    fullTimelinePackets[fullTimelinePackets.length - 1] ??
    null;

  const heightCls =
    timelineMode === 'collapsed' ? 'h-9' : timelineMode === 'expanded' ? 'h-[300px]' : 'h-[196px]';

  return (
    <section
      className={`flex shrink-0 flex-col border-t border-slate-200 bg-white transition-all ${heightCls}`}
    >
      {/* Timeline controls */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/95 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setTimelineMode(timelineMode === 'collapsed' ? 'compact' : 'collapsed')}
            className="flex items-center gap-1.5 text-left"
          >
            <Terminal className="h-3.5 w-3.5 text-slate-600" />
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">
              Trace Timeline
            </span>
          </button>

          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700 whitespace-nowrap">
            {fullTimelinePackets.length} pkts
          </span>

          {/* Interactive Tick Milestone Scrubber */}
          {recordingFrames.length > 0 && (
            <div className="hidden items-center gap-1 overflow-x-auto pl-1 md:flex">
              <span className="font-mono text-[9px] uppercase text-slate-400 mr-0.5">Scrub:</span>
              {recordingFrames.map((frame, idx) => {
                const isActive = idx === replayIndex;
                const isPast = idx < replayIndex;
                return (
                  <button
                    key={frame.tick}
                    type="button"
                    onClick={() => seekToFrame(idx)}
                    title={`Jump to t${frame.tick}: ${frame.label} (zero inference)`}
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold transition ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : isPast
                          ? 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                          : 'bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-700'
                    }`}
                  >
                    t{frame.tick}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {timelineMode !== 'collapsed' && (
            <div className="hidden items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 lg:flex">
              {FILTER_KINDS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setKindFilter(f.id)}
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold transition ${
                    kindFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          {inFlightPacketIds.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
              <Radio className="h-2.5 w-2.5 animate-pulse" />
              {inFlightPacketIds.length} live
            </span>
          )}

          {timelineMode !== 'collapsed' && (
            <button
              type="button"
              onClick={() => setTimelineMode(timelineMode === 'expanded' ? 'compact' : 'expanded')}
              title={timelineMode === 'expanded' ? 'Compact drawer' : 'Expand timeline'}
              className="rounded p-1 text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
            >
              {timelineMode === 'expanded' ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setTimelineMode(timelineMode === 'collapsed' ? 'compact' : 'collapsed')}
            title={timelineMode === 'collapsed' ? 'Open timeline' : 'Collapse timeline'}
            className="rounded p-1 text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
          >
            {timelineMode === 'collapsed' ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Timeline and packet details */}
      {timelineMode !== 'collapsed' && (
        <div className="flex min-h-0 flex-1 divide-x divide-slate-200 overflow-hidden">
          {/* Select an event to inspect its recorded state. */}
          <div className="min-w-0 flex-[1.25] overflow-y-auto">
            {filteredPackets.length === 0 ? (
              <div className="flex h-full items-center justify-center px-4 text-center text-xs text-slate-400">
                No trace recorded yet — click{' '}
                <span className="mx-1 font-semibold text-slate-700">Record</span> in the top bar to
                capture an execution for replay.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-white font-mono text-[9.5px] uppercase tracking-wide text-slate-400 shadow-[0_1px_0_#e2e8f0]">
                  <tr>
                    <th className="w-12 px-2.5 py-1.5">Tick</th>
                    <th className="w-14 px-1.5 py-1.5">Kind</th>
                    <th className="w-44 px-1.5 py-1.5">Route</th>
                    <th className="px-1.5 py-1.5">Summary</th>
                    <th className="w-20 px-2.5 py-1.5 text-right">Cursor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPackets.map((pkt) => {
                    const isAtCurrentTick = pkt.tick === currentTick;
                    const isFuture = pkt.tick > currentTick;
                    const isSelected = selectedPacket?.id === pkt.id;
                    const badge = KIND_BADGE[pkt.kind];

                    return (
                      <tr
                        key={pkt.id}
                        onClick={() => selectPacket(pkt.id, true)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50/90'
                            : isAtCurrentTick
                              ? 'bg-indigo-50/45 hover:bg-indigo-50/75'
                              : isFuture
                                ? 'bg-slate-50/50 text-slate-400 hover:bg-slate-100/70'
                                : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-2.5 py-1.5 font-mono text-[11px] font-semibold">
                          t{pkt.tick}
                        </td>
                        <td className="px-1.5 py-1.5">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ring-1 ${badge.cls} ${
                              isFuture ? 'opacity-50' : ''
                            }`}
                          >
                            {badge.short}
                          </span>
                        </td>
                        <td className="max-w-[180px] truncate px-1.5 py-1.5 font-mono text-[10.5px]">
                          {pkt.fromName} → {pkt.toName}
                        </td>
                        <td className="max-w-[260px] truncate px-1.5 py-1.5 text-[11px]">
                          <span className="font-medium text-slate-800">{pkt.summary}</span>
                          <span className="text-slate-500"> · {pkt.content}</span>
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono text-[9.5px]">
                          {isAtCurrentTick ? (
                            <span className="rounded bg-blue-600 px-1.5 py-0.5 font-semibold text-white">
                              ACTIVE
                            </span>
                          ) : isFuture ? (
                            <span className="text-slate-400">FUTURE</span>
                          ) : (
                            <span className="text-slate-400">DONE</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Selected packet and sender rationale */}
          <div className="min-w-0 flex-1 overflow-y-auto bg-slate-50/55 p-3">
            {selectedPacket ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-white">
                      t{selectedPacket.tick}
                    </span>
                    <span className="truncate">{selectedPacket.fromName}</span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />
                    <span className="truncate">{selectedPacket.toName}</span>
                  </div>
                  <div className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
                    <span>{selectedPacket.engine}</span>
                    {selectedPacket.latencyMs ? <span>· {selectedPacket.latencyMs}ms</span> : null}
                    {selectedPacket.usage && (
                      <span>
                        · {selectedPacket.usage.promptTokens}/
                        {selectedPacket.usage.completionTokens}t
                      </span>
                    )}
                  </div>
                </div>

                {/* Quick Jump Chips */}
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => selectNode(selectedPacket.fromId)}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    Inspect Sender
                  </button>
                  <button
                    type="button"
                    onClick={() => selectNode(selectedPacket.toId)}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    Inspect Receiver
                  </button>
                  <button
                    type="button"
                    onClick={() => selectEdge(selectedPacket.edgeId)}
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  >
                    Inspect Link
                  </button>

                  {selectedPacket.beliefDelta &&
                    selectedPacket.beliefDelta.afterAmbiguity !== null && (
                      <span className="ml-auto rounded bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                        Ambiguity:{' '}
                        {selectedPacket.beliefDelta.beforeAmbiguity !== null
                          ? `${Math.round(selectedPacket.beliefDelta.beforeAmbiguity * 100)}% → `
                          : ''}
                        {Math.round(selectedPacket.beliefDelta.afterAmbiguity * 100)}%
                      </span>
                    )}
                </div>

                {/* Wire Payload */}
                <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                  <div className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">
                    Wire Payload ({selectedPacket.kind})
                  </div>
                  <p className="whitespace-pre-wrap text-[11.5px] leading-relaxed text-slate-800">
                    {selectedPacket.content}
                  </p>
                </div>

                {/* Sender rationale */}
                {selectedPacket.senderReasoning &&
                  (masked ? (
                    <div className="flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white/80 px-2.5 py-2 font-mono text-[10px] text-slate-400">
                      <EyeOff className="h-3 w-3 shrink-0" />
                      Sender rationale hidden in Auditor View
                    </div>
                  ) : (
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <div className="mb-1 flex items-center gap-1 font-mono text-[9.5px] font-semibold uppercase tracking-wide text-indigo-600">
                        <Sparkles className="h-3 w-3" />
                        Sender Rationale (t{selectedPacket.tick})
                      </div>
                      <p className="whitespace-pre-wrap font-mono text-[10.5px] leading-relaxed text-slate-600">
                        {selectedPacket.senderReasoning}
                      </p>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-center text-xs text-slate-400">
                Select any packet row on the left to inspect its wire payload, belief delta, and
                sender rationale at that step.
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
