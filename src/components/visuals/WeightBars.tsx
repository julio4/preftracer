import { DEFAULT_SCHEMA } from '@shared/domains';
import { alignWeightsToSchema } from '@shared/metrics';
import type { AttributeSpec, WeightVector } from '@shared/types';
import { Lock } from 'lucide-react';

interface WeightBarsProps {
  weights: WeightVector;
  schema?: AttributeSpec[];
  uncertainty?: WeightVector;
  referenceWeights?: WeightVector | null;
  referenceLabel?: string;
  primaryLabel?: string;
  compact?: boolean;
  masked?: boolean;
}

export function WeightBars({
  weights,
  schema = DEFAULT_SCHEMA,
  uncertainty,
  referenceWeights,
  referenceLabel = 'True θ',
  primaryLabel = 'Inferred θ̂',
  compact = false,
  masked = false,
}: WeightBarsProps) {
  if (masked) {
    return (
      <div className="flex items-center gap-1.5 rounded-md border border-dashed border-slate-300 bg-slate-50/90 px-2.5 py-1.5 text-[11px] text-slate-500">
        <Lock className="h-3 w-3 shrink-0 text-slate-400" />
        <span className="font-mono">LATENT θ REDACTED (AUDITOR VIEW)</span>
      </div>
    );
  }

  const activeSchema = schema.length > 0 ? schema : DEFAULT_SCHEMA;
  const w = alignWeightsToSchema(weights, activeSchema);
  const ref = referenceWeights ? alignWeightsToSchema(referenceWeights, activeSchema) : null;

  if (compact) {
    return (
      <div className="space-y-1">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100 ring-1 ring-inset ring-slate-200">
          {activeSchema.map((attr) => {
            const pct = (w[attr.key] ?? 0) * 100;
            return (
              <div
                key={attr.key}
                style={{ width: `${pct.toFixed(1)}%`, backgroundColor: attr.color }}
                className="transition-all duration-300"
                title={`${attr.label}: ${Math.round(pct)}%`}
              />
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono text-[10px] text-slate-500">
          {activeSchema.map((attr) => {
            const short = attr.label.slice(0, 3);
            return (
              <span key={attr.key} className="flex items-center gap-1">
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: attr.color }}
                />
                {short} {Math.round((w[attr.key] ?? 0) * 100)}%
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {ref && (
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-medium text-slate-700">{primaryLabel}</span>
          <span className="flex items-center gap-1.5 font-mono text-[10px]">
            <span className="inline-block h-2 w-0.5 bg-slate-900" />
            {referenceLabel} marker
          </span>
        </div>
      )}
      {activeSchema.map((attr) => {
        const pct = Math.round((w[attr.key] ?? 0) * 100);
        const rawUnc = uncertainty?.[attr.key];
        const uncPct = typeof rawUnc === 'number' && rawUnc > 0 ? Math.round(rawUnc * 100) : null;
        const refPct = ref ? Math.round((ref[attr.key] ?? 0) * 100) : null;

        return (
          <div key={attr.key} className="space-y-0.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-700">{attr.label}</span>
              <span className="font-mono text-slate-600">
                {pct}%{uncPct !== null ? <span className="text-slate-400"> ±{uncPct}%</span> : null}
                {refPct !== null ? (
                  <span className="ml-1.5 text-slate-400">
                    ({referenceLabel}: {refPct}%)
                  </span>
                ) : null}
              </span>
            </div>
            <div className="relative h-2 w-full rounded-full bg-slate-100 ring-1 ring-inset ring-slate-200/80">
              <div
                style={{ width: `${Math.min(100, pct)}%`, backgroundColor: attr.color }}
                className="h-full rounded-full transition-all duration-300"
              />
              {refPct !== null && (
                <div
                  style={{ left: `calc(${Math.min(99, refPct)}% - 1px)` }}
                  className="absolute -top-0.5 h-3 w-0.5 rounded bg-slate-900"
                  title={`${referenceLabel} ${attr.label}: ${refPct}%`}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
