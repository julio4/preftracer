import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from '@xyflow/react';
import type { LabEdgeData, PacketKind } from '@shared/types';
import { useLabStore, type LabEdge } from '@/store/useLabStore';

const PACKET_STYLE: Record<PacketKind, { fill: string; code: string }> = {
  request: { fill: '#2563EB', code: 'REQ' },
  clarify_q: { fill: '#D97706', code: 'Q?' },
  clarify_a: { fill: '#059669', code: 'ANS' },
  forward: { fill: '#7C3AED', code: 'FWD' },
  decision: { fill: '#4F46E5', code: 'ACT' },
};

export function PacketEdge({
  id,
  source,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps<LabEdge>) {
  const edgeData = data as LabEdgeData | undefined;
  const packets = useLabStore((s) => s.packets);
  const inFlightPacketIds = useLabStore((s) => s.inFlightPacketIds);
  const selectEdge = useLabStore((s) => s.selectEdge);

  const edgePackets = packets.filter((p) => p.edgeId === id);
  const activePackets = edgePackets.filter((p) => inFlightPacketIds.includes(p.id));

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  // Reverse path for clarify_q / clarify_a travelling target -> source
  const [reversePath] = getBezierPath({
    sourceX: targetX,
    sourceY: targetY,
    sourcePosition: targetPosition,
    targetX: sourceX,
    targetY: sourceY,
    targetPosition: sourcePosition,
  });

  const isTask = edgeData?.channelKind === 'task_binding';
  const strokeColor = selected
    ? '#2563EB'
    : activePackets.length > 0
      ? '#4F46E5'
      : isTask
        ? '#818CF8'
        : '#94A3B8';

  const strokeDasharray =
    edgeData?.visibility === 'summary_only' || edgeData?.visibility === 'answer_only'
      ? '6 4'
      : undefined;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: selected ? 2.5 : activePackets.length > 0 ? 2.2 : 1.75,
          strokeDasharray,
          transition: 'stroke 150ms ease, stroke-width 150ms ease',
        }}
      />

      {/* Animated Packet Tracer dots gliding along the wire */}
      {activePackets.map((pkt, idx) => {
        const style = PACKET_STYLE[pkt.kind];
        const travellingForward = pkt.fromId === source;
        const motionPath = travellingForward ? edgePath : reversePath;

        return (
          <g key={pkt.id}>
            <circle r="7" fill={style.fill} stroke="#ffffff" strokeWidth="2">
              <animateMotion
                dur="1.35s"
                begin={`${idx * 0.2}s`}
                repeatCount="indefinite"
                path={motionPath}
              />
            </circle>
            <g>
              <rect x="-16" y="-22" width="32" height="14" rx="4" fill={style.fill} />
              <text
                x="0"
                y="-12"
                textAnchor="middle"
                fill="#ffffff"
                fontSize="8.5"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {style.code}
              </text>
              <animateMotion
                dur="1.35s"
                begin={`${idx * 0.2}s`}
                repeatCount="indefinite"
                path={motionPath}
              />
            </g>
          </g>
        );
      })}

      <EdgeLabelRenderer>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            selectEdge(id);
          }}
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className={`nodrag nopan flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium shadow-xs transition-all ${
            selected
              ? 'border-blue-500 bg-blue-50 text-blue-800 ring-2 ring-blue-500/20'
              : activePackets.length > 0
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white/95 text-slate-600 hover:border-slate-300 hover:text-slate-900'
          }`}
        >
          <span>{edgeData?.label ?? 'Channel'}</span>
          {edgeData?.bidirectional && (
            <span className="font-mono text-[9px] text-slate-400">⇄</span>
          )}
          {edgePackets.length > 0 && (
            <span className="rounded-full bg-slate-900 px-1.5 py-0 font-mono text-[9px] font-semibold text-white">
              {edgePackets.length}
            </span>
          )}
        </button>
      </EdgeLabelRenderer>
    </>
  );
}

export const EDGE_TYPES = {
  packet: PacketEdge,
};
