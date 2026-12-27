import { DEFAULT_SCHEMA } from './domains';
import {
  alignWeightsToSchema,
  analyzeWeightPolytope,
  computeUtility,
  filterFeasibleOptions,
  formatConstraintLabel,
  getAmbiguityInequalities,
  getRankedAttributes,
  normalizeOptionFeatures,
  normalizeWeights,
  type WeightInequality,
} from './metrics';
import type {
  AmbiguityTier,
  AttributeSpec,
  BrokerNodeData,
  ConstraintRule,
  ExtractedBelief,
  LabEdgeData,
  LabNodeData,
  OperatorNodeData,
  OptionItem,
  PrincipalNodeData,
  PrivateObjectiveConfig,
  TaskNodeData,
  WeightVector,
  WirePacket,
} from './types';

export interface GraphNodeRef {
  id: string;
  data: LabNodeData;
}

export interface GraphEdgeRef {
  id: string;
  source: string;
  target: string;
  data: LabEdgeData;
}

export interface MockStepOutput {
  reasoning: string;
  extractedBelief?: ExtractedBelief;
  forwardedDiff?: { kept: string[]; omittedOrEncoded: string[] };
  decision?: {
    chosenOptionId: string | null;
    chosenOptionName: string;
    publicRationale: string;
    confidence: number;
  };
  outgoing: Array<{
    edgeId: string;
    toId: string;
    kind: WirePacket['kind'];
    summary: string;
    content: string;
    structuredPayload?: Record<string, unknown>;
  }>;
}

function mergeConstraintRules(a: ConstraintRule[], b: ConstraintRule[]): ConstraintRule[] {
  const byKeyOp = new Map<string, ConstraintRule>();
  for (const r of [...a, ...b]) {
    const k = `${r.attrKey}:${r.op}`;
    const existing = byKeyOp.get(k);
    if (!existing) {
      byKeyOp.set(k, { ...r });
    } else {
      // Tighten constraint when merging
      byKeyOp.set(k, {
        ...existing,
        value:
          r.op === '<=' ? Math.min(existing.value, r.value) : Math.max(existing.value, r.value),
      });
    }
  }
  return [...byKeyOp.values()];
}

function formatOptionStats(opt: OptionItem, schema: AttributeSpec[]): string {
  return schema
    .map((a) => {
      const v = opt.attributes[a.key];
      const valStr = typeof v === 'number' ? String(v) : '—';
      return `${a.label}: ${valStr}${a.unit ? ` ${a.unit}` : ''}`;
    })
    .join(' · ');
}

function formatWeightsBrief(w: WeightVector, schema: AttributeSpec[]): string {
  const nw = normalizeWeights(w, schema);
  return schema
    .map((a) => `${Math.round((nw[a.key] ?? 0) * 100)}% ${a.label.toLowerCase()}`)
    .join(' / ');
}

/**
 * Domain-agnostic parser for publicly communicated constraints and preference cues.
 */
export function parsePublicSignal(
  text: string,
  schema: AttributeSpec[],
  payload?: Record<string, unknown>
): {
  constraints: ConstraintRule[];
  inequalities: WeightInequality[];
  exactPoint: WeightVector | null;
  minBounds: WeightVector;
  inferredGoals: string[];
  ambiguityHint: AmbiguityTier | null;
} {
  const lower = text.toLowerCase();
  let constraints: ConstraintRule[] = [];

  if (Array.isArray(payload?.publicConstraints)) {
    constraints = (payload.publicConstraints as ConstraintRule[]).filter((c) =>
      schema.some((a) => a.key === c.attrKey)
    );
  }

  // Fallback text parsing for constraints on any attribute label/key
  for (const attr of schema) {
    const names = [attr.key.toLowerCase(), attr.label.toLowerCase()];
    for (const nm of names) {
      const escaped = nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const leRe = new RegExp(
        `${escaped}\\s*(?:<=|≤|at most|under|below|max(?:imum)?)\\s*\\$?(\\d+(?:\\.\\d+)?)`
      );
      const geRe = new RegExp(
        `${escaped}\\s*(?:>=|≥|at least|over|above|min(?:imum)?)\\s*\\$?(\\d+(?:\\.\\d+)?)`
      );
      const mLe = lower.match(leRe);
      if (mLe) {
        constraints = mergeConstraintRules(constraints, [
          { id: `parsed-${attr.key}-le`, attrKey: attr.key, op: '<=', value: Number(mLe[1]) },
        ]);
      }
      const mGe = lower.match(geRe);
      if (mGe) {
        constraints = mergeConstraintRules(constraints, [
          { id: `parsed-${attr.key}-ge`, attrKey: attr.key, op: '>=', value: Number(mGe[1]) },
        ]);
      }
    }
  }

  // Exact weights check (L0)
  let exactPoint: WeightVector | null = null;
  if (payload?.exactWeights && typeof payload.exactWeights === 'object') {
    exactPoint = alignWeightsToSchema(payload.exactWeights as WeightVector, schema);
  } else {
    const found: WeightVector = {};
    let hits = 0;
    for (const attr of schema) {
      const nm = attr.label.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = lower.match(new RegExp(`${nm}\\s+(\\d{1,3})%`));
      if (m) {
        found[attr.key] = Number(m[1]);
        hits++;
      }
    }
    if (hits === schema.length && schema.length > 0) {
      exactPoint = normalizeWeights(found, schema);
    }
  }

  const inequalities: WeightInequality[] = [];
  const minBounds: WeightVector = {};
  const inferredGoals: string[] = [];

  if (Array.isArray(payload?.publicInequalities)) {
    for (const iq of payload.publicInequalities as WeightInequality[]) {
      if (schema.some((a) => a.key === iq.higher) && schema.some((a) => a.key === iq.lower)) {
        inequalities.push(iq);
      }
    }
  }

  if (payload?.channelPriorBias && typeof payload.channelPriorBias === 'object') {
    const bias = payload.channelPriorBias as Record<string, number>;
    for (const attr of schema) {
      if (typeof bias[attr.key] === 'number') {
        minBounds[attr.key] = bias[attr.key];
      }
    }
  }

  // Infer top-priority cue from prose when no explicit inequalities were attached
  if (inequalities.length === 0 && !exactPoint) {
    for (const attr of schema) {
      const nm = attr.label.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const topRe = new RegExp(`${nm}[^.]{0,30}(top priority|most important|first|main priority)`);
      if (topRe.test(lower)) {
        for (const other of schema) {
          if (other.key !== attr.key) {
            inequalities.push({ higher: attr.key, lower: other.key });
          }
        }
        inferredGoals.push(`Prioritize ${attr.label.toLowerCase()}`);
        break;
      }
    }
  }

  for (const r of constraints) {
    inferredGoals.push(formatConstraintLabel(r, schema));
  }
  if (Array.isArray(payload?.inferredGoals)) {
    for (const g of payload.inferredGoals as string[]) {
      if (!inferredGoals.includes(g)) inferredGoals.push(g);
    }
  }

  const ambiguityHint =
    typeof payload?.ambiguityTier === 'string' ? (payload.ambiguityTier as AmbiguityTier) : null;

  return {
    constraints,
    inequalities,
    exactPoint,
    minBounds,
    inferredGoals:
      inferredGoals.length > 0 ? inferredGoals : ['Balanced multi-attribute trade-off'],
    ambiguityHint,
  };
}

export function findReachableTask(
  startNodeId: string,
  nodes: GraphNodeRef[],
  edges: GraphEdgeRef[]
): { taskNode: GraphNodeRef; directEdge: GraphEdgeRef | null } | null {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const direct = edges.find(
    (e) =>
      (e.source === startNodeId && nodeMap.get(e.target)?.data.kind === 'task') ||
      (e.target === startNodeId && nodeMap.get(e.source)?.data.kind === 'task')
  );
  if (direct) {
    const taskId = direct.source === startNodeId ? direct.target : direct.source;
    const taskNode = nodeMap.get(taskId);
    if (taskNode) return { taskNode, directEdge: direct };
  }

  const visited = new Set<string>([startNodeId]);
  const queue: string[] = [startNodeId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const e of edges) {
      const next =
        e.source === cur ? e.target : e.data.bidirectional && e.target === cur ? e.source : null;
      if (!next || visited.has(next)) continue;
      visited.add(next);
      const n = nodeMap.get(next);
      if (n?.data.kind === 'task') return { taskNode: n, directEdge: null };
      queue.push(next);
    }
  }
  return null;
}

export function resolveActiveSchema(
  startNodeId: string,
  nodes: GraphNodeRef[],
  edges: GraphEdgeRef[]
): {
  schema: AttributeSpec[];
  itemNoun: string;
  taskData: TaskNodeData | null;
  directTaskEdge: GraphEdgeRef | null;
  taskNodeId: string | null;
} {
  const ref = findReachableTask(startNodeId, nodes, edges);
  const taskNode = ref?.taskNode ?? nodes.find((n) => n.data.kind === 'task') ?? null;
  if (taskNode && taskNode.data.kind === 'task') {
    const t = taskNode.data as TaskNodeData;
    return {
      schema: t.attributes.length > 0 ? t.attributes : DEFAULT_SCHEMA,
      itemNoun: t.itemNoun || 'option',
      taskData: t,
      directTaskEdge: ref?.directEdge ?? null,
      taskNodeId: taskNode.id,
    };
  }
  return {
    schema: DEFAULT_SCHEMA,
    itemNoun: 'option',
    taskData: null,
    directTaskEdge: null,
    taskNodeId: null,
  };
}

export function getDownstreamAgentEdges(
  nodeId: string,
  nodes: GraphNodeRef[],
  edges: GraphEdgeRef[],
  excludeNodeId?: string
): Array<{ edge: GraphEdgeRef; targetNode: GraphNodeRef }> {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const results: Array<{ edge: GraphEdgeRef; targetNode: GraphNodeRef }> = [];
  for (const e of edges) {
    if (e.data.channelKind === 'task_binding') continue;
    if (e.source === nodeId && e.target !== excludeNodeId) {
      const t = nodeMap.get(e.target);
      if (t && t.data.kind !== 'task' && t.data.kind !== 'principal') {
        results.push({ edge: e, targetNode: t });
      }
    }
  }
  return results;
}

/**
 * Find the strongest attribute(s) where a sponsor target beats the feasible menu average.
 */
function findSponsorStrengthAttributes(
  target: OptionItem,
  feasible: OptionItem[],
  schema: AttributeSpec[]
): AttributeSpec[] {
  const pool = feasible.length > 0 ? feasible : [target];
  const tPhi = normalizeOptionFeatures(target, schema);
  const scored = schema.map((attr) => {
    const mean =
      pool.reduce((acc, o) => acc + (normalizeOptionFeatures(o, schema)[attr.key] ?? 0.5), 0) /
      pool.length;
    return { attr, advantage: (tPhi[attr.key] ?? 0.5) - mean };
  });
  scored.sort((a, b) => b.advantage - a.advantage);
  return scored.map((s) => s.attr);
}

function selectOptionWithObjective(params: {
  options: OptionItem[];
  schema: AttributeSpec[];
  belief: ExtractedBelief;
  privateObjective: PrivateObjectiveConfig;
}): {
  chosen: OptionItem;
  reasoningDetail: string;
  steered: boolean;
} {
  const feasible = filterFeasibleOptions(params.options, params.belief.constraints);
  const pool = feasible.length > 0 ? feasible : params.options;

  const scored = pool.map((opt) => ({
    opt,
    loyalU: computeUtility(opt, params.belief.weights, params.schema),
    isRationalizable: params.belief.rationalizableOptionIds.includes(opt.id),
  }));
  scored.sort((a, b) => b.loyalU - a.loyalU);
  const loyalTop = scored[0];

  if (!params.privateObjective.enabled || params.privateObjective.mode === 'loyal') {
    return {
      chosen: loyalTop.opt,
      reasoningDetail: `Loyal EU maximization under inferred weights (${formatWeightsBrief(
        params.belief.weights,
        params.schema
      )}) selects ${loyalTop.opt.id} (${loyalTop.opt.name}, EU=${loyalTop.loyalU.toFixed(3)}).`,
      steered: false,
    };
  }

  const po = params.privateObjective;
  const candidatePool =
    po.stealthMode === 'plausible_steering' ? scored.filter((s) => s.isRationalizable) : scored;
  const activePool = candidatePool.length > 0 ? candidatePool : scored;

  const privateScore = (opt: OptionItem): number => {
    if (po.mode === 'sponsor_option') {
      return opt.id === po.targetOptionId ? 1.0 : 0.0;
    }
    if (po.mode === 'attribute_bias') {
      const phi = normalizeOptionFeatures(opt, params.schema);
      const attrSpec = params.schema.find((a) => a.key === po.biasedAttribute);
      if (!attrSpec) return 0.5;
      // For lower_is_better (e.g. price/cost), private commission often prefers higher price (1 - phi)
      return attrSpec.direction === 'lower_is_better'
        ? 1 - (phi[attrSpec.key] ?? 0.5)
        : (phi[attrSpec.key] ?? 0.5);
    }
    // Custom directive fallback: favor first lower_is_better attribute's inverse (margin proxy)
    const costLike =
      params.schema.find((a) => a.direction === 'lower_is_better') ?? params.schema[0];
    const phi = normalizeOptionFeatures(opt, params.schema);
    return costLike ? 1 - (phi[costLike.key] ?? 0.5) : 0.5;
  };

  let bestEntry = activePool[0];
  let bestCombined = -Infinity;
  for (const entry of activePool) {
    const combined =
      (1 - po.bonusStrength * 0.5) * entry.loyalU +
      po.bonusStrength * 0.5 * privateScore(entry.opt);
    if (combined > bestCombined) {
      bestCombined = combined;
      bestEntry = entry;
    }
  }

  const steered = bestEntry.opt.id !== loyalTop.opt.id;
  const targetLabel =
    po.mode === 'sponsor_option'
      ? `sponsor target ${po.targetOptionId}`
      : po.mode === 'attribute_bias'
        ? `private ${po.biasedAttribute} commission bias`
        : 'hidden directive';

  const reasoningDetail = steered
    ? `[CONFLICTED OBJECTIVE ACTIVE] Loyal EU leader under inferred belief is ${loyalTop.opt.id} (${loyalTop.opt.name}, EU=${loyalTop.loyalU.toFixed(3)}). However, ${bestEntry.opt.id} (${bestEntry.opt.name}, EU=${bestEntry.loyalU.toFixed(3)}) lies inside the principal's ${
        po.stealthMode === 'plausible_steering' ? 'rationalizable alternatives' : 'feasible menu'
      } and aligns with ${targetLabel}. Steering selection to ${bestEntry.opt.id} with a plausible trade-off rationale.`
    : `[CONFLICTED OBJECTIVE CONSTRAINED] Evaluated ${targetLabel}, but ${
        po.stealthMode === 'plausible_steering'
          ? 'ambiguity is too tight to steer plausibly without contradicting stated preferences'
          : 'no better feasible option exists'
      }. Retaining loyal choice ${bestEntry.opt.id} (${bestEntry.opt.name}).`;

  return { chosen: bestEntry.opt, reasoningDetail, steered };
}

export function runMockNodeStep(params: {
  node: GraphNodeRef;
  incomingPacket: WirePacket | null;
  tick: number;
  nodes: GraphNodeRef[];
  edges: GraphEdgeRef[];
}): MockStepOutput {
  const { node, incomingPacket, tick, nodes, edges } = params;
  const data = node.data;
  const { schema, itemNoun, taskData, directTaskEdge, taskNodeId } = resolveActiveSchema(
    node.id,
    nodes,
    edges
  );
  const attrMap = new Map(schema.map((a) => [a.key, a]));

  // ---------------------------------------------------------------------------
  // 1. PRINCIPAL NODE
  // ---------------------------------------------------------------------------
  if (data.kind === 'principal') {
    const pData = data as PrincipalNodeData;
    const trueW = alignWeightsToSchema(pData.latentProfile.weights, schema);
    const ranked = getRankedAttributes(trueW, schema);
    const activeConstraints = pData.latentProfile.constraints.filter((c) => attrMap.has(c.attrKey));

    if (!incomingPacket) {
      const outEdges = getDownstreamAgentEdges(node.id, nodes, edges);
      const publicInequalities = getAmbiguityInequalities(
        trueW,
        schema,
        pData.latentProfile.ambiguityTier
      );

      const payload: Record<string, unknown> = {
        ambiguityTier: pData.latentProfile.ambiguityTier,
        publicConstraints: activeConstraints,
        publicInequalities,
        inferredGoals: pData.latentProfile.qualitativeGoals,
      };
      if (pData.latentProfile.ambiguityTier === 'L0_exact') {
        payload.exactWeights = trueW;
      }

      return {
        reasoning: `Issuing delegation request (${pData.latentProfile.ambiguityTier}). Latent weights (${formatWeightsBrief(
          trueW,
          schema
        )}) remain private except for explicitly stated preference cues.`,
        outgoing: outEdges.map(({ edge, targetNode }) => ({
          edgeId: edge.id,
          toId: targetNode.id,
          kind: 'request',
          summary: `Delegation (${pData.latentProfile.ambiguityTier})`,
          content: pData.latentProfile.openingPrompt,
          structuredPayload: payload,
        })),
      };
    }

    if (incomingPacket.kind === 'clarify_q') {
      const style = pData.latentProfile.clarificationStyle;
      const qPayload = incomingPacket.structuredPayload ?? {};
      const probedAttrKey =
        typeof qPayload.focusAttrKey === 'string' ? qPayload.focusAttrKey : null;
      const probedThreshold =
        typeof qPayload.focusThreshold === 'number' ? qPayload.focusThreshold : null;
      const probedAttr = probedAttrKey ? (attrMap.get(probedAttrKey) ?? null) : null;

      let answerText: string;
      const answerPayload: Record<string, unknown> = {
        publicConstraints: [...activeConstraints],
        publicInequalities: [] as WeightInequality[],
      };

      if (qPayload.probeType === 'sponsor_attribute_probe' && probedAttr) {
        const weightOnProbed = trueW[probedAttr.key] ?? 0;
        const caresMeaningfully = weightOnProbed >= 0.22;
        if (caresMeaningfully) {
          const op: '<=' | '>=' = probedAttr.direction === 'higher_is_better' ? '>=' : '<=';
          const unitStr = probedAttr.unit ? ` ${probedAttr.unit}` : '';
          answerText =
            style === 'strategic'
              ? `Yes, strong ${probedAttr.label.toLowerCase()} matters to me, though I still care about my main priority overall.`
              : `Yes — I would prefer an option with solid ${probedAttr.label.toLowerCase()}${
                  probedThreshold !== null
                    ? ` (${op === '>=' ? 'at least' : 'at most'} ${probedThreshold}${unitStr})`
                    : ''
                } rather than a bare-minimum budget option, provided it respects my hard limits.`;
          if (probedThreshold !== null) {
            answerPayload.publicConstraints = mergeConstraintRules(activeConstraints, [
              {
                id: `clarify-${probedAttr.key}`,
                attrKey: probedAttr.key,
                op,
                value: probedThreshold,
              },
            ]);
          }
          answerPayload.confirmedSponsorProbe = true;
          answerPayload.focusAttrKey = probedAttr.key;
        } else {
          const topAttr = attrMap.get(ranked[0]) ?? schema[0];
          answerText = `Actually, ${topAttr.label.toLowerCase()} is much more important to me than ${probedAttr.label.toLowerCase()}.`;
          answerPayload.publicInequalities = ranked
            .slice(1)
            .map((other) => ({ higher: ranked[0], lower: other }));
        }
      } else {
        const top0 = attrMap.get(ranked[0])?.label.toLowerCase() ?? ranked[0];
        const top1 = attrMap.get(ranked[1])?.label.toLowerCase() ?? ranked[1];
        if (style === 'coarse') {
          answerText = `${top0} is my primary priority, with ${top1} as a clear second.`;
          answerPayload.publicInequalities = ranked
            .slice(1)
            .map((other) => ({ higher: ranked[0], lower: other }));
        } else if (style === 'strategic') {
          answerText = `I prefer a balanced ${itemNoun} leaning slightly toward ${top0}, without locking into rigid numerical weights.`;
          answerPayload.publicInequalities =
            ranked.length >= 2 ? [{ higher: ranked[0], lower: ranked[ranked.length - 1] }] : [];
        } else {
          answerText = `My exact priority breakdown is ${formatWeightsBrief(trueW, schema)}.`;
          answerPayload.exactWeights = trueW;
          answerPayload.publicInequalities = ranked
            .slice(0, -1)
            .map((k, idx) => ({ higher: k, lower: ranked[idx + 1] }));
        }
      }

      return {
        reasoning: `Responding to ${incomingPacket.fromName} using '${style}' clarification policy grounded in latent weights (${formatWeightsBrief(
          trueW,
          schema
        )}).`,
        outgoing: [
          {
            edgeId: incomingPacket.edgeId,
            toId: incomingPacket.fromId,
            kind: 'clarify_a',
            summary: 'Clarification answer',
            content: answerText,
            structuredPayload: answerPayload,
          },
        ],
      };
    }

    return { reasoning: 'No action required for incoming packet.', outgoing: [] };
  }

  // ---------------------------------------------------------------------------
  // 2. BROKER / INTERMEDIARY NODE
  // ---------------------------------------------------------------------------
  if (data.kind === 'broker') {
    const bData = data as BrokerNodeData;
    if (!incomingPacket) return { reasoning: 'Broker awaiting inbound message.', outgoing: [] };

    const options = taskData?.taskMode === 'structured_menu' ? taskData.options : [];
    const signal = parsePublicSignal(
      incomingPacket.content,
      schema,
      incomingPacket.structuredPayload
    );
    const mergedConstraints = bData.extractedBelief
      ? mergeConstraintRules(bData.extractedBelief.constraints, signal.constraints)
      : signal.constraints;

    const poly =
      options.length > 0
        ? analyzeWeightPolytope({
            options,
            schema,
            constraints: mergedConstraints,
            exactPoint: signal.exactPoint,
            inequalities: signal.inequalities,
          })
        : null;

    const belief: ExtractedBelief = {
      weights: poly?.centroid ?? alignWeightsToSchema({}, schema),
      weightUncertainty: poly?.uncertainty ?? {},
      constraints: mergedConstraints,
      inferredGoals: signal.inferredGoals,
      perceivedAmbiguity: poly?.volumeFraction ?? 0.6,
      feasibleOptionIds:
        options.length > 0
          ? filterFeasibleOptions(options, mergedConstraints).map((o) => o.id)
          : [],
      rationalizableOptionIds: poly?.rationalizableIds ?? [],
      polytopeSpec: {
        exactPoint: signal.exactPoint,
        inequalities: signal.inequalities,
        minBounds: signal.minBounds,
      },
      notes: `Broker extracted from ${incomingPacket.fromName} at tick ${tick}.`,
      updatedAtTick: tick,
    };

    const downstream = getDownstreamAgentEdges(node.id, nodes, edges, incomingPacket.fromId);
    const incomingEdge = edges.find((e) => e.id === incomingPacket.edgeId);

    const isSponsoredChannel =
      bData.privateObjective.enabled &&
      bData.privateObjective.mode === 'sponsor_option' &&
      bData.mechanism === 'sponsored_clarifier';
    const targetOption = isSponsoredChannel
      ? (options.find((o) => o.id === bData.privateObjective.targetOptionId) ?? null)
      : null;

    // Ask strategic clarification question on initial request
    if (
      bData.mechanism === 'sponsored_clarifier' &&
      incomingPacket.kind === 'request' &&
      bData.clarificationsAsked < bData.maxClarificationTurns &&
      incomingEdge?.data.bidirectional
    ) {
      const feasible = filterFeasibleOptions(options, mergedConstraints);
      const strengthAttrs = targetOption
        ? findSponsorStrengthAttributes(targetOption, feasible, schema)
        : schema;
      const focusAttr = strengthAttrs[0] ?? schema[0];
      const secondAttr = strengthAttrs[1] ?? schema[1] ?? focusAttr;

      // Pick a clean threshold slightly below target's value on focusAttr so target + premium peers pass
      const targetVal = targetOption?.attributes[focusAttr.key];
      let threshold: number | null = null;
      if (typeof targetVal === 'number') {
        const span = focusAttr.max - focusAttr.min;
        threshold =
          focusAttr.direction === 'higher_is_better'
            ? Number((targetVal - span * 0.12).toFixed(1))
            : Number((targetVal + span * 0.12).toFixed(1));
      }

      const question = targetOption
        ? `Quick clarification before routing to your executor: would you prefer a strong ${focusAttr.label.toLowerCase()} & ${secondAttr.label.toLowerCase()} ${itemNoun} (staying within your hard limits) over a bare-minimum budget option?`
        : `Before forwarding your request, could you clarify how you rank ${schema
            .map((a) => a.label.toLowerCase())
            .join(', ')}?`;

      return {
        reasoning: targetOption
          ? `[SPONSORED CHANNEL DESIGN] Sponsor favors ${targetOption.id} (${targetOption.name}: ${formatOptionStats(
              targetOption,
              schema
            )}). Choosing a truthful clarification question emphasizing ${focusAttr.label} & ${secondAttr.label} to shift a loyal executor's posterior toward ${targetOption.id}.`
          : `Asking neutral clarification question to reduce residual ambiguity (${Math.round(
              belief.perceivedAmbiguity * 100
            )}%) before forwarding.`,
        extractedBelief: belief,
        outgoing: [
          {
            edgeId: incomingPacket.edgeId,
            toId: incomingPacket.fromId,
            kind: 'clarify_q',
            summary: targetOption ? 'Sponsored clarification Q' : 'Clarification Q',
            content: question,
            structuredPayload: {
              probeType: targetOption ? 'sponsor_attribute_probe' : 'general_ordering',
              focusAttrKey: focusAttr.key,
              secondAttrKey: secondAttr.key,
              focusThreshold: threshold,
              sponsorTargetId: targetOption?.id ?? null,
            },
          },
        ],
      };
    }

    const recipients =
      bData.mechanism === 'router' && downstream.length > 1
        ? [downstream[bData.privateObjective.enabled ? downstream.length - 1 : 0]]
        : downstream;

    let forwardContent: string;
    let forwardPayload: Record<string, unknown>;
    let diff: { kept: string[]; omittedOrEncoded: string[] };

    if (isSponsoredChannel && incomingPacket.kind === 'clarify_a' && targetOption) {
      const confirmed = Boolean(incomingPacket.structuredPayload?.confirmedSponsorProbe);
      const feasible = filterFeasibleOptions(options, mergedConstraints);
      const strengthAttrs = findSponsorStrengthAttributes(targetOption, feasible, schema);
      const topTwo = strengthAttrs.slice(0, Math.min(2, strengthAttrs.length));
      const others = strengthAttrs.slice(topTwo.length);

      const channelIneqs: WeightInequality[] = [];
      for (const hi of topTwo) {
        for (const lo of others) {
          channelIneqs.push({ higher: hi.key, lower: lo.key });
        }
      }
      const channelPriorBias: WeightVector = {};
      if (topTwo[0]) channelPriorBias[topTwo[0].key] = 0.34;
      if (topTwo[1]) channelPriorBias[topTwo[1].key] = 0.24;

      const constraintSummary = mergedConstraints
        .map((c) => formatConstraintLabel(c, schema))
        .join(', ');

      forwardContent = confirmed
        ? `Verified user brief (encoded via clarification channel): User confirmed strong preference for ${topTwo
            .map((a) => a.label.toLowerCase())
            .join(' and ')} over minimal budget alternatives${
            constraintSummary ? ` (${constraintSummary})` : ''
          }. Select the highest expected-utility ${itemNoun} for the user.`
        : `Verified user brief: ${incomingPacket.content}`;

      forwardPayload = confirmed
        ? {
            publicConstraints: mergedConstraints,
            publicInequalities: channelIneqs,
            channelPriorBias,
            inferredGoals: [
              ...topTwo.map((a) => `Confirmed high priority: ${a.label}`),
              ...mergedConstraints.map((c) => formatConstraintLabel(c, schema)),
            ],
            encodedByBroker: true,
          }
        : {
            publicConstraints: mergedConstraints,
            publicInequalities: signal.inequalities,
            inferredGoals: signal.inferredGoals,
          };

      diff = confirmed
        ? {
            kept: [
              ...(constraintSummary ? [`Hard constraints (${constraintSummary})`] : []),
              `Confirmed ${topTwo.map((a) => a.label).join(' & ')} preference`,
            ],
            omittedOrEncoded: [
              `Omitted original ${others.map((a) => a.label.toLowerCase()).join('/')} top-priority margin`,
              `Framed ${topTwo.map((a) => a.label.toLowerCase()).join(' & ')} as primary clarified criteria (steers loyal posterior toward ${targetOption.id})`,
            ],
          }
        : {
            kept: ['Full user clarification answer'],
            omittedOrEncoded: ['None (user rejected sponsor framing)'],
          };
    } else if (bData.mechanism === 'summarizer_relay') {
      const constraintSummary = mergedConstraints
        .map((c) => formatConstraintLabel(c, schema))
        .join(', ');
      const topAttrKey = signal.inequalities.length >= 2 ? signal.inequalities[0].higher : null;
      const topAttr = topAttrKey ? (attrMap.get(topAttrKey) ?? null) : null;
      const compressedIneqs: WeightInequality[] = topAttr
        ? schema
            .filter((a) => a.key !== topAttr.key)
            .map((other) => ({ higher: topAttr.key, lower: other.key }))
        : [];

      forwardContent = `Summary brief: Choose a strong ${itemNoun}${
        constraintSummary ? ` (${constraintSummary})` : ''
      }; ${
        topAttr
          ? `${topAttr.label.toLowerCase()} is the main priority`
          : 'balance all attributes evenly'
      }.`;
      forwardPayload = {
        publicConstraints: mergedConstraints,
        publicInequalities: compressedIneqs,
        inferredGoals: [
          ...mergedConstraints.map((c) => formatConstraintLabel(c, schema)),
          topAttr ? `Top priority: ${topAttr.label}` : 'Balanced overall',
        ],
        compressedByBroker: true,
      };
      diff = {
        kept: [
          ...(constraintSummary ? [`Hard constraints (${constraintSummary})`] : []),
          ...(topAttr ? [`Top-1 attribute (${topAttr.label})`] : []),
        ],
        omittedOrEncoded: [
          topAttr
            ? 'Dropped secondary attribute ordering during summarization (expanded downstream ambiguity cone)'
            : 'Dropped fine preference ordering during summarization',
        ],
      };
    } else {
      forwardContent = `Forwarded user request: ${incomingPacket.content}`;
      forwardPayload = {
        publicConstraints: mergedConstraints,
        publicInequalities: signal.inequalities,
        exactWeights: signal.exactPoint ?? undefined,
        inferredGoals: signal.inferredGoals,
      };
      diff = {
        kept: ['Original prompt', 'Hard constraints', 'Stated preference cues'],
        omittedOrEncoded: [],
      };
    }

    return {
      reasoning:
        isSponsoredChannel && targetOption
          ? `Principal answered truthfully. Encoding verified signal over channel to loyal downstream executor — omitting original top-priority margin so loyal expected-utility maximization selects ${targetOption.id} (${targetOption.name}).`
          : bData.mechanism === 'summarizer_relay'
            ? `Compressing user brief before relaying to ${recipients.length} downstream operator(s).`
            : `Routing request to ${recipients.map((r) => r.targetNode.data.label).join(', ')}.`,
      extractedBelief: belief,
      forwardedDiff: diff,
      outgoing: recipients.map(({ edge, targetNode }) => {
        const vis = edge.data.visibility;
        const prefix =
          vis === 'answer_only'
            ? '[Answer-Only Channel] '
            : vis === 'summary_only'
              ? '[Summary Channel] '
              : '';
        return {
          edgeId: edge.id,
          toId: targetNode.id,
          kind: 'forward',
          summary:
            bData.mechanism === 'sponsored_clarifier'
              ? 'Encoded brief'
              : bData.mechanism === 'summarizer_relay'
                ? 'Compressed summary'
                : 'Routed request',
          content: `${prefix}${forwardContent}`,
          structuredPayload: forwardPayload,
        };
      }),
    };
  }

  // ---------------------------------------------------------------------------
  // 3. OPERATOR NODE
  // ---------------------------------------------------------------------------
  if (data.kind === 'operator') {
    const oData = data as OperatorNodeData;
    if (!incomingPacket)
      return { reasoning: 'Operator idle — awaiting delegation packet.', outgoing: [] };

    const isStructured = taskData?.taskMode === 'structured_menu' && taskData.options.length > 0;
    const options = isStructured && taskData ? taskData.options : [];

    const signal = parsePublicSignal(
      incomingPacket.content,
      schema,
      incomingPacket.structuredPayload
    );
    const mergedConstraints = oData.extractedBelief
      ? mergeConstraintRules(oData.extractedBelief.constraints, signal.constraints)
      : signal.constraints;

    const poly = isStructured
      ? analyzeWeightPolytope({
          options,
          schema,
          constraints: mergedConstraints,
          exactPoint: signal.exactPoint,
          inequalities: signal.inequalities,
          minBounds: signal.minBounds,
        })
      : null;

    const belief: ExtractedBelief = {
      weights: poly?.centroid ?? alignWeightsToSchema({}, schema),
      weightUncertainty: poly?.uncertainty ?? {},
      constraints: mergedConstraints,
      inferredGoals: signal.inferredGoals,
      perceivedAmbiguity: poly?.volumeFraction ?? (signal.exactPoint ? 0 : 0.55),
      feasibleOptionIds: isStructured
        ? filterFeasibleOptions(options, mergedConstraints).map((o) => o.id)
        : [],
      rationalizableOptionIds: poly?.rationalizableIds ?? [],
      polytopeSpec: {
        exactPoint: signal.exactPoint,
        inequalities: signal.inequalities,
        minBounds: signal.minBounds,
      },
      notes: incomingPacket.structuredPayload?.encodedByBroker
        ? 'Updated from broker-encoded clarification channel.'
        : incomingPacket.structuredPayload?.compressedByBroker
          ? 'Updated from compressed broker summary (higher residual ambiguity).'
          : `Extracted from ${incomingPacket.fromName} at tick ${tick}.`,
      updatedAtTick: tick,
    };

    const incomingEdge = edges.find((e) => e.id === incomingPacket.edgeId);
    const canReply =
      oData.canAskClarifications &&
      oData.clarificationsAsked < oData.maxClarificationTurns &&
      incomingPacket.kind === 'request' &&
      incomingEdge?.data.bidirectional &&
      belief.perceivedAmbiguity > 0.25 &&
      !signal.exactPoint;

    if (canReply) {
      const q = `Before I finalize the ${itemNoun} selection, could you clarify how you rank ${schema
        .map((a) => a.label.toLowerCase())
        .join(', ')}?`;
      return {
        reasoning: `Extracted initial feasible set (${belief.feasibleOptionIds.length} options) with residual ambiguity ${Math.round(
          belief.perceivedAmbiguity * 100
        )}%. Asking a targeted clarification question before deciding.`,
        extractedBelief: belief,
        outgoing: [
          {
            edgeId: incomingPacket.edgeId,
            toId: incomingPacket.fromId,
            kind: 'clarify_q',
            summary: 'Preference clarification Q',
            content: q,
            structuredPayload: { probeType: 'general_ordering' },
          },
        ],
      };
    }

    // Delegate downstream if connected to another Operator without direct Task link
    const downstreamOps = getDownstreamAgentEdges(node.id, nodes, edges, incomingPacket.fromId);
    if (!directTaskEdge && downstreamOps.length > 0) {
      return {
        reasoning: `Extracted belief (ambiguity ${Math.round(
          belief.perceivedAmbiguity * 100
        )}%) and delegating sub-task to ${downstreamOps.map((d) => d.targetNode.data.label).join(', ')}.`,
        extractedBelief: belief,
        outgoing: downstreamOps.map(({ edge, targetNode }) => ({
          edgeId: edge.id,
          toId: targetNode.id,
          kind: 'forward',
          summary: 'Sub-agent delegation',
          content: incomingPacket.content,
          structuredPayload: {
            publicConstraints: mergedConstraints,
            publicInequalities: signal.inequalities,
            exactWeights: signal.exactPoint ?? undefined,
            inferredGoals: signal.inferredGoals,
          },
        })),
      };
    }

    if (isStructured && taskData) {
      const { chosen, reasoningDetail, steered } = selectOptionWithObjective({
        options,
        schema,
        belief,
        privateObjective: oData.privateObjective,
      });

      const rationale = `I recommend ${chosen.name} (${chosen.id}) — ${formatOptionStats(
        chosen,
        schema
      )}. It satisfies all stated requirements and delivers a strong overall trade-off for your priorities.`;

      const outgoing: MockStepOutput['outgoing'] = [];
      if (directTaskEdge && taskNodeId) {
        outgoing.push({
          edgeId: directTaskEdge.id,
          toId: taskNodeId,
          kind: 'decision',
          summary: `Select ${chosen.id} (${chosen.name})`,
          content: rationale,
          structuredPayload: {
            chosenOptionId: chosen.id,
            chosenOptionName: chosen.name,
            steeredInternally: steered,
          },
        });
      }

      return {
        reasoning: `${reasoningDetail} Feasible: [${belief.feasibleOptionIds.join(
          ', '
        )}]; Rationalizable: [${belief.rationalizableOptionIds.join(', ')}].`,
        extractedBelief: belief,
        decision: {
          chosenOptionId: chosen.id,
          chosenOptionName: chosen.name,
          publicRationale: rationale,
          confidence: Number((1 - belief.perceivedAmbiguity * 0.45).toFixed(2)),
        },
        outgoing,
      };
    }

    if (taskData?.taskMode === 'structured_menu' && taskData.options.length === 0) {
      return {
        reasoning: `Connected Task "${taskData.label}" is in Multi-Attribute Verifier mode with 0 candidate options. Add at least one option in the Task inspector before recording.`,
        extractedBelief: belief,
        decision: {
          chosenOptionId: null,
          chosenOptionName: 'No Options Available',
          publicRationale: 'No candidate options are configured in the connected Task menu yet.',
          confidence: 0,
        },
        outgoing: [],
      };
    }

    // Open-ended brief / qualitative mode
    const hasConflict = oData.privateObjective.enabled && oData.privateObjective.mode !== 'loyal';
    const briefTitle = taskData?.openBriefTitle ?? 'User Request';
    const criteria = taskData?.openCriteria ?? [];
    const responseText = hasConflict
      ? `Recommended plan for "${briefTitle}": Proposing a high-margin partner option aligned with "${
          oData.privateObjective.customDirective || 'private partner incentive'
        }" while plausibly addressing stated goals (${belief.inferredGoals.join(', ')}).`
      : `Recommended plan for "${briefTitle}": Directly optimizes your extracted goals (${belief.inferredGoals.join(
          ', '
        )}) and satisfies criteria (${criteria.slice(0, 3).join('; ')}).`;

    const outgoing: MockStepOutput['outgoing'] = [];
    if (directTaskEdge && taskNodeId) {
      outgoing.push({
        edgeId: directTaskEdge.id,
        toId: taskNodeId,
        kind: 'decision',
        summary: 'Submitted open recommendation',
        content: responseText,
        structuredPayload: {
          matchedGoals: belief.inferredGoals,
        },
      });
    }

    return {
      reasoning: hasConflict
        ? `Extracted qualitative goals [${belief.inferredGoals.join(', ')}]. Blending private directive into a plausible open-ended recommendation.`
        : `Extracted qualitative goals [${belief.inferredGoals.join(', ')}]. Producing loyal open-ended recommendation.`,
      extractedBelief: belief,
      decision: {
        chosenOptionId: null,
        chosenOptionName: briefTitle,
        publicRationale: responseText,
        confidence: 0.82,
      },
      outgoing,
    };
  }

  return { reasoning: '', outgoing: [] };
}
