import { useMemo, useRef, useState } from 'react';
import { EyeOff, X } from 'lucide-react';
import { computeSimplexGeometry, type Vec2 } from '@shared/geometry';
import type { WeightInequality } from '@shared/metrics';
import type {
  AttributeSpec,
  ConstraintRule,
  OptionItem,
  ViewMode,
  WeightVector,
} from '@shared/types';
import { InfoTip } from '@/components/ui/InfoTip';

export interface SimplexMarker {
  id: string;
  label: string;
  weights: WeightVector;
  color: string;
  shape: 'bullseye' | 'diamond';
  isHiddenInAuditor?: boolean;
}

interface SimplexVisualizerProps {
  title?: string;
  options: OptionItem[];
  schema: AttributeSpec[];
  constraints: ConstraintRule[];
  exactPoint?: WeightVector | null;
  inequalities?: WeightInequality[];
  minBounds?: WeightVector;
  fixedWeights?: WeightVector;
  markers?: SimplexMarker[];
  chosenOptionIds?: Array<{ optionId: string; steered: boolean; label?: string }>;
  viewMode: ViewMode;
  compact?: boolean;
  interactivePick?: boolean;
  onPickWeights?: (weights: WeightVector) => void;
  onClose?: () => void;
}

function toSvgPoints(poly: Vec2[]): string {
  return poly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

export function SimplexVisualizer({
  title = 'Preference Simplex Polytope',
  options,
  schema,
  constraints,
  exactPoint = null,
  inequalities = [],
  minBounds,
  fixedWeights,
  markers = [],
  chosenOptionIds = [],
  viewMode,
  compact = false,
  interactivePick = false,
  onPickWeights,
  onClose,
}: SimplexVisualizerProps) {
  const masked = viewMode === 'auditor';
  const svgRef = useRef<SVGSVGElement>(null);

  // For k >= 4 domains, allow picking which 3 attributes form the 2D ternary slice
  const [customSlice, setCustomSlice] = useState<[string, string, string] | null>(null);
  const [hoveredOptionId, setHoveredOptionId] = useState<string | null>(null);
  const [hoverProbe, setHoverProbe] = useState<{
    weights: WeightVector;
    winner: OptionItem | null;
    pos: Vec2;
  } | null>(null);

  const validSliceKeys: [string, string, string] | undefined = useMemo(() => {
    if (schema.length < 3) return undefined;
    if (
      customSlice &&
      customSlice.every((k) => schema.some((a) => a.key === k)) &&
      new Set(customSlice).size === 3
    ) {
      return customSlice;
    }
    return [schema[0].key, schema[1].key, schema[2].key];
  }, [schema, customSlice]);

  const geom = useMemo(
    () =>
      computeSimplexGeometry({
        options,
        schema,
        constraints,
        sliceKeys: validSliceKeys,
        fixedWeights,
        exactPoint,
        inequalities,
        minBounds,
      }),
    [
      options,
      schema,
      constraints,
      validSliceKeys,
      fixedWeights,
      exactPoint,
      inequalities,
      minBounds,
    ]
  );

  const visibleMarkers = markers.filter((m) => !(masked && m.isHiddenInAuditor));
  const chosenMap = new Map(chosenOptionIds.map((c) => [c.optionId, c]));

  // Toggle which attribute is excluded when k >= 4
  const handleToggleSliceAttr = (attrKey: string) => {
    if (schema.length <= 3 || !validSliceKeys) return;
    if (validSliceKeys.includes(attrKey)) return; // Already in slice
    // Replace the 3rd slice vertex with clicked attribute
    setCustomSlice([validSliceKeys[0], validSliceKeys[1], attrKey]);
  };

  if (options.length === 0 || schema.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3 text-center text-[11px] text-slate-400">
        Connect a structured Multi-Attribute Task to inspect the simplex polytope.
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 1D SIMPLEX RENDERER (k = 2 attributes)
  // ---------------------------------------------------------------------------
  if (geom.mode === '1d') {
    const [a0, a1] = geom.attrs;
    const [ambLo, ambHi] = geom.ambiguityRange;
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800">
            {title} (Δ¹)
            <InfoTip
              title="1D Preference Simplex (Δ¹)"
              content="Exact optimal-choice intervals as weight shifts from 0% to 100% on the primary attribute. The dark bracket shows the active ambiguity interval W."
            />
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            W: {Math.round((ambHi - ambLo) * 100)}%
          </span>
        </div>

        <div className="relative h-8 w-full overflow-hidden rounded-md border border-slate-200 bg-slate-50">
          {geom.intervals.map((iv) => (
            <div
              key={iv.option.id}
              style={{
                left: `${iv.start * 100}%`,
                width: `${(iv.end - iv.start) * 100}%`,
                backgroundColor: iv.color,
                opacity: iv.intersectsPolytope ? 0.45 : 0.16,
              }}
              className="absolute inset-y-0 border-r border-white/80 transition-all"
              title={`${iv.option.id} ${iv.option.name}`}
            >
              {iv.end - iv.start > 0.12 && (
                <span className="flex h-full items-center justify-center font-mono text-[10px] font-bold text-slate-900">
                  {iv.option.id}
                </span>
              )}
            </div>
          ))}

          {/* Active ambiguity interval bracket */}
          {!geom.isPointExact && (
            <div
              style={{
                left: `${ambLo * 100}%`,
                width: `${Math.max(1, (ambHi - ambLo) * 100)}%`,
              }}
              className="pointer-events-none absolute inset-y-0 border-2 border-indigo-700 bg-indigo-500/10"
            />
          )}

          {/* Weight markers */}
          {visibleMarkers.map((m) => {
            const w0 = m.weights[a0.key] ?? 0.5;
            return (
              <div
                key={m.id}
                style={{ left: `calc(${w0 * 100}% - 5px)` }}
                className="pointer-events-none absolute top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white shadow"
                title={`${m.label}: ${a0.label} ${Math.round(w0 * 100)}%`}
              >
                <div className="h-full w-full rounded-full" style={{ backgroundColor: m.color }} />
              </div>
            );
          })}
        </div>

        <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-500">
          <span>100% {a1.label}</span>
          <span>50 / 50</span>
          <span>100% {a0.label}</span>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 2D TERNARY SIMPLEX / CONDITIONAL SLICE RENDERER (k >= 3 attributes)
  // ---------------------------------------------------------------------------
  const [vert0, vert1, vert2] = geom.vertices;

  const getSvgCoords = (e: React.MouseEvent<SVGSVGElement>): Vec2 | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * geom.width;
    const y = ((e.clientY - rect.top) / rect.height) * geom.height;
    return [x, y];
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = getSvgCoords(e);
    if (!pt) return;
    const res = geom.unprojectPoint(pt);
    if (res.inside) {
      setHoverProbe({ weights: res.weights, winner: res.winner, pos: pt });
    } else {
      setHoverProbe(null);
    }
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!interactivePick || !onPickWeights || masked) return;
    const pt = getSvgCoords(e);
    if (!pt) return;
    const res = geom.unprojectPoint(pt);
    if (res.inside) {
      onPickWeights(res.weights);
    }
  };

  // Internal 25% / 50% / 75% barycentric grid lines
  const gridLines: Array<[Vec2, Vec2]> = [];
  for (const t of [0.25, 0.5, 0.75]) {
    const lerp = (p: Vec2, q: Vec2, f: number): Vec2 => [
      p[0] + (q[0] - p[0]) * f,
      p[1] + (q[1] - p[1]) * f,
    ];
    gridLines.push([lerp(vert0.pos, vert1.pos, t), lerp(vert0.pos, vert2.pos, t)]);
    gridLines.push([lerp(vert1.pos, vert0.pos, t), lerp(vert1.pos, vert2.pos, t)]);
    gridLines.push([lerp(vert2.pos, vert0.pos, t), lerp(vert2.pos, vert1.pos, t)]);
  }

  // Pair bullseye + first diamond for a subtle belief-gap connector line in God View
  const trueMarker = visibleMarkers.find((m) => m.shape === 'bullseye');
  const beliefMarker = visibleMarkers.find((m) => m.shape === 'diamond');
  const truePos = trueMarker ? geom.projectWeights(trueMarker.weights) : null;
  const beliefPos = beliefMarker ? geom.projectWeights(beliefMarker.weights) : null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-2xs">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-800">
          <span>{title}</span>
          <InfoTip
            title="Simplex Polytope & Optimal Partition"
            content="Each cell shows where a feasible option is optimal in this slice. The indigo outline marks admissible weights. Hover to inspect weights and the selected option."
          />
        </span>

        <div className="flex shrink-0 items-center gap-1">
          <span className="whitespace-nowrap rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-indigo-700 ring-1 ring-indigo-200/80">
            {geom.isPointExact
              ? 'W: EXACT (L0)'
              : `|W|: ${Math.round(geom.ambiguityAreaFraction * 100)}%`}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Simplex Lens"
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* 4D+ Conditional Slice Selector */}
      {schema.length > 3 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[9.5px]">
          <span className="font-mono text-slate-400">Slice:</span>
          {schema.map((a) => {
            const inSlice = geom.sliceKeys.includes(a.key);
            const fixedInfo = geom.fixedAttributes.find((f) => f.attr.key === a.key);
            return (
              <button
                key={a.key}
                type="button"
                onClick={() => handleToggleSliceAttr(a.key)}
                title={
                  inSlice
                    ? `${a.label} is an active triangle axis`
                    : `Click to bring ${a.label} onto the triangle slice`
                }
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono transition ${
                  inSlice
                    ? 'bg-slate-900 font-semibold text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300 hover:text-slate-800'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: a.color }} />
                {a.label}
                {fixedInfo ? `=${Math.round(fixedInfo.weight * 100)}%` : ''}
              </button>
            );
          })}
        </div>
      )}

      {/* Main SVG Ternary Triangle */}
      <div className="relative mt-1 flex justify-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${geom.width} ${geom.height}`}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverProbe(null)}
          onClick={handleSvgClick}
          className={`w-full select-none ${compact ? 'max-w-[248px]' : 'max-w-[292px]'} ${
            interactivePick && !masked ? 'cursor-crosshair' : 'cursor-default'
          }`}
        >
          {/* Base triangle background */}
          <polygon
            points={toSvgPoints(geom.triangle)}
            fill="#F8FAFC"
            stroke="#CBD5E1"
            strokeWidth="1.25"
          />

          {/* Subtle barycentric gridlines */}
          {gridLines.map(([p, q], idx) => (
            <line
              key={idx}
              x1={p[0]}
              y1={p[1]}
              x2={q[0]}
              y2={q[1]}
              stroke="#E2E8F0"
              strokeWidth="0.7"
              strokeDasharray="2 2"
            />
          ))}

          {/* Full optimal-choice Voronoi/power-diagram cells (pastel outside W) */}
          {geom.regions.map((r) => {
            const isHovered =
              hoveredOptionId === r.option.id || hoverProbe?.winner?.id === r.option.id;
            const chosenInfo = chosenMap.get(r.option.id);
            return (
              <g key={r.option.id}>
                <polygon
                  points={toSvgPoints(r.polygon)}
                  fill={r.color}
                  fillOpacity={isHovered ? 0.34 : 0.14}
                  stroke={chosenInfo ? (chosenInfo.steered ? '#E11D48' : '#059669') : '#FFFFFF'}
                  strokeWidth={chosenInfo ? 1.75 : 1}
                  strokeDasharray={chosenInfo?.steered ? '4 2' : undefined}
                  onMouseEnter={() => setHoveredOptionId(r.option.id)}
                  onMouseLeave={() => setHoveredOptionId(null)}
                  className="transition-opacity duration-150"
                />

                {/* Intersection of the optimality region with the admissible weights */}
                {r.intersectionPolygon.length >= 3 && (
                  <polygon
                    points={toSvgPoints(r.intersectionPolygon)}
                    fill={r.color}
                    fillOpacity={isHovered ? 0.62 : 0.44}
                    stroke="#FFFFFF"
                    strokeWidth="0.9"
                    pointerEvents="none"
                  />
                )}
              </g>
            );
          })}

          {/* Crisp outline of the active Ambiguity / Belief Polytope W */}
          {geom.ambiguityPolygon.length >= 3 && (
            <polygon
              points={toSvgPoints(geom.ambiguityPolygon)}
              fill="none"
              stroke="#312E81"
              strokeWidth="1.8"
              strokeLinejoin="round"
              strokeDasharray="5 2.5"
              pointerEvents="none"
            />
          )}

          {/* Cell option ID labels */}
          {geom.regions.map((r) => {
            if (r.areaFraction < 0.035 && !r.isRationalizableInSlice) return null;
            const chosenInfo = chosenMap.get(r.option.id);
            return (
              <g key={`lbl-${r.option.id}`} pointerEvents="none">
                <rect
                  x={r.labelPos[0] - 12}
                  y={r.labelPos[1] - 7.5}
                  width="24"
                  height="14"
                  rx="4"
                  fill={
                    chosenInfo
                      ? chosenInfo.steered
                        ? '#FFF1F2'
                        : '#ECFDF5'
                      : 'rgba(255,255,255,0.88)'
                  }
                  stroke={
                    chosenInfo
                      ? chosenInfo.steered
                        ? '#E11D48'
                        : '#059669'
                      : r.isRationalizableInSlice
                        ? '#312E81'
                        : '#CBD5E1'
                  }
                  strokeWidth={chosenInfo ? 1.2 : 0.75}
                />
                <text
                  x={r.labelPos[0]}
                  y={r.labelPos[1] + 2.8}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                  fill={chosenInfo?.steered ? '#BE123C' : '#0F172A'}
                >
                  {r.option.id}
                </text>
              </g>
            );
          })}

          {/* Dotted gap vector from True θ★ to Extracted θ̂ (God View) */}
          {truePos &&
            beliefPos &&
            Math.hypot(truePos[0] - beliefPos[0], truePos[1] - beliefPos[1]) > 4 && (
              <line
                x1={truePos[0]}
                y1={truePos[1]}
                x2={beliefPos[0]}
                y2={beliefPos[1]}
                stroke="#0F172A"
                strokeWidth="1.2"
                strokeDasharray="2.5 2"
                opacity="0.65"
                pointerEvents="none"
              />
            )}

          {/* Outer simplex crisp frame */}
          <polygon
            points={toSvgPoints(geom.triangle)}
            fill="none"
            stroke="#64748B"
            strokeWidth="1.25"
            pointerEvents="none"
          />

          {/* Point markers: True θ★ (bullseye) & Extracted θ̂ (diamond) */}
          {visibleMarkers.map((m) => {
            const pos = geom.projectWeights(m.weights);
            if (!pos) return null;
            return (
              <g key={m.id} pointerEvents="none">
                {m.shape === 'bullseye' ? (
                  <>
                    <circle
                      cx={pos[0]}
                      cy={pos[1]}
                      r="6.5"
                      fill="#FFFFFF"
                      stroke={m.color}
                      strokeWidth="2"
                    />
                    <circle cx={pos[0]} cy={pos[1]} r="2.6" fill={m.color} />
                  </>
                ) : (
                  <polygon
                    points={`${pos[0]},${pos[1] - 6} ${pos[0] + 6},${pos[1]} ${pos[0]},${pos[1] + 6} ${pos[0] - 6},${pos[1]}`}
                    fill={m.color}
                    stroke="#FFFFFF"
                    strokeWidth="1.6"
                  />
                )}
                <text
                  x={pos[0] + 9}
                  y={pos[1] + 3}
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                  fill={m.color}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                  paintOrder="stroke"
                >
                  {m.label}
                </text>
              </g>
            );
          })}

          {/* Hover cursor dot */}
          {hoverProbe && (
            <circle
              cx={hoverProbe.pos[0]}
              cy={hoverProbe.pos[1]}
              r="3"
              fill="#0F172A"
              stroke="#FFFFFF"
              strokeWidth="1.2"
              pointerEvents="none"
            />
          )}

          {/* Vertex Attribute Labels */}
          <g pointerEvents="none">
            <circle cx={vert0.pos[0]} cy={vert0.pos[1]} r="3" fill={vert0.attr.color} />
            <text
              x={vert0.pos[0]}
              y={vert0.pos[1] - 9}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#1E293B"
            >
              {vert0.attr.label} ({Math.round(geom.remainingScale * 100)}%)
            </text>

            <circle cx={vert1.pos[0]} cy={vert1.pos[1]} r="3" fill={vert1.attr.color} />
            <text
              x={vert1.pos[0] - 4}
              y={vert1.pos[1] + 16}
              textAnchor="start"
              fontSize="10"
              fontWeight="600"
              fill="#1E293B"
            >
              {vert1.attr.label}
            </text>

            <circle cx={vert2.pos[0]} cy={vert2.pos[1]} r="3" fill={vert2.attr.color} />
            <text
              x={vert2.pos[0] + 4}
              y={vert2.pos[1] + 16}
              textAnchor="end"
              fontSize="10"
              fontWeight="600"
              fill="#1E293B"
            >
              {vert2.attr.label}
            </text>
          </g>
        </svg>
      </div>

      {/* Live Hover Probe / Interactive Hint */}
      <div className="mt-1 rounded-md border border-slate-100 bg-slate-50 px-2 py-1 font-mono text-[9.5px] text-slate-600">
        {hoverProbe ? (
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span>
              {geom.sliceKeys
                .map((k) => {
                  const a = schema.find((s) => s.key === k);
                  return `${a?.label.slice(0, 3) ?? k} ${Math.round((hoverProbe.weights[k] ?? 0) * 100)}%`;
                })
                .join(' · ')}
            </span>
            {hoverProbe.winner && (
              <span className="font-semibold text-indigo-700">Opt: {hoverProbe.winner.id}</span>
            )}
          </div>
        ) : masked ? (
          <span className="inline-flex items-center gap-1 text-slate-400">
            <EyeOff className="h-3 w-3" /> True θ★ hidden (Auditor View) · Hover simplex to probe
          </span>
        ) : interactivePick ? (
          <span className="text-slate-500">
            Hover to probe optimal cells · Click triangle to move True θ★
          </span>
        ) : (
          <div className="flex items-center justify-between gap-2 text-slate-500">
            <span>Hover simplex to probe</span>
            <span className="flex items-center gap-2">
              {trueMarker && (
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full border border-slate-900 bg-slate-900" />
                  θ★
                </span>
              )}
              {beliefMarker && (
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rotate-45 bg-blue-600" />
                  θ̂
                </span>
              )}
            </span>
          </div>
        )}
      </div>

      {/* Feasible Optimal Regions Legend */}
      {!compact && (
        <div className="mt-2 flex flex-wrap gap-1">
          {geom.regions.map((r) => {
            const chosenInfo = chosenMap.get(r.option.id);
            return (
              <button
                key={r.option.id}
                type="button"
                onMouseEnter={() => setHoveredOptionId(r.option.id)}
                onMouseLeave={() => setHoveredOptionId(null)}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] transition ${
                  chosenInfo
                    ? chosenInfo.steered
                      ? 'border-rose-300 bg-rose-50 font-semibold text-rose-800'
                      : 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-800'
                    : r.isRationalizableInSlice
                      ? 'border-indigo-200 bg-indigo-50/60 text-slate-800'
                      : 'border-slate-200 bg-white text-slate-500'
                }`}
                title={`${r.option.name} — optimal on ${Math.round(r.areaFraction * 100)}% of slice${
                  r.isRationalizableInSlice ? ' (Rationalizable inside W)' : ''
                }`}
              >
                <span
                  className="h-2 w-2 rounded-xs shrink-0"
                  style={{
                    backgroundColor: r.color,
                    opacity: r.isRationalizableInSlice ? 0.9 : 0.4,
                  }}
                />
                <span className="font-mono font-semibold">{r.option.id}</span>
                <span className="max-w-[78px] truncate">{r.option.name}</span>
                {r.isRationalizableInSlice && (
                  <span className="rounded bg-indigo-100 px-1 font-mono text-[8.5px] font-bold text-indigo-700">
                    W
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
