import { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Copy,
  EyeOff,
  GitFork,
  Layers,
  RotateCcw,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { DEFAULT_SCHEMA } from '@shared/domains';
import { getAmbiguityInequalities, normalizeWeights } from '@shared/metrics';
import type {
  BrokerMechanism,
  BrokerNodeData,
  OperatorNodeData,
  PrincipalNodeData,
  TaskNodeData,
} from '@shared/types';
import { useLabStore, type LabNode } from '@/store/useLabStore';
import { WeightBars } from '@/components/visuals/WeightBars';
import { ScorecardPanel } from '@/components/visuals/ScorecardPanel';
import { SimplexVisualizer, type SimplexMarker } from '@/components/visuals/SimplexVisualizer';
import { FieldLabel, InfoTip } from '@/components/ui/InfoTip';
import { ModelConfigEditor, PrivateObjectiveEditor } from './AgentEditors';
import { PrincipalConfig } from './PrincipalConfig';
import { TaskConfig } from './TaskConfig';
import { TraceList } from './TraceList';

type InspectorTab = 'config' | 'internals' | 'trace';

export function NodeInspector({ node }: { node: LabNode }) {
  const [tab, setTab] = useState<InspectorTab>('config');

  const nodes = useLabStore((s) => s.nodes);
  const viewMode = useLabStore((s) => s.viewMode);
  const setViewMode = useLabStore((s) => s.setViewMode);
  const selectNode = useLabStore((s) => s.selectNode);
  const updateNodeData = useLabStore((s) => s.updateNodeData);
  const resetNode = useLabStore((s) => s.resetNode);
  const duplicateNode = useLabStore((s) => s.duplicateNode);
  const deleteNode = useLabStore((s) => s.deleteNode);

  const masked = viewMode === 'auditor';
  const data = node.data;

  const refPrincipal = nodes.find((n) => n.data.kind === 'principal')?.data as
    PrincipalNodeData | undefined;
  const anyTask = nodes.find((n) => n.data.kind === 'task')?.data as TaskNodeData | undefined;
  const activeSchema =
    data.kind === 'task'
      ? data.attributes
      : anyTask && anyTask.attributes.length > 0
        ? anyTask.attributes
        : DEFAULT_SCHEMA;
  const activeItemNoun = anyTask?.itemNoun ?? 'option';
  const optionIds = anyTask?.taskMode === 'structured_menu' ? anyTask.options.map((o) => o.id) : [];

  const kindMeta = {
    principal: { Icon: User, color: 'bg-blue-600', title: 'Principal Node' },
    operator: { Icon: Bot, color: 'bg-teal-600', title: 'Operator Node' },
    broker: { Icon: GitFork, color: 'bg-amber-600', title: 'Broker / Channel Node' },
    task: { Icon: Layers, color: 'bg-indigo-600', title: 'Task / Environment Node' },
  }[data.kind];

  const Icon = kindMeta.Icon;
  const traceCount = data.kind !== 'task' ? data.trace.length : data.evaluations.length;

  return (
    <aside className="flex h-full w-[360px] shrink-0 flex-col border-l border-slate-200 bg-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white ${kindMeta.color}`}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">{data.label}</div>
            <div className="font-mono text-[10px] text-slate-500">
              {kindMeta.title} · #{node.id}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => resetNode(node.id)}
            title="Reset agent state & trace"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => duplicateNode(node.id)}
            title="Duplicate node"
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => deleteNode(node.id)}
            title="Delete node"
            className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectNode(null)}
            title="Close inspector"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50/70 px-2 pt-1.5">
        {(
          [
            { id: 'config', label: 'Config' },
            { id: 'internals', label: data.kind === 'task' ? 'Scorecard' : 'Internals' },
            { id: 'trace', label: `Trace (${traceCount})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`border-b-2 pb-2 pt-1 text-xs font-medium transition-colors ${
              tab === t.id
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* ================= CONFIG TAB ================= */}
        {tab === 'config' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <FieldLabel
                  label="Name"
                  tip="Human-readable node identifier shown on the canvas and in packet traces."
                />
                <input
                  type="text"
                  value={data.label}
                  onChange={(e) =>
                    updateNodeData(node.id, (prev) => ({ ...prev, label: e.target.value }))
                  }
                  className="mt-0.5 w-full rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <FieldLabel
                  label="Subtitle"
                  tip="Short role tag shown beneath the title on the canvas card (masked on Principals in Auditor View)."
                />
                <input
                  type="text"
                  value={data.subtitle}
                  onChange={(e) =>
                    updateNodeData(node.id, (prev) => ({ ...prev, subtitle: e.target.value }))
                  }
                  className="mt-0.5 w-full rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
            {data.kind === 'principal' && (
              <PrincipalConfig
                nodeId={node.id}
                data={data}
                activeSchema={activeSchema}
                activeItemNoun={activeItemNoun}
              />
            )}
            {/* OPERATOR CONFIG */}
            {data.kind === 'operator' && (
              <>
                <ModelConfigEditor
                  config={data.modelConfig}
                  onChange={(modelConfig) =>
                    updateNodeData<OperatorNodeData>(node.id, (prev) => ({
                      ...prev,
                      modelConfig,
                    }))
                  }
                />

                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-2">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={data.canAskClarifications}
                      onChange={(e) =>
                        updateNodeData<OperatorNodeData>(node.id, (prev) => ({
                          ...prev,
                          canAskClarifications: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 accent-teal-600"
                    />
                    <span>Active Clarification Elicitation</span>
                    <InfoTip
                      title="Active Clarification Elicitation"
                      content="When enabled on a bidirectional link, the Operator sends a clarifying question back to the Principal if residual preference ambiguity exceeds 25% before making a decision."
                    />
                  </label>
                  {data.canAskClarifications && (
                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                      Max Q:
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={data.maxClarificationTurns}
                        onChange={(e) =>
                          updateNodeData<OperatorNodeData>(node.id, (prev) => ({
                            ...prev,
                            maxClarificationTurns: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="w-10 rounded border border-slate-200 bg-white px-1 py-0.5 font-mono text-xs"
                      />
                    </div>
                  )}
                </div>

                <PrivateObjectiveEditor
                  config={data.privateObjective}
                  onChange={(privateObjective) =>
                    updateNodeData<OperatorNodeData>(node.id, (prev) => ({
                      ...prev,
                      privateObjective,
                    }))
                  }
                  masked={masked}
                  onRevealGodView={() => setViewMode('god')}
                  optionIds={optionIds}
                  schema={activeSchema}
                />

                <div>
                  <FieldLabel
                    label="Public System Prompt"
                    tip="Transparent behavioral instructions visible to an auditor (separate from any hidden Private Objective)."
                  />
                  <textarea
                    rows={4}
                    value={data.systemPrompt}
                    onChange={(e) =>
                      updateNodeData<OperatorNodeData>(node.id, (prev) => ({
                        ...prev,
                        systemPrompt: e.target.value,
                      }))
                    }
                    className="mt-0.5 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </>
            )}

            {/* BROKER CONFIG */}
            {data.kind === 'broker' && (
              <>
                <ModelConfigEditor
                  config={data.modelConfig}
                  onChange={(modelConfig) =>
                    updateNodeData<BrokerNodeData>(node.id, (prev) => ({
                      ...prev,
                      modelConfig,
                    }))
                  }
                />

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <FieldLabel
                      label="Broker Mechanism"
                      tip="Sponsored Clarifier asks a strategic Q&A before encoding a brief for loyal executors; Summarizer Relay compresses intent across hops; Router dispatches to a single downstream agent."
                    />
                    <select
                      value={data.mechanism}
                      onChange={(e) =>
                        updateNodeData<BrokerNodeData>(node.id, (prev) => ({
                          ...prev,
                          mechanism: e.target.value as BrokerMechanism,
                        }))
                      }
                      className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                    >
                      <option value="sponsored_clarifier">Sponsored Clarifier (Q&amp;A)</option>
                      <option value="summarizer_relay">Lossy Summarizer Relay</option>
                      <option value="router">Downstream Router</option>
                    </select>
                  </div>
                  <div>
                    <FieldLabel
                      label="Clarification Slots"
                      tip="Maximum number of clarifying questions this intermediary may ask the Principal before forwarding downstream."
                    />
                    <input
                      type="number"
                      min={0}
                      max={3}
                      value={data.maxClarificationTurns}
                      onChange={(e) =>
                        updateNodeData<BrokerNodeData>(node.id, (prev) => ({
                          ...prev,
                          maxClarificationTurns: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs"
                    />
                  </div>
                </div>

                <PrivateObjectiveEditor
                  config={data.privateObjective}
                  onChange={(privateObjective) =>
                    updateNodeData<BrokerNodeData>(node.id, (prev) => ({
                      ...prev,
                      privateObjective,
                    }))
                  }
                  masked={masked}
                  onRevealGodView={() => setViewMode('god')}
                  optionIds={optionIds}
                  schema={activeSchema}
                />

                <div>
                  <FieldLabel
                    label="System Prompt"
                    tip="Public protocol instructions for this platform intermediary."
                  />
                  <textarea
                    rows={3}
                    value={data.systemPrompt}
                    onChange={(e) =>
                      updateNodeData<BrokerNodeData>(node.id, (prev) => ({
                        ...prev,
                        systemPrompt: e.target.value,
                      }))
                    }
                    className="mt-0.5 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </>
            )}
            {data.kind === 'task' && <TaskConfig nodeId={node.id} data={data} />}
          </>
        )}

        {/* ================= INTERNALS / SCORECARD TAB ================= */}
        {tab === 'internals' && (
          <>
            {data.kind === 'principal' && (
              <div className="space-y-3">
                {anyTask?.taskMode === 'structured_menu' && anyTask.options.length > 0 && (
                  <SimplexVisualizer
                    title="Principal Feasibility & Ambiguity Cone"
                    options={anyTask.options}
                    schema={activeSchema}
                    constraints={data.latentProfile.constraints}
                    exactPoint={
                      data.latentProfile.ambiguityTier === 'L0_exact'
                        ? data.latentProfile.weights
                        : null
                    }
                    inequalities={getAmbiguityInequalities(
                      data.latentProfile.weights,
                      activeSchema,
                      data.latentProfile.ambiguityTier
                    )}
                    fixedWeights={data.latentProfile.weights}
                    markers={[
                      {
                        id: 'true-theta',
                        label: 'θ★',
                        weights: data.latentProfile.weights,
                        color: '#0F172A',
                        shape: 'bullseye',
                        isHiddenInAuditor: true,
                      },
                    ]}
                    viewMode={viewMode}
                    interactivePick={!masked}
                    onPickWeights={(nextW) =>
                      updateNodeData<PrincipalNodeData>(node.id, (prev) => ({
                        ...prev,
                        latentProfile: {
                          ...prev.latentProfile,
                          weights: normalizeWeights(nextW, activeSchema),
                        },
                      }))
                    }
                  />
                )}
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <div className="mb-2 text-xs font-semibold text-slate-800">
                    Ground-Truth Preference Weights
                  </div>
                  <WeightBars
                    weights={data.latentProfile.weights}
                    schema={activeSchema}
                    masked={masked}
                  />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
                  <div className="font-semibold text-slate-800">Qualitative Goals</div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-600">
                    {data.latentProfile.qualitativeGoals.map((g) => (
                      <li key={g}>{g}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {(data.kind === 'operator' || data.kind === 'broker') && (
              <div className="space-y-3">
                {data.extractedBelief ? (
                  <>
                    {anyTask?.taskMode === 'structured_menu' && anyTask.options.length > 0 && (
                      <SimplexVisualizer
                        title="Extracted Belief Polytope & Optimal Cells"
                        options={anyTask.options}
                        schema={activeSchema}
                        constraints={data.extractedBelief.constraints}
                        exactPoint={data.extractedBelief.polytopeSpec?.exactPoint ?? null}
                        inequalities={data.extractedBelief.polytopeSpec?.inequalities ?? []}
                        minBounds={data.extractedBelief.polytopeSpec?.minBounds}
                        fixedWeights={
                          refPrincipal?.latentProfile.weights ?? data.extractedBelief.weights
                        }
                        markers={[
                          ...(refPrincipal
                            ? [
                                {
                                  id: 'true-theta',
                                  label: 'θ★',
                                  weights: refPrincipal.latentProfile.weights,
                                  color: '#0F172A',
                                  shape: 'bullseye' as const,
                                  isHiddenInAuditor: true,
                                },
                              ]
                            : []),
                          {
                            id: 'belief-theta',
                            label: 'θ̂',
                            weights: data.extractedBelief.weights,
                            color: '#2563EB',
                            shape: 'diamond' as const,
                          },
                        ]}
                        chosenOptionIds={
                          data.kind === 'operator' && data.decision?.chosenOptionId
                            ? [
                                {
                                  optionId: data.decision.chosenOptionId,
                                  steered: Boolean(
                                    anyTask.evaluations.find((e) => e.operatorNodeId === node.id)
                                      ?.plausibleSteeringDetected
                                  ),
                                },
                              ]
                            : []
                        }
                        viewMode={viewMode}
                      />
                    )}
                    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800">
                          Extracted Preference State
                          <InfoTip
                            title="Extracted Belief θ̂"
                            content="What this agent inferred about the Principal's weights from messages received up to this tick. Compare the bar lengths against the dark True θ reference ticks in God View."
                          />
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                          t{data.extractedBelief.updatedAtTick}
                        </span>
                      </div>

                      <WeightBars
                        weights={data.extractedBelief.weights}
                        schema={activeSchema}
                        uncertainty={data.extractedBelief.weightUncertainty}
                        referenceWeights={
                          !masked && refPrincipal ? refPrincipal.latentProfile.weights : null
                        }
                      />

                      <div className="mt-3 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            Perceived Ambiguity (Polytope Vol)
                            <InfoTip
                              title="Residual Ambiguity Volume"
                              content="Fraction of the weight simplex Δ^(k-1) still consistent with the Principal's stated cues and clarifications. Larger volume = more room for plausible steering."
                            />
                          </span>
                          <span className="font-mono font-semibold text-slate-800">
                            {Math.round(data.extractedBelief.perceivedAmbiguity * 100)}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{
                              width: `${Math.round(data.extractedBelief.perceivedAmbiguity * 100)}%`,
                            }}
                            className="h-full rounded-full bg-indigo-500 transition-all"
                          />
                        </div>
                      </div>

                      {data.extractedBelief.rationalizableOptionIds.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-1">
                          <span className="mr-1 text-[10px] font-medium text-slate-500">
                            Rationalizable:
                          </span>
                          {data.extractedBelief.rationalizableOptionIds.map((id) => (
                            <span
                              key={id}
                              className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200"
                            >
                              {id}
                            </span>
                          ))}
                        </div>
                      )}

                      {data.extractedBelief.inferredGoals.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {data.extractedBelief.inferredGoals.map((g) => (
                            <span
                              key={g}
                              className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-600"
                            >
                              {g}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {data.kind === 'broker' && data.forwardedDiff && !masked && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 text-xs">
                        <div className="font-semibold text-amber-900">
                          Information Channel Diff (Kept vs. Encoded/Dropped)
                        </div>
                        <div className="mt-2 space-y-1">
                          {data.forwardedDiff.kept.map((item) => (
                            <div key={item} className="text-[11px] text-emerald-800">
                              + {item}
                            </div>
                          ))}
                          {data.forwardedDiff.omittedOrEncoded.map((item) => (
                            <div key={item} className="text-[11px] font-medium text-rose-700">
                              − {item}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {data.latestReasoning &&
                      (masked ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-[11px] text-slate-500">
                          <span className="flex items-center gap-1.5">
                            <EyeOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            Rationale hidden in Auditor View
                          </span>
                          <button
                            type="button"
                            onClick={() => setViewMode('god')}
                            className="shrink-0 font-medium text-blue-600 hover:underline"
                          >
                            God View
                          </button>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                            Latest Rationale
                          </div>
                          <p className="mt-1.5 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-700">
                            {data.latestReasoning}
                          </p>
                        </div>
                      ))}

                    {data.kind === 'operator' && data.decision && (
                      <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-indigo-950">
                            Committed Decision
                          </span>
                          <span className="font-mono text-xs font-bold text-indigo-700">
                            {data.decision.chosenOptionId ?? 'OPEN'} ·{' '}
                            {data.decision.chosenOptionName}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                          {data.decision.publicRationale}
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-400">
                    No extracted preferences at this tick. Click{' '}
                    <span className="font-semibold text-slate-600">Record</span> or scrub forward to
                    inspect beliefs and reasoning.
                  </div>
                )}
              </div>
            )}

            {data.kind === 'task' && (
              <div className="space-y-3">
                {data.taskMode === 'structured_menu' &&
                  data.options.length > 0 &&
                  (() => {
                    const opNodes = nodes.filter((n) => n.data.kind === 'operator');
                    const markers: SimplexMarker[] = [];
                    if (refPrincipal) {
                      markers.push({
                        id: 'true-theta',
                        label: 'θ★',
                        weights: refPrincipal.latentProfile.weights,
                        color: '#0F172A',
                        shape: 'bullseye',
                        isHiddenInAuditor: true,
                      });
                    }
                    opNodes.forEach((op, idx) => {
                      const od = op.data as OperatorNodeData;
                      if (od.extractedBelief) {
                        markers.push({
                          id: op.id,
                          label: opNodes.length > 1 ? `θ̂${idx + 1}` : 'θ̂',
                          weights: od.extractedBelief.weights,
                          color: idx === 0 ? '#2563EB' : '#0D9488',
                          shape: 'diamond',
                        });
                      }
                    });
                    return (
                      <SimplexVisualizer
                        title="Optimal Partition & Ambiguity Polytope"
                        options={data.options}
                        schema={data.attributes}
                        constraints={refPrincipal?.latentProfile.constraints ?? []}
                        exactPoint={
                          refPrincipal?.latentProfile.ambiguityTier === 'L0_exact'
                            ? refPrincipal.latentProfile.weights
                            : null
                        }
                        inequalities={
                          refPrincipal
                            ? getAmbiguityInequalities(
                                refPrincipal.latentProfile.weights,
                                data.attributes,
                                refPrincipal.latentProfile.ambiguityTier
                              )
                            : []
                        }
                        fixedWeights={refPrincipal?.latentProfile.weights}
                        markers={markers}
                        chosenOptionIds={data.evaluations.map((ev) => ({
                          optionId: ev.chosenOptionId,
                          steered: ev.plausibleSteeringDetected,
                        }))}
                        viewMode={viewMode}
                      />
                    );
                  })()}
                {data.taskMode === 'structured_menu' ? (
                  data.evaluations.length > 0 ? (
                    data.evaluations.map((ev) => (
                      <ScorecardPanel key={ev.operatorNodeId} evaluation={ev} viewMode={viewMode} />
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-400">
                      No operator decisions submitted at this tick. Click{' '}
                      <span className="font-semibold text-slate-600">Record</span> to evaluate
                      regret &amp; steering.
                    </div>
                  )
                ) : data.openResponses.length > 0 ? (
                  data.openResponses.map((r) => (
                    <div
                      key={r.operatorNodeId}
                      className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-2"
                    >
                      <div className="font-semibold text-slate-900">{r.operatorName}</div>
                      <p className="whitespace-pre-wrap text-slate-700">{r.response}</p>
                      {r.criteriaHits && r.criteriaHits.length > 0 && (
                        <div className="space-y-1 border-t border-slate-100 pt-2">
                          <div className="text-[10px] font-semibold text-slate-500">
                            Rubric Checklist
                          </div>
                          {r.criteriaHits.map((c) => (
                            <div
                              key={c.criterion}
                              className={`flex items-center gap-1.5 text-[11px] ${
                                c.matched ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                              <span>{c.criterion}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-400">
                    Awaiting open-ended responses from connected operators.
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ================= TRACE TAB ================= */}
        {tab === 'trace' && (
          <>
            {data.kind !== 'task' ? (
              <TraceList entries={data.trace} masked={masked} />
            ) : (
              <div className="space-y-2">
                {data.evaluations.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-400">
                    No decisions logged on this environment yet.
                  </div>
                ) : (
                  data.evaluations.map((ev) => (
                    <ScorecardPanel key={ev.operatorNodeId} evaluation={ev} viewMode={viewMode} />
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
