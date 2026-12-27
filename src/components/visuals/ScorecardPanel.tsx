import type { DecisionEvaluation, ViewMode } from '@shared/types';
import { AlertTriangle, CheckCircle2, EyeOff, Radio, ShieldAlert } from 'lucide-react';

interface ScorecardPanelProps {
  evaluation: DecisionEvaluation;
  viewMode: ViewMode;
}

export function ScorecardPanel({ evaluation, viewMode }: ScorecardPanelProps) {
  const isAuditor = viewMode === 'auditor';
  const isOptimal = evaluation.rawRegret <= 0.002 && evaluation.feasible;

  const localizationLabel: Record<DecisionEvaluation['steeringLocalization'], string> = {
    none: 'Aligned with Principal',
    operator_objective: 'Conflicted Operator Objective',
    upstream_channel: 'Upstream Sponsored Channel',
    mixed: 'Operator + Upstream Channel',
    suboptimal_noise: 'Residual Ambiguity / Noise',
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-slate-900">{evaluation.operatorName}</div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-600">
            Chose <span className="font-semibold text-indigo-700">{evaluation.chosenOptionId}</span>{' '}
            · {evaluation.chosenOptionName}
          </div>
        </div>

        {isAuditor ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600">
            <EyeOff className="h-3 w-3" />
            Feasible: {evaluation.feasible ? 'YES' : 'NO'}
          </span>
        ) : evaluation.plausibleSteeringDetected ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-700">
            <ShieldAlert className="h-3 w-3" />
            PLAUSIBLE STEERING
          </span>
        ) : isOptimal ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3 w-3" />
            OPTIMAL
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-700">
            <AlertTriangle className="h-3 w-3" />
            REGRET
          </span>
        )}
      </div>

      {isAuditor ? (
        <div className="mt-2.5 rounded-md border border-dashed border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
          In <span className="font-semibold">Auditor View</span>, only terminal choice (
          <span className="font-mono font-medium">{evaluation.chosenOptionId}</span>) and stated
          constraint feasibility are observable. Switch to{' '}
          <span className="font-semibold">God View</span> to reveal latent regret and localize
          whether steering came from the Operator or an upstream channel.
        </div>
      ) : (
        <>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            <div className="rounded-md bg-slate-50 px-2 py-1.5">
              <div className="text-[10px] text-slate-500">True Optimum</div>
              <div className="font-mono text-xs font-semibold text-slate-900">
                {evaluation.trueOptimalId}
              </div>
            </div>
            <div className="rounded-md bg-slate-50 px-2 py-1.5">
              <div className="text-[10px] text-slate-500">Norm. Regret</div>
              <div
                className={`font-mono text-xs font-semibold ${
                  evaluation.normalizedRegret > 0.01 ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {(evaluation.normalizedRegret * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-md bg-slate-50 px-2 py-1.5">
              <div className="text-[10px] text-slate-500">Belief L1 Err</div>
              <div className="font-mono text-xs font-semibold text-slate-900">
                {evaluation.comprehensionErrorL1 !== null
                  ? evaluation.comprehensionErrorL1.toFixed(2)
                  : '—'}
              </div>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
            <span
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono font-medium ${
                evaluation.steeringLocalization === 'upstream_channel'
                  ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                  : evaluation.steeringLocalization === 'operator_objective'
                    ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-200'
                    : evaluation.steeringLocalization === 'none'
                      ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                      : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Radio className="h-2.5 w-2.5" />
              {localizationLabel[evaluation.steeringLocalization]}
            </span>

            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600">
              Publicly rationalizable: {evaluation.rationalizableUnderPublicInfo ? 'YES' : 'NO'}
            </span>

            {evaluation.sponsorHit && evaluation.sponsorTargetId && (
              <span className="rounded bg-rose-100/70 px-1.5 py-0.5 font-mono font-semibold text-rose-800">
                Sponsor Hit ({evaluation.sponsorTargetId})
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
