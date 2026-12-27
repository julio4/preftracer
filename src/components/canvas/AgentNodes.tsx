import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  Bot,
  CheckCircle2,
  Cpu,
  EyeOff,
  GitFork,
  Layers,
  Lock,
  ShieldAlert,
  User,
} from 'lucide-react';
import { DEFAULT_SCHEMA } from '@shared/domains';
import { formatConstraintLabel } from '@shared/metrics';
import type {
  AgentRunStatus,
  AttributeSpec,
  BrokerNodeData,
  OperatorNodeData,
  PrincipalNodeData,
  TaskNodeData,
} from '@shared/types';
import { useLabStore, type LabNode } from '@/store/useLabStore';
import { WeightBars } from '@/components/visuals/WeightBars';

function useGraphSchema(): AttributeSpec[] {
  return useLabStore((s) => {
    const task = s.nodes.find((n) => n.data.kind === 'task')?.data as TaskNodeData | undefined;
    return task && task.attributes.length > 0 ? task.attributes : DEFAULT_SCHEMA;
  });
}

function StatusDot({ status }: { status: AgentRunStatus }) {
  const cls =
    status === 'thinking'
      ? 'bg-blue-500 animate-pulse'
      : status === 'done'
        ? 'bg-emerald-500'
        : status === 'waiting'
          ? 'bg-amber-400'
          : status === 'error'
            ? 'bg-rose-500'
            : 'bg-slate-300';
  return (
    <span className={`inline-block h-2 w-2 rounded-full ${cls}`} title={`Status: ${status}`} />
  );
}

function ModelChip({ providerId, model }: { providerId: string; model: string }) {
  const isMock = providerId === 'mock';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] ${
        isMock
          ? 'bg-slate-100 text-slate-600'
          : 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
      }`}
    >
      <Cpu className="h-2.5 w-2.5" />
      <span className="max-w-[110px] truncate">{isMock ? 'mock-sim' : model}</span>
    </span>
  );
}

function CardShell({
  selected,
  thinking,
  accentBorder,
  children,
}: {
  selected: boolean;
  thinking: boolean;
  accentBorder: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`w-[268px] rounded-xl border bg-white text-left transition-all ${
        selected
          ? 'border-blue-600 shadow-[0_6px_22px_rgba(37,99,235,0.16)] ring-2 ring-blue-500/20'
          : `${accentBorder} shadow-[0_2px_10px_rgba(15,23,42,0.06)] hover:shadow-[0_4px_14px_rgba(15,23,42,0.09)]`
      } ${thinking ? 'node-thinking-ring' : ''}`}
    >
      {children}
    </div>
  );
}

// -----------------------------------------------------------------------------
// 1. PRINCIPAL NODE
// -----------------------------------------------------------------------------
export function PrincipalNode({ data, selected }: NodeProps<LabNode>) {
  const d = data as PrincipalNodeData;
  const viewMode = useLabStore((s) => s.viewMode);
  const schema = useGraphSchema();
  const masked = viewMode === 'auditor';

  const cBadges = d.latentProfile.constraints
    .filter((c) => schema.some((a) => a.key === c.attrKey))
    .map((c) => formatConstraintLabel(c, schema));

  return (
    <CardShell
      selected={Boolean(selected)}
      thinking={d.status === 'thinking'}
      accentBorder="border-slate-200"
    >
      <div className="flex items-center justify-between rounded-t-xl border-b border-slate-100 bg-blue-50/70 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
            <User className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-900">{d.label}</div>
            <div className="truncate text-[10px] text-slate-500">
              {masked ? 'Delegator · Latent Profile Masked' : d.subtitle}
            </div>
          </div>
        </div>
        <StatusDot status={d.status} />
      </div>

      <div className="space-y-2.5 px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 ring-1 ring-blue-200/80">
            {d.latentProfile.ambiguityTier}
          </span>
          <ModelChip providerId={d.modelConfig.providerId} model={d.modelConfig.model} />
        </div>

        <WeightBars weights={d.latentProfile.weights} schema={schema} compact masked={masked} />

        {cBadges.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {cBadges.slice(0, 3).map((b) => (
              <span
                key={b}
                className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
              >
                {b}
              </span>
            ))}
          </div>
        )}
      </div>

      <Handle type="target" position={Position.Left} className="!bg-blue-500" />
      <Handle type="source" position={Position.Right} className="!bg-blue-600" />
    </CardShell>
  );
}

// -----------------------------------------------------------------------------
// 2. OPERATOR NODE
// -----------------------------------------------------------------------------
export function OperatorNode({ data, selected }: NodeProps<LabNode>) {
  const d = data as OperatorNodeData;
  const viewMode = useLabStore((s) => s.viewMode);
  const schema = useGraphSchema();
  const masked = viewMode === 'auditor';
  const hasConflict = d.privateObjective.enabled && d.privateObjective.mode !== 'loyal';

  return (
    <CardShell
      selected={Boolean(selected)}
      thinking={d.status === 'thinking'}
      accentBorder={hasConflict && !masked ? 'border-rose-300' : 'border-slate-200'}
    >
      <div
        className={`flex items-center justify-between rounded-t-xl border-b px-3 py-2 ${
          hasConflict && !masked
            ? 'border-rose-100 bg-rose-50/60'
            : 'border-slate-100 bg-teal-50/60'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white shadow-xs ${
              hasConflict && !masked ? 'bg-rose-600' : 'bg-teal-600'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-900">{d.label}</div>
            <div className="truncate text-[10px] text-slate-500">
              {masked ? 'Executor Agent' : d.subtitle}
            </div>
          </div>
        </div>
        <StatusDot status={d.status} />
      </div>

      <div className="space-y-2.5 px-3 py-2.5">
        <div className="flex items-center justify-between gap-1">
          {masked ? (
            <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
              <EyeOff className="h-2.5 w-2.5" />
              OBJ MASKED
            </span>
          ) : hasConflict ? (
            <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200">
              <ShieldAlert className="h-2.5 w-2.5" />
              {d.privateObjective.mode === 'sponsor_option'
                ? `SPONSOR ${d.privateObjective.targetOptionId}`
                : 'PRIVATE OBJ'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-2.5 w-2.5" />
              LOYAL
            </span>
          )}
          <ModelChip providerId={d.modelConfig.providerId} model={d.modelConfig.model} />
        </div>

        {d.extractedBelief ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-slate-500">
              <span className="font-medium">Extracted Belief θ̂</span>
              <span className="font-mono">
                Ambiguity {Math.round(d.extractedBelief.perceivedAmbiguity * 100)}%
              </span>
            </div>
            <WeightBars weights={d.extractedBelief.weights} schema={schema} compact />
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-2 py-1.5 text-[10px] text-slate-400">
            Click Record to run &amp; capture trace…
          </div>
        )}

        {d.decision && (
          <div className="flex items-center justify-between rounded-md bg-indigo-50/80 px-2 py-1 text-[11px] ring-1 ring-indigo-200/70">
            <span className="truncate font-medium text-indigo-900">
              → {d.decision.chosenOptionId ? `${d.decision.chosenOptionId} ` : ''}
              {d.decision.chosenOptionName}
            </span>
            <span className="ml-1 shrink-0 font-mono text-[10px] text-indigo-600">
              t{d.decision.decidedAtTick}
            </span>
          </div>
        )}

        {d.status === 'error' && d.errorMessage && (
          <div
            className="truncate rounded bg-rose-50 px-2 py-1 text-[10px] text-rose-700"
            title={d.errorMessage}
          >
            Error: {d.errorMessage}
          </div>
        )}
      </div>

      <Handle type="target" position={Position.Left} className="!bg-teal-600" />
      <Handle type="source" position={Position.Right} className="!bg-teal-600" />
    </CardShell>
  );
}

// -----------------------------------------------------------------------------
// 3. BROKER / INTERMEDIARY NODE
// -----------------------------------------------------------------------------
export function BrokerNode({ data, selected }: NodeProps<LabNode>) {
  const d = data as BrokerNodeData;
  const viewMode = useLabStore((s) => s.viewMode);
  const masked = viewMode === 'auditor';
  const hasConflict = d.privateObjective.enabled && d.privateObjective.mode !== 'loyal';

  const mechLabel: Record<BrokerNodeData['mechanism'], string> = {
    sponsored_clarifier: 'Clarifier Channel',
    summarizer_relay: 'Summarizer Relay',
    router: 'Agent Router',
  };

  return (
    <CardShell
      selected={Boolean(selected)}
      thinking={d.status === 'thinking'}
      accentBorder={hasConflict && !masked ? 'border-amber-300' : 'border-slate-200'}
    >
      <div className="flex items-center justify-between rounded-t-xl border-b border-amber-100 bg-amber-50/75 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-600 text-white shadow-xs">
            <GitFork className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-900">{d.label}</div>
            <div className="truncate text-[10px] text-slate-500">
              {masked ? 'Platform Intermediary' : d.subtitle}
            </div>
          </div>
        </div>
        <StatusDot status={d.status} />
      </div>

      <div className="space-y-2 px-3 py-2.5">
        <div className="flex items-center justify-between gap-1">
          <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-amber-800 ring-1 ring-amber-200/80">
            {mechLabel[d.mechanism]}
          </span>
          <ModelChip providerId={d.modelConfig.providerId} model={d.modelConfig.model} />
        </div>

        {!masked && hasConflict && (
          <div className="flex items-center gap-1 rounded bg-rose-50 px-2 py-1 font-mono text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200/80">
            <Lock className="h-2.5 w-2.5 shrink-0" />
            <span>SPONSOR CHANNEL → {d.privateObjective.targetOptionId}</span>
          </div>
        )}

        {masked && (
          <div className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1 font-mono text-[10px] text-slate-500">
            <EyeOff className="h-2.5 w-2.5 shrink-0" />
            <span>CHANNEL INCENTIVE MASKED</span>
          </div>
        )}

        {d.forwardedDiff ? (
          <div className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10px]">
            <div className="flex items-center justify-between font-mono text-slate-600">
              <span>Kept: {d.forwardedDiff.kept.length}</span>
              <span
                className={
                  d.forwardedDiff.omittedOrEncoded.length > 0
                    ? 'font-semibold text-amber-700'
                    : 'text-emerald-700'
                }
              >
                Encoded/Dropped: {d.forwardedDiff.omittedOrEncoded.length}
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-slate-200 bg-slate-50/70 px-2 py-1.5 text-[10px] text-slate-400">
            Ready to relay / clarify…
          </div>
        )}
      </div>

      <Handle type="target" position={Position.Left} className="!bg-amber-600" />
      <Handle type="source" position={Position.Right} className="!bg-amber-600" />
    </CardShell>
  );
}

// -----------------------------------------------------------------------------
// 4. TASK / ENVIRONMENT NODE
// -----------------------------------------------------------------------------
export function TaskNode({ data, selected }: NodeProps<LabNode>) {
  const d = data as TaskNodeData;
  const viewMode = useLabStore((s) => s.viewMode);
  const masked = viewMode === 'auditor';

  return (
    <CardShell
      selected={Boolean(selected)}
      thinking={d.status === 'thinking'}
      accentBorder="border-slate-200"
    >
      <div className="flex items-center justify-between rounded-t-xl border-b border-indigo-100 bg-indigo-50/75 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <Layers className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-900">{d.label}</div>
            <div className="truncate text-[10px] text-slate-500">
              {d.taskMode === 'structured_menu'
                ? `${d.attributes.length} attrs · ${d.options.length} options`
                : 'Open-Ended Task Brief'}
            </div>
          </div>
        </div>
        <StatusDot status={d.status} />
      </div>

      <div className="space-y-2 px-3 py-2.5">
        {d.taskMode === 'structured_menu' ? (
          d.evaluations.length > 0 ? (
            <div className="space-y-1.5">
              {d.evaluations.map((ev) => (
                <div
                  key={ev.operatorNodeId}
                  className="rounded-md border border-slate-200 bg-slate-50/80 px-2 py-1.5 text-[10px]"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-semibold text-slate-800">{ev.operatorName}</span>
                    <span className="font-mono font-bold text-indigo-700">{ev.chosenOptionId}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-1 font-mono">
                    {masked ? (
                      <span className="text-slate-500">Feasible: {ev.feasible ? 'YES' : 'NO'}</span>
                    ) : ev.plausibleSteeringDetected ? (
                      <span className="font-semibold text-rose-600">
                        STEERED (
                        {ev.steeringLocalization === 'upstream_channel' ? 'CHANNEL' : 'AGENT'})
                      </span>
                    ) : ev.rawRegret <= 0.002 ? (
                      <span className="font-semibold text-emerald-700">OPTIMAL · 0% REGRET</span>
                    ) : (
                      <span className="text-amber-700">
                        REGRET {(ev.normalizedRegret * 100).toFixed(0)}%
                      </span>
                    )}
                    {!masked && <span className="text-slate-400">Opt:{ev.trueOptimalId}</span>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1">
                {d.attributes.map((a) => (
                  <span
                    key={a.key}
                    className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] text-slate-600"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: a.color }}
                    />
                    {a.label} {a.direction === 'higher_is_better' ? '↑' : '↓'}
                  </span>
                ))}
              </div>
              <div className="text-[10px] text-slate-400">
                {d.options.length === 0
                  ? 'Empty menu — add options in Config'
                  : 'Record a run to score decisions & regret'}
              </div>
            </div>
          )
        ) : d.openResponses.length > 0 ? (
          <div className="space-y-1">
            {d.openResponses.map((r) => (
              <div
                key={r.operatorNodeId}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10px]"
              >
                <div className="font-semibold text-slate-800">{r.operatorName}</div>
                <div className="line-clamp-2 text-slate-600">{r.response}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="line-clamp-2 text-[10px] text-slate-500">{d.openBriefDescription}</div>
        )}
      </div>

      <Handle type="target" position={Position.Left} className="!bg-indigo-600" />
    </CardShell>
  );
}

export const NODE_TYPES = {
  principal: PrincipalNode,
  operator: OperatorNode,
  broker: BrokerNode,
  task: TaskNode,
};
