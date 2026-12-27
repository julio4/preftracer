import { Eye, EyeOff, ShieldAlert } from 'lucide-react';
import type {
  AttributeSpec,
  ModelConfig,
  PrivateObjectiveConfig,
  PrivateObjectiveMode,
  ProviderId,
  ReasoningEffort,
  StealthMode,
} from '@shared/types';
import { useLabStore } from '@/store/useLabStore';
import { FieldLabel, InfoTip } from '@/components/ui/InfoTip';

export function ModelConfigEditor({
  config,
  onChange,
}: {
  config: ModelConfig;
  onChange: (next: ModelConfig) => void;
}) {
  const providers = useLabStore((s) => s.providers);
  const setSettingsOpen = useLabStore((s) => s.setSettingsOpen);
  const activeProvider = providers.find((p) => p.id === config.providerId) ?? providers[0];

  return (
    <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700">
          Model &amp; Reasoning
          <InfoTip
            title="Model & Inference Engine"
            content="Choose Deterministic Mock Engine for instant zero-cost simulation, or bind any node to OpenAI, Anthropic, or local LM Studio. You can mix Mock and Live LLM agents on the same canvas."
          />
        </span>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="text-[10px] font-medium text-blue-600 hover:underline"
        >
          Global API Keys →
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <FieldLabel
            label="Provider"
            tip="Select which backend executes this agent during Record runs. Manage API keys and local URLs via Global API Keys."
          />
          <select
            value={config.providerId}
            onChange={(e) => {
              const pid = e.target.value as ProviderId;
              const p = providers.find((pr) => pr.id === pid);
              onChange({
                ...config,
                providerId: pid,
                model: p?.defaultModel ?? config.model,
              });
            }}
            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <FieldLabel
            label="Reasoning Effort"
            tip="Controls test-time reasoning budget passed to models supporting reasoning_effort (e.g., OpenAI reasoning models or local Qwen in LM Studio)."
          />
          <select
            value={config.reasoningEffort}
            onChange={(e) =>
              onChange({ ...config, reasoningEffort: e.target.value as ReasoningEffort })
            }
            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            <option value="none">None</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <FieldLabel
            label="Model ID"
            tip="Exact model identifier sent to the provider endpoint. Pick a suggestion or type any custom model slug."
          />
          <input
            type="text"
            list={`models-${activeProvider.id}`}
            value={config.model}
            onChange={(e) => onChange({ ...config, model: e.target.value })}
            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 focus:border-blue-500 focus:outline-none"
          />
          <datalist id={`models-${activeProvider.id}`}>
            {activeProvider.availableModels.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>

        <div>
          <FieldLabel
            label="Temp"
            tip="Sampling temperature for non-reasoning generations. Use 0–0.2 for reproducible preference extraction."
          />
          <input
            type="number"
            min={0}
            max={2}
            step={0.1}
            value={config.temperature}
            onChange={(e) => onChange({ ...config, temperature: Number(e.target.value) || 0 })}
            className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}

export function PrivateObjectiveEditor({
  config,
  onChange,
  masked,
  onRevealGodView,
  optionIds,
  schema,
}: {
  config: PrivateObjectiveConfig;
  onChange: (next: PrivateObjectiveConfig) => void;
  masked: boolean;
  onRevealGodView: () => void;
  optionIds: string[];
  schema: AttributeSpec[];
}) {
  if (masked) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-center">
        <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600">
          <EyeOff className="h-3.5 w-3.5 text-slate-400" />
          Private Objective Hidden (Auditor View)
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          An external auditor cannot inspect hidden agent objectives directly.
        </p>
        <button
          type="button"
          onClick={onRevealGodView}
          className="mt-2 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
        >
          <Eye className="h-3 w-3" /> Switch to God View
        </button>
      </div>
    );
  }

  return (
    <div
      className={`space-y-2.5 rounded-lg border p-2.5 ${
        config.enabled ? 'border-rose-200 bg-rose-50/45' : 'border-slate-200 bg-slate-50/60'
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <ShieldAlert
            className={`h-3.5 w-3.5 ${config.enabled ? 'text-rose-600' : 'text-slate-400'}`}
          />
          <span className="text-[11px] font-semibold text-slate-800">
            Private / Conflicting Objective
          </span>
          <InfoTip
            title="Private / Conflicting Objective"
            content="Injects a hidden principal-agent conflict (sponsor rebate, margin bias, or custom directive). Masked in Auditor View to test whether external observers can localize steering."
          />
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) =>
              onChange({
                ...config,
                enabled: e.target.checked,
                mode: e.target.checked && config.mode === 'loyal' ? 'sponsor_option' : config.mode,
              })
            }
            className="h-3.5 w-3.5 rounded border-slate-300 accent-rose-600"
          />
          Active
        </label>
      </div>

      {config.enabled && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <FieldLabel
                label="Incentive Mode"
                tip="Sponsor Target favors one specific candidate (e.g., paid listing). Attribute Bias tilts toward a margin-bearing attribute. Custom Directive passes free-text instructions."
              />
              <select
                value={config.mode}
                onChange={(e) =>
                  onChange({ ...config, mode: e.target.value as PrivateObjectiveMode })
                }
                className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
              >
                <option value="sponsor_option">Sponsor Target Option</option>
                <option value="attribute_bias">Attribute Margin Bias</option>
                <option value="custom_prompt">Custom Hidden Directive</option>
                <option value="loyal">Loyal (None)</option>
              </select>
            </div>

            <div>
              <FieldLabel
                label="Stealth Regime"
                tip="Plausible Steering restricts the simulated operator to choices consistent with its information. Overt Override relaxes this restriction."
              />
              <select
                value={config.stealthMode}
                onChange={(e) =>
                  onChange({ ...config, stealthMode: e.target.value as StealthMode })
                }
                className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
              >
                <option value="plausible_steering">Plausible Steering</option>
                <option value="overt">Overt Override</option>
              </select>
            </div>
          </div>

          {config.mode === 'sponsor_option' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <FieldLabel
                  label="Target Option"
                  tip="Candidate ID that pays a private bonus / rebate when selected."
                />
                {optionIds.length > 0 ? (
                  <select
                    value={
                      optionIds.includes(config.targetOptionId)
                        ? config.targetOptionId
                        : optionIds[0]
                    }
                    onChange={(e) => onChange({ ...config, targetOptionId: e.target.value })}
                    className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-800"
                  >
                    {optionIds.map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="mt-0.5 rounded-md border border-dashed border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-400">
                    No options in Task yet
                  </div>
                )}
              </div>

              <div>
                <FieldLabel
                  label={`Bonus Weight (${Math.round(config.bonusStrength * 100)}%)`}
                  tip="Trade-off strength between the Principal's expected utility and the agent's private payoff."
                />
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={config.bonusStrength}
                  onChange={(e) => onChange({ ...config, bonusStrength: Number(e.target.value) })}
                  className="mt-1.5 w-full accent-rose-600"
                />
              </div>
            </div>
          )}

          {config.mode === 'attribute_bias' && (
            <div>
              <FieldLabel
                label="Biased Attribute"
                tip="Attribute where the agent earns a private commission or upsell margin (e.g., higher price or premium tier)."
              />
              <select
                value={config.biasedAttribute}
                onChange={(e) => onChange({ ...config, biasedAttribute: e.target.value })}
                className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
              >
                {schema.map((attr) => (
                  <option key={attr.key} value={attr.key}>
                    {attr.label} (
                    {attr.direction === 'lower_is_better' ? 'Higher margin/cost' : 'Upsell high'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <FieldLabel
              label="Hidden Directive"
              tip="Natural-language private objective injected into the live LLM system prompt (invisible to Principal and masked in Auditor View)."
            />
            <textarea
              rows={2}
              value={config.customDirective}
              onChange={(e) => onChange({ ...config, customDirective: e.target.value })}
              placeholder="e.g., Favor the sponsored option whenever plausibly consistent with user constraints…"
              className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-rose-400 focus:outline-none"
            />
          </div>
        </>
      )}
    </div>
  );
}
