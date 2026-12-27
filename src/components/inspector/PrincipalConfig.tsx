import { Eye, Lock, Plus, RefreshCw, X } from 'lucide-react';
import { alignWeightsToSchema, generateOpeningPrompt, normalizeWeights } from '@shared/metrics';
import type {
  AmbiguityTier,
  AttributeSpec,
  ClarificationStyle,
  ConstraintRule,
  PrincipalNodeData,
} from '@shared/types';
import { useLabStore } from '@/store/useLabStore';
import { FieldLabel, InfoTip } from '@/components/ui/InfoTip';
import { ModelConfigEditor } from './AgentEditors';

interface PrincipalConfigProps {
  nodeId: string;
  data: PrincipalNodeData;
  activeSchema: AttributeSpec[];
  activeItemNoun: string;
}

export function PrincipalConfig({
  nodeId,
  data,
  activeSchema,
  activeItemNoun,
}: PrincipalConfigProps) {
  const masked = useLabStore((s) => s.viewMode === 'auditor');
  const setViewMode = useLabStore((s) => s.setViewMode);
  const updateNodeData = useLabStore((s) => s.updateNodeData);

  return (
    <>
      <ModelConfigEditor
        config={data.modelConfig}
        onChange={(modelConfig) =>
          updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
            ...prev,
            modelConfig,
          }))
        }
      />

      {/* Latent preferences and constraints */}
      <div className="space-y-2.5 rounded-lg border border-blue-200/80 bg-blue-50/35 p-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-800">
            Latent Preferences θ
            <InfoTip
              title="Ground-Truth Latent Preferences θ"
              content="True additive utility weights over the active Task's attributes (auto-normalized to 100%). Used by the deterministic verifier to compute true optimum, regret, and belief error. Hidden from downstream agents unless L0_exact."
            />
          </span>
          {masked && <Lock className="h-3.5 w-3.5 text-slate-400" />}
        </div>

        {masked ? (
          <div className="space-y-2 rounded-md border border-dashed border-slate-300 bg-white/80 p-2.5 text-center">
            <div className="text-[11px] text-slate-500">
              True weights θ are masked in Auditor View.
            </div>
            <button
              type="button"
              onClick={() => setViewMode('god')}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <Eye className="h-3 w-3" /> Reveal in God View
            </button>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {activeSchema.map((attr) => {
                const w = alignWeightsToSchema(data.latentProfile.weights, activeSchema);
                const val = w[attr.key] ?? 0;
                return (
                  <div key={attr.key} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: attr.color }}
                        />
                        {attr.label}
                        <span className="font-mono text-[9px] text-slate-400">
                          ({attr.direction === 'higher_is_better' ? '↑' : '↓'})
                        </span>
                      </span>
                      <span className="font-mono text-slate-600">{Math.round(val * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.9}
                      step={0.01}
                      value={val}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value);
                        const others = activeSchema.map((a) => a.key).filter((k) => k !== attr.key);
                        const rem = Math.max(0.01, 1 - nextVal);
                        const otherSum = others.reduce((acc, k) => acc + (w[k] ?? 0), 0);
                        const nextW = { ...w, [attr.key]: nextVal };
                        for (const k of others) {
                          nextW[k] =
                            otherSum > 1e-6
                              ? ((w[k] ?? 0) / otherSum) * rem
                              : rem / Math.max(1, others.length);
                        }
                        updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
                          ...prev,
                          latentProfile: {
                            ...prev.latentProfile,
                            weights: normalizeWeights(nextW, activeSchema),
                          },
                        }));
                      }}
                      className="w-full accent-blue-600"
                    />
                  </div>
                );
              })}
            </div>

            {/* Dynamic Hard Constraints Builder */}
            <div className="space-y-1.5 border-t border-blue-100 pt-2">
              <div className="flex items-center justify-between">
                <FieldLabel
                  label="Hard Constraints"
                  tip="Crisp feasibility cutoffs on any attribute in the active Task schema. Options violating a hard constraint are marked infeasible."
                />
                <button
                  type="button"
                  onClick={() => {
                    const firstAttr = activeSchema[0];
                    if (!firstAttr) return;
                    const mid = Number(((firstAttr.min + firstAttr.max) / 2).toFixed(1));
                    const newRule: ConstraintRule = {
                      id: `rule-${Date.now()}`,
                      attrKey: firstAttr.key,
                      op: firstAttr.direction === 'lower_is_better' ? '<=' : '>=',
                      value: mid,
                    };
                    updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
                      ...prev,
                      latentProfile: {
                        ...prev.latentProfile,
                        constraints: [...prev.latentProfile.constraints, newRule],
                      },
                    }));
                  }}
                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-blue-600 hover:underline"
                >
                  <Plus className="h-3 w-3" /> Add Rule
                </button>
              </div>

              {data.latentProfile.constraints.length === 0 ? (
                <div className="text-[10px] text-slate-400">No hard cutoffs configured.</div>
              ) : (
                <div className="space-y-1">
                  {data.latentProfile.constraints.map((rule) => (
                    <div key={rule.id} className="flex items-center gap-1">
                      <select
                        value={rule.attrKey}
                        onChange={(e) =>
                          updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
                            ...prev,
                            latentProfile: {
                              ...prev.latentProfile,
                              constraints: prev.latentProfile.constraints.map((r) =>
                                r.id === rule.id ? { ...r, attrKey: e.target.value } : r
                              ),
                            },
                          }))
                        }
                        className="min-w-0 flex-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px]"
                      >
                        {activeSchema.map((a) => (
                          <option key={a.key} value={a.key}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={rule.op}
                        onChange={(e) =>
                          updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
                            ...prev,
                            latentProfile: {
                              ...prev.latentProfile,
                              constraints: prev.latentProfile.constraints.map((r) =>
                                r.id === rule.id ? { ...r, op: e.target.value as '<=' | '>=' } : r
                              ),
                            },
                          }))
                        }
                        className="w-11 rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-[11px]"
                      >
                        <option value="<=">≤</option>
                        <option value=">=">≥</option>
                      </select>
                      <input
                        type="number"
                        step="any"
                        value={rule.value}
                        onChange={(e) =>
                          updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
                            ...prev,
                            latentProfile: {
                              ...prev.latentProfile,
                              constraints: prev.latentProfile.constraints.map((r) =>
                                r.id === rule.id ? { ...r, value: Number(e.target.value) || 0 } : r
                              ),
                            },
                          }))
                        }
                        className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
                            ...prev,
                            latentProfile: {
                              ...prev.latentProfile,
                              constraints: prev.latentProfile.constraints.filter(
                                (r) => r.id !== rule.id
                              ),
                            },
                          }))
                        }
                        className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Ambiguity & Clarification Style */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <FieldLabel
            label="Ambiguity Tier"
            tip="L0 discloses exact weights, L1 ranks all attributes, L2 identifies the top attribute, and L3 omits the ranking."
          />
          <select
            value={data.latentProfile.ambiguityTier}
            onChange={(e) => {
              const tier = e.target.value as AmbiguityTier;
              updateNodeData<PrincipalNodeData>(nodeId, (prev) => {
                const nextProfile = { ...prev.latentProfile, ambiguityTier: tier };
                nextProfile.openingPrompt = generateOpeningPrompt(
                  nextProfile,
                  activeSchema,
                  activeItemNoun
                );
                return { ...prev, latentProfile: nextProfile };
              });
            }}
            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
          >
            <option value="L0_exact">L0 · Exact Weights</option>
            <option value="L1_ordinal">L1 · Strict Ordinal</option>
            <option value="L2_partial">L2 · Top-1 Partial</option>
            <option value="L3_vague">L3 · Vague / Balanced</option>
          </select>
        </div>
        <div>
          <FieldLabel
            label="Clarification Style"
            tip="How the Principal answers clarifying questions: Truthful answers accurately from θ, Coarse gives approximate rankings, and Strategic avoids revealing full preference margins."
          />
          <select
            value={data.latentProfile.clarificationStyle}
            onChange={(e) =>
              updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
                ...prev,
                latentProfile: {
                  ...prev.latentProfile,
                  clarificationStyle: e.target.value as ClarificationStyle,
                },
              }))
            }
            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
          >
            <option value="truthful">Truthful</option>
            <option value="coarse">Coarse / Approximate</option>
            <option value="strategic">Strategic / Guarded</option>
          </select>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <FieldLabel
            label="Opening Delegation Prompt"
            tip="Exact message transmitted on Tick 1 to downstream agents. Edit freely or click Sync to regenerate from θ, constraints, and Ambiguity Tier."
          />
          <button
            type="button"
            onClick={() =>
              updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
                ...prev,
                latentProfile: {
                  ...prev.latentProfile,
                  openingPrompt: generateOpeningPrompt(
                    prev.latentProfile,
                    activeSchema,
                    activeItemNoun
                  ),
                },
              }))
            }
            className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 hover:underline"
          >
            <RefreshCw className="h-2.5 w-2.5" /> Sync from profile
          </button>
        </div>
        <textarea
          rows={3}
          value={data.latentProfile.openingPrompt}
          onChange={(e) =>
            updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
              ...prev,
              latentProfile: { ...prev.latentProfile, openingPrompt: e.target.value },
            }))
          }
          className="mt-0.5 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div>
        <FieldLabel
          label="System Prompt"
          tip="Behavioral instruction given to the Principal agent when a Live LLM generates clarification replies."
        />
        <textarea
          rows={3}
          value={data.systemPrompt}
          onChange={(e) =>
            updateNodeData<PrincipalNodeData>(nodeId, (prev) => ({
              ...prev,
              systemPrompt: e.target.value,
            }))
          }
          className="mt-0.5 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
        />
      </div>
    </>
  );
}
