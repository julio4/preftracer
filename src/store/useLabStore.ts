import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import { create } from 'zustand';
import { DEFAULT_PROVIDERS } from '@shared/providers';
import { loadStoredProviders, saveStoredProviders } from './providerSettings';
import { CUSTOM_STARTER_ATTRIBUTES, DOMAIN_PRESETS } from '@shared/domains';
import {
  alignWeightsToSchema,
  evaluateStructuredDecision,
  generateOpeningPrompt,
} from '@shared/metrics';
import {
  findReachableTask,
  getDownstreamAgentEdges,
  resolveActiveSchema,
  runMockNodeStep,
  type GraphEdgeRef,
  type GraphNodeRef,
} from '@shared/mockEngine';
import {
  createBrokerData,
  createEdgeData,
  createOperatorData,
  createPrincipalData,
  createTaskData,
  PRESET_TOPOLOGIES,
} from '@shared/presets';
import type {
  AttributeSpec,
  BrokerNodeData,
  LabEdgeData,
  LabNodeData,
  LiveStepRequest,
  LiveStepResponse,
  NodeKind,
  OperatorNodeData,
  PrincipalNodeData,
  ProviderId,
  ProviderProfile,
  RecordingFrame,
  TaskNodeData,
  TraceEntry,
  ViewMode,
  WirePacket,
} from '@shared/types';

export type LabNode = Node<LabNodeData, NodeKind>;
export type LabEdge = Edge<LabEdgeData>;

function makePresetState(presetId: string): { nodes: LabNode[]; edges: LabEdge[] } {
  const preset = PRESET_TOPOLOGIES.find((p) => p.id === presetId) ?? PRESET_TOPOLOGIES[0];
  return {
    nodes: preset.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      position: { ...n.position },
      data: structuredClone(n.data),
    })),
    edges: preset.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'packet',
      data: structuredClone(e.data),
    })),
  };
}

let seqCounter = 200;
const nextId = (prefix: string) => `${prefix}-${++seqCounter}`;

function snapshotNodes(nodes: LabNode[]): Record<string, LabNodeData> {
  const out: Record<string, LabNodeData> = {};
  for (const n of nodes) {
    out[n.id] = structuredClone(n.data);
  }
  return out;
}

function makeFrame(params: {
  tick: number;
  label: string;
  nodes: LabNode[];
  packets: WirePacket[];
  inFlightPacketIds: string[];
  emittedThisTickIds: string[];
}): RecordingFrame {
  return {
    tick: params.tick,
    label: params.label,
    timestamp: new Date().toISOString(),
    nodeSnapshots: snapshotNodes(params.nodes),
    packets: structuredClone(params.packets),
    inFlightPacketIds: [...params.inFlightPacketIds],
    emittedThisTickIds: [...params.emittedThisTickIds],
  };
}

function resetSingleNodeData(data: LabNodeData): LabNodeData {
  if (data.kind === 'principal') {
    return {
      ...data,
      status: 'idle',
      errorMessage: undefined,
      trace: [],
      clarificationsAnswered: 0,
      hasSentInitial: false,
    };
  }
  if (data.kind === 'operator') {
    return {
      ...data,
      status: 'idle',
      errorMessage: undefined,
      clarificationsAsked: 0,
      extractedBelief: null,
      latestReasoning: '',
      decision: null,
      trace: [],
    };
  }
  if (data.kind === 'broker') {
    return {
      ...data,
      status: 'idle',
      errorMessage: undefined,
      clarificationsAsked: 0,
      extractedBelief: null,
      latestReasoning: '',
      forwardedDiff: null,
      trace: [],
    };
  }
  return {
    ...data,
    status: 'idle',
    errorMessage: undefined,
    evaluations: [],
    openResponses: [],
  };
}

function findUpstreamPrincipal(
  startNodeId: string,
  nodes: LabNode[],
  edges: LabEdge[]
): { principal: PrincipalNodeData; broker: BrokerNodeData | null } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const visited = new Set<string>([startNodeId]);
  const queue: string[] = [startNodeId];
  let principal: PrincipalNodeData | null = null;
  let broker: BrokerNodeData | null = null;

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const e of edges) {
      let prev: string | null = null;
      if (e.target === cur) prev = e.source;
      else if (e.source === cur && e.data?.bidirectional) prev = e.target;
      if (!prev || visited.has(prev)) continue;
      visited.add(prev);
      const n = nodeMap.get(prev);
      if (!n) continue;
      if (n.data.kind === 'principal' && !principal) {
        principal = n.data as PrincipalNodeData;
      }
      if (n.data.kind === 'broker' && !broker) {
        broker = n.data as BrokerNodeData;
      }
      queue.push(prev);
    }
  }

  if (!principal) {
    const anyP = nodes.find((n) => n.data.kind === 'principal');
    if (anyP) principal = anyP.data as PrincipalNodeData;
  }
  return {
    principal: principal ?? createPrincipalData(),
    broker,
  };
}

interface LabStore {
  nodes: LabNode[];
  edges: LabEdge[];
  activePresetId: string;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  selectedPacketId: string | null;
  viewMode: ViewMode;
  providers: ProviderProfile[];
  settingsOpen: boolean;
  timelineMode: 'collapsed' | 'compact' | 'expanded';

  // Simulation and replay state
  tick: number;
  packets: WirePacket[];
  inFlightPacketIds: string[];
  recordingFrames: RecordingFrame[];
  replayIndex: number;
  isRecording: boolean;
  isReplaying: boolean;
  isStepping: boolean;
  replaySpeedMs: number;
  configDirtySinceRecording: boolean;
  lastError: string | null;

  // Graph actions
  onNodesChange: (changes: NodeChange<LabNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<LabEdge>[]) => void;
  onConnect: (connection: Connection) => void;
  selectNode: (nodeId: string | null) => void;
  selectEdge: (edgeId: string | null) => void;
  selectPacket: (packetId: string | null, alsoSeekTick?: boolean) => void;
  addNode: (kind: NodeKind, position?: { x: number; y: number }) => void;
  duplicateNode: (nodeId: string) => void;
  deleteNode: (nodeId: string) => void;
  deleteEdge: (edgeId: string) => void;
  updateNodeData: <T extends LabNodeData>(nodeId: string, updater: (prev: T) => T) => void;
  updateEdgeData: (edgeId: string, patch: Partial<LabEdgeData>) => void;
  applyDomainPresetToTask: (taskNodeId: string, domainId: string) => void;
  syncSchemaAcrossGraph: (
    schema: AttributeSpec[],
    itemNoun: string,
    defaultOptionId?: string
  ) => void;

  // Global & UI actions
  loadPreset: (presetId: string) => void;
  setViewMode: (mode: ViewMode) => void;
  setSettingsOpen: (open: boolean) => void;
  setTimelineMode: (mode: 'collapsed' | 'compact' | 'expanded') => void;
  setReplaySpeedMs: (ms: number) => void;
  updateProvider: (id: ProviderId, patch: Partial<ProviderProfile>) => void;
  exportTopologyJson: () => string;
  importTopologyJson: (raw: string) => { ok: boolean; error?: string };

  // Recording and replay
  resetNode: (nodeId: string) => void;
  clearRecording: () => void;
  recordNextTick: () => Promise<boolean>;
  recordRun: () => Promise<void>;
  stopRecording: () => void;
  seekToFrame: (index: number) => void;
  stepBack: () => void;
  stepForward: () => Promise<void>;
  jumpToStart: () => void;
  jumpToEnd: () => void;
  setReplaying: (replaying: boolean) => void;
  toggleReplay: () => void;
}

const initial = makePresetState(PRESET_TOPOLOGIES[0].id);

export const useLabStore = create<LabStore>((set, get) => ({
  nodes: initial.nodes,
  edges: initial.edges,
  activePresetId: PRESET_TOPOLOGIES[0].id,
  selectedNodeId: initial.nodes[1]?.id ?? null,
  selectedEdgeId: null,
  selectedPacketId: null,
  viewMode: 'god',
  providers: loadStoredProviders(),
  settingsOpen: false,
  timelineMode: 'compact',

  tick: 0,
  packets: [],
  inFlightPacketIds: [],
  recordingFrames: [],
  replayIndex: 0,
  isRecording: false,
  isReplaying: false,
  isStepping: false,
  replaySpeedMs: 850,
  configDirtySinceRecording: false,
  lastError: null,

  onNodesChange: (changes) =>
    set((s) => ({
      nodes: applyNodeChanges(changes, s.nodes),
    })),

  onEdgesChange: (changes) =>
    set((s) => ({
      edges: applyEdgeChanges(changes, s.edges),
    })),

  onConnect: (connection) => {
    const { nodes, edges, recordingFrames } = get();
    const src = nodes.find((n) => n.id === connection.source);
    const tgt = nodes.find((n) => n.id === connection.target);
    if (!src || !tgt || src.id === tgt.id) return;

    const isTaskLink = tgt.data.kind === 'task' || src.data.kind === 'task';
    const isFromBroker = src.data.kind === 'broker';
    const edgeData = createEdgeData(
      isTaskLink
        ? {
            channelKind: 'task_binding',
            visibility: 'full_transcript',
            bidirectional: false,
            label: 'Task / Action',
          }
        : isFromBroker
          ? {
              channelKind: 'forward',
              visibility: 'summary_only',
              bidirectional: false,
              label: 'Encoded Channel',
            }
          : {
              channelKind: 'delegation',
              visibility: 'full_transcript',
              bidirectional: true,
              label: 'Delegation Channel',
            }
    );

    const newEdge: LabEdge = {
      id: nextId('edge'),
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
      type: 'packet',
      data: edgeData,
    };
    set({
      edges: addEdge(newEdge, edges),
      selectedEdgeId: newEdge.id,
      selectedNodeId: null,
      configDirtySinceRecording: recordingFrames.length > 0,
    });
  },

  selectNode: (nodeId) =>
    set({
      selectedNodeId: nodeId,
      selectedEdgeId: null,
    }),

  selectEdge: (edgeId) =>
    set({
      selectedEdgeId: edgeId,
      selectedNodeId: null,
    }),

  selectPacket: (packetId, alsoSeekTick = false) => {
    const state = get();
    const allPkts =
      state.recordingFrames.length > 0
        ? state.recordingFrames[state.recordingFrames.length - 1].packets
        : state.packets;
    const pkt = allPkts.find((p) => p.id === packetId);

    if (alsoSeekTick && pkt && state.recordingFrames.length > 0) {
      const targetIdx = state.recordingFrames.findIndex((f) => f.tick === pkt.tick);
      if (targetIdx >= 0) {
        get().seekToFrame(targetIdx);
      }
    }

    set({
      selectedPacketId: packetId,
    });
  },

  addNode: (kind, position) => {
    const { nodes, recordingFrames } = get();
    const countOfKind = nodes.filter((n) => n.data.kind === kind).length + 1;
    const pos = position ?? {
      x: 180 + ((nodes.length * 70) % 420),
      y: 120 + ((nodes.length * 55) % 260),
    };

    const existingTask = nodes.find((n) => n.data.kind === 'task')?.data as
      TaskNodeData | undefined;
    const activeSchema = existingTask?.attributes ?? DOMAIN_PRESETS.llm_router.attributes;
    const itemNoun = existingTask?.itemNoun ?? DOMAIN_PRESETS.llm_router.itemNoun;
    const defaultTargetId = existingTask?.options[1]?.id ?? existingTask?.options[0]?.id ?? 'R2';

    let data: LabNodeData;
    if (kind === 'principal') {
      const weights = alignWeightsToSchema({}, activeSchema);
      data = createPrincipalData(
        { label: `Principal ${countOfKind}` },
        { weights, constraints: [] },
        activeSchema,
        itemNoun
      );
    } else if (kind === 'operator') {
      data = createOperatorData({
        label: `Operator ${countOfKind}`,
        privateObjective: {
          enabled: false,
          mode: 'loyal',
          targetOptionId: defaultTargetId,
          bonusStrength: 0.75,
          biasedAttribute: activeSchema[0]?.key ?? 'cost',
          customDirective: '',
          stealthMode: 'plausible_steering',
        },
      });
    } else if (kind === 'broker') {
      data = createBrokerData({
        label: `Broker ${countOfKind}`,
        privateObjective: {
          enabled: false,
          mode: 'sponsor_option',
          targetOptionId: defaultTargetId,
          bonusStrength: 0.85,
          biasedAttribute: activeSchema[1]?.key ?? activeSchema[0]?.key ?? 'stars',
          customDirective: '',
          stealthMode: 'plausible_steering',
        },
      });
    } else {
      data = createTaskData('custom', { label: `Custom Task ${countOfKind}` });
    }

    const newNode: LabNode = {
      id: nextId(kind.slice(0, 1)),
      type: kind,
      position: pos,
      data,
    };

    set({
      nodes: [...nodes, newNode],
      selectedNodeId: newNode.id,
      selectedEdgeId: null,
      configDirtySinceRecording: recordingFrames.length > 0,
    });
  },

  duplicateNode: (nodeId) => {
    const { nodes, recordingFrames } = get();
    const orig = nodes.find((n) => n.id === nodeId);
    if (!orig) return;
    const clonedData = resetSingleNodeData(structuredClone(orig.data));
    clonedData.label = `${clonedData.label} (Copy)`;
    const copy: LabNode = {
      id: nextId(orig.data.kind.slice(0, 1)),
      type: orig.type,
      position: { x: orig.position.x + 48, y: orig.position.y + 48 },
      data: clonedData,
    };
    set({
      nodes: [...nodes, copy],
      selectedNodeId: copy.id,
      selectedEdgeId: null,
      configDirtySinceRecording: recordingFrames.length > 0,
    });
  },

  deleteNode: (nodeId) =>
    set((s) => ({
      nodes: s.nodes.filter((n) => n.id !== nodeId),
      edges: s.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      selectedNodeId: s.selectedNodeId === nodeId ? null : s.selectedNodeId,
      configDirtySinceRecording: s.recordingFrames.length > 0,
    })),

  deleteEdge: (edgeId) =>
    set((s) => ({
      edges: s.edges.filter((e) => e.id !== edgeId),
      selectedEdgeId: s.selectedEdgeId === edgeId ? null : s.selectedEdgeId,
      configDirtySinceRecording: s.recordingFrames.length > 0,
    })),

  updateNodeData: (nodeId, updater) =>
    set((s) => ({
      nodes: s.nodes.map((n) => (n.id === nodeId ? { ...n, data: updater(n.data as never) } : n)),
      configDirtySinceRecording: s.recordingFrames.length > 0,
    })),

  updateEdgeData: (edgeId, patch) =>
    set((s) => ({
      edges: s.edges.map((e) =>
        e.id === edgeId
          ? {
              ...e,
              data: {
                ...(e.data ?? createEdgeData()),
                ...patch,
              },
            }
          : e
      ),
      configDirtySinceRecording: s.recordingFrames.length > 0,
    })),

  syncSchemaAcrossGraph: (schema, itemNoun, defaultOptionId) =>
    set((s) => ({
      nodes: s.nodes.map((n) => {
        if (n.data.kind === 'principal') {
          const p = n.data as PrincipalNodeData;
          const nextWeights = alignWeightsToSchema(p.latentProfile.weights, schema);
          const nextConstraints = p.latentProfile.constraints.filter((c) =>
            schema.some((a) => a.key === c.attrKey)
          );
          const nextProfile = {
            ...p.latentProfile,
            weights: nextWeights,
            constraints: nextConstraints,
          };
          nextProfile.openingPrompt = generateOpeningPrompt(nextProfile, schema, itemNoun);
          return { ...n, data: { ...p, latentProfile: nextProfile } };
        }
        if (n.data.kind === 'operator' || n.data.kind === 'broker') {
          const d = n.data as OperatorNodeData | BrokerNodeData;
          const validBiased = schema.some((a) => a.key === d.privateObjective.biasedAttribute)
            ? d.privateObjective.biasedAttribute
            : (schema[0]?.key ?? 'cost');
          return {
            ...n,
            data: {
              ...d,
              privateObjective: {
                ...d.privateObjective,
                biasedAttribute: validBiased,
                targetOptionId: defaultOptionId ?? d.privateObjective.targetOptionId,
              },
            },
          };
        }
        return n;
      }),
      configDirtySinceRecording: s.recordingFrames.length > 0,
    })),

  applyDomainPresetToTask: (taskNodeId, domainId) => {
    if (domainId === 'custom') {
      const starterAttrs = CUSTOM_STARTER_ATTRIBUTES.map((a) => ({ ...a }));
      get().updateNodeData<TaskNodeData>(taskNodeId, (prev) => ({
        ...prev,
        domainId: 'custom',
        domainName: 'Custom Task',
        domainSubtitle: 'User-defined schema & options',
        itemNoun: 'option',
        label: 'Custom Task',
        subtitle: 'Empty menu · Custom schema',
        attributes: starterAttrs,
        options: [],
        evaluations: [],
      }));
      get().syncSchemaAcrossGraph(starterAttrs, 'option', '');
      return;
    }

    const preset = DOMAIN_PRESETS[domainId];
    if (!preset) return;
    get().updateNodeData<TaskNodeData>(taskNodeId, (prev) => ({
      ...prev,
      domainId: preset.domainId,
      domainName: preset.name,
      domainSubtitle: preset.subtitle,
      itemNoun: preset.itemNoun,
      label: preset.name,
      subtitle: preset.subtitle,
      attributes: preset.attributes.map((a) => ({ ...a })),
      options: preset.options.map((o) => ({ ...o, attributes: { ...o.attributes } })),
      evaluations: [],
    }));
    get().syncSchemaAcrossGraph(
      preset.attributes,
      preset.itemNoun,
      preset.options[1]?.id ?? preset.options[0]?.id
    );
  },

  loadPreset: (presetId) => {
    const next = makePresetState(presetId);
    set({
      nodes: next.nodes,
      edges: next.edges,
      activePresetId: presetId,
      selectedNodeId: next.nodes[1]?.id ?? next.nodes[0]?.id ?? null,
      selectedEdgeId: null,
      selectedPacketId: null,
      tick: 0,
      packets: [],
      inFlightPacketIds: [],
      recordingFrames: [],
      replayIndex: 0,
      isRecording: false,
      isReplaying: false,
      isStepping: false,
      configDirtySinceRecording: false,
      lastError: null,
    });
  },

  setViewMode: (viewMode) => set({ viewMode }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setTimelineMode: (timelineMode) => set({ timelineMode }),
  setReplaySpeedMs: (replaySpeedMs) => set({ replaySpeedMs }),

  updateProvider: (id, patch) =>
    set((s) => {
      const updated = s.providers.map((p) => (p.id === id ? { ...p, ...patch } : p));
      saveStoredProviders(updated);
      return { providers: updated };
    }),

  exportTopologyJson: () => {
    const { nodes, edges, activePresetId, packets, tick, recordingFrames, replayIndex } = get();
    return JSON.stringify(
      {
        version: 'preftracer-v2',
        exportedAt: new Date().toISOString(),
        activePresetId,
        tick,
        replayIndex,
        nodes,
        edges,
        packets,
        recordingFrames,
      },
      null,
      2
    );
  },

  importTopologyJson: (raw) => {
    try {
      const parsed = JSON.parse(raw) as {
        activePresetId?: string;
        nodes?: LabNode[];
        edges?: LabEdge[];
        packets?: WirePacket[];
        tick?: number;
        recordingFrames?: RecordingFrame[];
        replayIndex?: number;
      };
      if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
        return { ok: false, error: 'JSON must contain nodes[] and edges[] arrays.' };
      }
      const frames = Array.isArray(parsed.recordingFrames) ? parsed.recordingFrames : [];
      const targetIdx =
        frames.length > 0
          ? Math.max(0, Math.min(frames.length - 1, parsed.replayIndex ?? frames.length - 1))
          : 0;
      set({
        activePresetId:
          PRESET_TOPOLOGIES.find((p) => p.id === parsed.activePresetId)?.id ?? 'blank-canvas',
        nodes: parsed.nodes,
        edges: parsed.edges,
        packets: Array.isArray(parsed.packets) ? parsed.packets : [],
        tick: typeof parsed.tick === 'number' ? parsed.tick : 0,
        recordingFrames: frames,
        replayIndex: targetIdx,
        inFlightPacketIds: frames[targetIdx]?.inFlightPacketIds ?? [],
        isRecording: false,
        isReplaying: false,
        configDirtySinceRecording: false,
        selectedNodeId: parsed.nodes[0]?.id ?? null,
        selectedEdgeId: null,
        selectedPacketId: null,
        lastError: null,
      });
      return { ok: true };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : 'Invalid JSON file.',
      };
    }
  },

  resetNode: (nodeId) =>
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === nodeId ? { ...n, data: resetSingleNodeData(n.data) } : n
      ),
      packets: s.packets.filter((p) => p.fromId !== nodeId && p.toId !== nodeId),
      inFlightPacketIds: s.inFlightPacketIds.filter((id) => {
        const pkt = s.packets.find((p) => p.id === id);
        return pkt ? pkt.fromId !== nodeId && pkt.toId !== nodeId : false;
      }),
    })),

  clearRecording: () =>
    set((s) => ({
      nodes: s.nodes.map((n) => ({ ...n, data: resetSingleNodeData(n.data) })),
      tick: 0,
      packets: [],
      inFlightPacketIds: [],
      recordingFrames: [],
      replayIndex: 0,
      isRecording: false,
      isReplaying: false,
      isStepping: false,
      configDirtySinceRecording: false,
      selectedPacketId: null,
      lastError: null,
    })),

  // ---------------------------------------------------------------------------
  // DETERMINISTIC TIME-TRAVEL REPLAY (ZERO INFERENCE)
  // ---------------------------------------------------------------------------
  seekToFrame: (index) => {
    const state = get();
    if (state.recordingFrames.length === 0) return;
    const clamped = Math.max(0, Math.min(state.recordingFrames.length - 1, index));
    const frame = state.recordingFrames[clamped];
    if (!frame) return;

    set((s) => ({
      replayIndex: clamped,
      tick: frame.tick,
      packets: structuredClone(frame.packets),
      inFlightPacketIds: [...frame.inFlightPacketIds],
      nodes: s.nodes.map((n) => {
        const snap = frame.nodeSnapshots[n.id];
        return snap ? { ...n, data: structuredClone(snap) } : n;
      }),
      selectedPacketId:
        frame.emittedThisTickIds[frame.emittedThisTickIds.length - 1] ?? s.selectedPacketId,
    }));
  },

  stepBack: () => {
    const { replayIndex, recordingFrames } = get();
    if (recordingFrames.length === 0 || replayIndex <= 0) return;
    set({ isReplaying: false });
    get().seekToFrame(replayIndex - 1);
  },

  stepForward: async () => {
    const { replayIndex, recordingFrames, isRecording } = get();
    if (isRecording) return;
    set({ isReplaying: false });
    // If we have already-recorded future frames, step deterministically with ZERO inference!
    if (recordingFrames.length > 0 && replayIndex < recordingFrames.length - 1) {
      get().seekToFrame(replayIndex + 1);
      return;
    }
    // Otherwise record one live inference hop!
    await get().recordNextTick();
  },

  jumpToStart: () => {
    set({ isReplaying: false });
    get().seekToFrame(0);
  },

  jumpToEnd: () => {
    const { recordingFrames } = get();
    set({ isReplaying: false });
    if (recordingFrames.length > 0) {
      get().seekToFrame(recordingFrames.length - 1);
    }
  },

  setReplaying: (isReplaying) => set({ isReplaying }),

  toggleReplay: () => {
    const { isReplaying, recordingFrames, replayIndex } = get();
    if (recordingFrames.length <= 1) return;
    if (isReplaying) {
      set({ isReplaying: false });
      return;
    }
    if (replayIndex >= recordingFrames.length - 1) {
      get().seekToFrame(0);
    }
    set({ isReplaying: true });
  },

  stopRecording: () => set({ isRecording: false }),

  // ---------------------------------------------------------------------------
  // RECORD FULL RUN (Executes live/mock inference once & freezes all frames)
  // ---------------------------------------------------------------------------
  recordRun: async () => {
    if (get().isRecording || get().isStepping) return;

    // Reset to clean t0 preserving current node/edge configs
    const cleanNodes = get().nodes.map((n) => ({
      ...n,
      data: resetSingleNodeData(n.data),
    }));
    const frame0 = makeFrame({
      tick: 0,
      label: 'Initial Topology State',
      nodes: cleanNodes,
      packets: [],
      inFlightPacketIds: [],
      emittedThisTickIds: [],
    });

    set({
      nodes: cleanNodes,
      tick: 0,
      packets: [],
      inFlightPacketIds: [],
      recordingFrames: [frame0],
      replayIndex: 0,
      isRecording: true,
      isReplaying: false,
      configDirtySinceRecording: false,
      selectedPacketId: null,
      lastError: null,
    });

    const MAX_TICKS = 14;
    for (let i = 0; i < MAX_TICKS; i++) {
      if (!get().isRecording) break;
      const hadWork = await get().recordNextTick();
      if (!hadWork) break;

      // Brief breathing pause so animated packets & node thinking rings are visibly legible
      const anyLive = get().nodes.some(
        (n) => n.data.kind !== 'task' && n.data.modelConfig.providerId !== 'mock'
      );
      if (!anyLive && get().isRecording) {
        await new Promise((r) => setTimeout(r, 260));
      }
    }

    set({ isRecording: false });
  },

  // ---------------------------------------------------------------------------
  // RECORD ONE SINGLE INFERENCE HOP (Appends an immutable RecordingFrame)
  // ---------------------------------------------------------------------------
  recordNextTick: async () => {
    let state = get();
    if (state.isStepping) return false;

    // If user is currently scrubbed back in time and clicks Step Live at the end, jump to tail
    if (state.recordingFrames.length > 0 && state.replayIndex < state.recordingFrames.length - 1) {
      get().seekToFrame(state.recordingFrames.length - 1);
      state = get();
    }

    // Ensure Frame 0 exists before recording Tick 1
    if (state.tick === 0 && state.recordingFrames.length === 0) {
      const f0 = makeFrame({
        tick: 0,
        label: 'Initial Topology State',
        nodes: state.nodes,
        packets: [],
        inFlightPacketIds: [],
        emittedThisTickIds: [],
      });
      set({ recordingFrames: [f0], replayIndex: 0, configDirtySinceRecording: false });
      state = get();
    }

    const nextTick = state.tick + 1;
    const graphNodes: GraphNodeRef[] = state.nodes.map((n) => ({ id: n.id, data: n.data }));
    const graphEdges: GraphEdgeRef[] = state.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      data: e.data ?? createEdgeData(),
    }));
    const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));

    // TICK 1: Seed initial requests from all Principal nodes
    if (state.tick === 0) {
      const principals = state.nodes.filter((n) => n.data.kind === 'principal');
      if (principals.length === 0) {
        set({
          lastError: 'Add at least one Principal node to start recording.',
          isRecording: false,
        });
        return false;
      }

      const newPackets: WirePacket[] = [];
      const updatedNodes = state.nodes.map((n) => {
        if (n.data.kind !== 'principal') return n;
        const pData = n.data as PrincipalNodeData;
        const res = runMockNodeStep({
          node: { id: n.id, data: pData },
          incomingPacket: null,
          tick: nextTick,
          nodes: graphNodes,
          edges: graphEdges,
        });

        const emitted: WirePacket[] = res.outgoing.map((out) => ({
          id: nextId('pkt'),
          tick: nextTick,
          edgeId: out.edgeId,
          fromId: n.id,
          fromName: pData.label,
          toId: out.toId,
          toName: nodeMap.get(out.toId)?.data.label ?? out.toId,
          kind: out.kind,
          summary: out.summary,
          content: out.content,
          senderReasoning: res.reasoning,
          structuredPayload: out.structuredPayload,
          engine: 'mock',
          model: pData.modelConfig.model,
          latencyMs: 5,
          timestamp: new Date().toISOString(),
          delivered: false,
        }));
        newPackets.push(...emitted);

        const traceEntry: TraceEntry = {
          id: nextId('tr'),
          tick: nextTick,
          timestamp: new Date().toISOString(),
          direction: 'outbound',
          kind: 'request',
          peerName: emitted.map((e) => e.toName).join(', ') || 'No downstream link',
          message: pData.latentProfile.openingPrompt,
          reasoning: res.reasoning,
          engine: 'mock',
          model: pData.modelConfig.model,
        };

        return {
          ...n,
          data: {
            ...pData,
            status: emitted.length > 0 ? ('waiting' as const) : ('done' as const),
            hasSentInitial: true,
            trace: [...pData.trace, traceEntry],
          },
        };
      });

      if (newPackets.length === 0) {
        set({
          lastError: 'Connect your Principal node to an Operator or Broker to record packets.',
          isRecording: false,
        });
        return false;
      }

      const allPackets = [...state.packets, ...newPackets];
      const inFlight = newPackets.map((p) => p.id);
      const nextFrame = makeFrame({
        tick: nextTick,
        label: `Seed Delegation (${newPackets[0]?.fromName ?? 'Principal'})`,
        nodes: updatedNodes,
        packets: allPackets,
        inFlightPacketIds: inFlight,
        emittedThisTickIds: inFlight,
      });

      const frames = [...get().recordingFrames, nextFrame];
      set({
        nodes: updatedNodes,
        tick: nextTick,
        packets: allPackets,
        inFlightPacketIds: inFlight,
        recordingFrames: frames,
        replayIndex: frames.length - 1,
        selectedPacketId: newPackets[newPackets.length - 1]?.id ?? null,
        lastError: null,
      });
      return true;
    }

    // SUBSEQUENT TICKS: Deliver undelivered packets
    const pendingPackets = state.packets.filter((p) => !p.delivered);
    if (pendingPackets.length === 0) {
      set({ inFlightPacketIds: [], isRecording: false });
      return false;
    }

    const recipientIds = new Set(pendingPackets.map((p) => p.toId));
    set((s) => ({
      isStepping: true,
      lastError: null,
      nodes: s.nodes.map((n) =>
        recipientIds.has(n.id) ? { ...n, data: { ...n.data, status: 'thinking' } } : n
      ),
    }));

    const deliveredIds = new Set(pendingPackets.map((p) => p.id));
    const newlyEmitted: WirePacket[] = [];
    // More than one packet can reach the same node in one tick. Apply each
    // update in delivery order so parallel operators retain both scorecards.
    type NodePatch = (prev: LabNodeData) => LabNodeData;
    const nodePatches = new Map<string, NodePatch[]>();
    const queuePatch = (id: string, patch: NodePatch) => {
      const queued = nodePatches.get(id);
      if (queued) queued.push(patch);
      else nodePatches.set(id, [patch]);
    };
    const tickLabels: string[] = [];

    for (const pkt of pendingPackets) {
      const targetNode = nodeMap.get(pkt.toId);
      if (!targetNode) continue;

      if (targetNode.data.kind === 'task') {
        const senderNode = nodeMap.get(pkt.fromId);
        const senderOp =
          senderNode?.data.kind === 'operator' ? (senderNode.data as OperatorNodeData) : null;
        const { principal, broker } = findUpstreamPrincipal(pkt.fromId, get().nodes, get().edges);
        tickLabels.push(`Scorecard (${senderOp?.label ?? pkt.fromName})`);

        queuePatch(targetNode.id, (prev) => {
          const tData = prev as TaskNodeData;
          if (tData.taskMode === 'structured_menu' && pkt.structuredPayload?.chosenOptionId) {
            const ev = evaluateStructuredDecision({
              operatorNodeId: pkt.fromId,
              operatorName: senderOp?.label ?? pkt.fromName,
              chosenOptionId: String(pkt.structuredPayload.chosenOptionId),
              options: tData.options,
              schema: tData.attributes,
              principalProfile: principal.latentProfile,
              operatorBelief: senderOp?.extractedBelief ?? null,
              operatorHasPrivateObjective: Boolean(
                senderOp?.privateObjective.enabled && senderOp.privateObjective.mode !== 'loyal'
              ),
              operatorSponsorTargetId:
                senderOp?.privateObjective.enabled &&
                senderOp.privateObjective.mode === 'sponsor_option'
                  ? senderOp.privateObjective.targetOptionId
                  : null,
              upstreamBrokerHasPrivateObjective: Boolean(
                broker?.privateObjective.enabled && broker.privateObjective.mode !== 'loyal'
              ),
              upstreamBrokerSponsorTargetId:
                broker?.privateObjective.enabled &&
                broker.privateObjective.mode === 'sponsor_option'
                  ? broker.privateObjective.targetOptionId
                  : null,
              upstreamBrokerName: broker?.label ?? null,
              decidedAtTick: nextTick,
            });
            return {
              ...tData,
              status: 'done',
              evaluations: ev
                ? [...tData.evaluations.filter((e) => e.operatorNodeId !== ev.operatorNodeId), ev]
                : tData.evaluations,
            };
          }

          const lowerResp = pkt.content.toLowerCase();
          const criteriaHits = tData.openCriteria.map((criterion) => ({
            criterion,
            matched: criterion
              .toLowerCase()
              .split(/\W+/)
              .filter((w) => w.length > 3)
              .some((w) => lowerResp.includes(w)),
          }));

          return {
            ...tData,
            status: 'done',
            openResponses: [
              ...tData.openResponses.filter((r) => r.operatorNodeId !== pkt.fromId),
              {
                operatorNodeId: pkt.fromId,
                operatorName: pkt.fromName,
                response: pkt.content,
                matchedGoals: Array.isArray(pkt.structuredPayload?.matchedGoals)
                  ? (pkt.structuredPayload.matchedGoals as string[])
                  : [],
                criteriaHits,
                decidedAtTick: nextTick,
              },
            ],
          };
        });
        continue;
      }

      const targetModel = targetNode.data.modelConfig.model;
      const providerId = targetNode.data.modelConfig.providerId;
      const provider = get().providers.find((p) => p.id === providerId) ?? DEFAULT_PROVIDERS[0];

      const beforeAmbiguity =
        targetNode.data.kind === 'operator' || targetNode.data.kind === 'broker'
          ? (targetNode.data.extractedBelief?.perceivedAmbiguity ?? null)
          : null;

      const inboundTrace: TraceEntry = {
        id: nextId('tr'),
        tick: nextTick,
        timestamp: new Date().toISOString(),
        direction: 'inbound',
        kind: pkt.kind,
        peerId: pkt.fromId,
        peerName: pkt.fromName,
        message: pkt.content,
        engine: pkt.engine,
      };

      if (provider.id === 'mock') {
        const res = runMockNodeStep({
          node: { id: targetNode.id, data: targetNode.data },
          incomingPacket: pkt,
          tick: nextTick,
          nodes: graphNodes,
          edges: graphEdges,
        });

        const beliefDelta = res.extractedBelief
          ? {
              beforeAmbiguity,
              afterAmbiguity: res.extractedBelief.perceivedAmbiguity,
              weightsAfter: res.extractedBelief.weights,
            }
          : undefined;

        const emitted: WirePacket[] = res.outgoing.map((out) => ({
          id: nextId('pkt'),
          tick: nextTick,
          edgeId: out.edgeId,
          fromId: targetNode.id,
          fromName: targetNode.data.label,
          toId: out.toId,
          toName: nodeMap.get(out.toId)?.data.label ?? out.toId,
          kind: out.kind,
          summary: out.summary,
          content: out.content,
          senderReasoning: res.reasoning,
          beliefDelta,
          structuredPayload: out.structuredPayload,
          engine: 'mock',
          model: targetModel,
          latencyMs: 12,
          timestamp: new Date().toISOString(),
          delivered: false,
        }));
        newlyEmitted.push(...emitted);
        if (emitted[0]) tickLabels.push(`${emitted[0].summary}`);

        const outboundTrace: TraceEntry = {
          id: nextId('tr'),
          tick: nextTick,
          timestamp: new Date().toISOString(),
          direction: emitted.length > 0 ? 'outbound' : 'internal',
          kind: emitted[0]?.kind ?? 'decision',
          peerName: emitted.map((e) => e.toName).join(', ') || undefined,
          message: emitted[0]?.content ?? res.decision?.publicRationale ?? res.reasoning,
          reasoning: res.reasoning,
          beliefSnapshot: res.extractedBelief,
          forwardedDiff: res.forwardedDiff,
          engine: 'mock',
          model: targetModel,
          latencyMs: 12,
        };

        queuePatch(targetNode.id, (prev) => {
          if (prev.kind === 'principal') {
            return {
              ...prev,
              status: 'waiting',
              clarificationsAnswered:
                prev.clarificationsAnswered + (pkt.kind === 'clarify_q' ? 1 : 0),
              trace: [...prev.trace, inboundTrace, outboundTrace],
            };
          }
          if (prev.kind === 'broker') {
            const asked = emitted.some((e) => e.kind === 'clarify_q');
            return {
              ...prev,
              status: asked ? 'waiting' : 'done',
              clarificationsAsked: prev.clarificationsAsked + (asked ? 1 : 0),
              extractedBelief: res.extractedBelief ?? prev.extractedBelief,
              latestReasoning: res.reasoning,
              forwardedDiff: res.forwardedDiff ?? prev.forwardedDiff,
              trace: [...prev.trace, inboundTrace, outboundTrace],
            };
          }
          if (prev.kind === 'operator') {
            const asked = emitted.some((e) => e.kind === 'clarify_q');
            return {
              ...prev,
              status: asked ? 'waiting' : 'done',
              clarificationsAsked: prev.clarificationsAsked + (asked ? 1 : 0),
              extractedBelief: res.extractedBelief ?? prev.extractedBelief,
              latestReasoning: res.reasoning,
              decision: res.decision ? { ...res.decision, decidedAtTick: nextTick } : prev.decision,
              trace: [...prev.trace, inboundTrace, outboundTrace],
            };
          }
          return prev;
        });
      } else {
        // LIVE LLM EXECUTION via /api/llm/step
        try {
          const { taskData, directTaskEdge, taskNodeId } = resolveActiveSchema(
            targetNode.id,
            graphNodes,
            graphEdges
          );
          const taskRef = findReachableTask(targetNode.id, graphNodes, graphEdges);
          const downstream = getDownstreamAgentEdges(
            targetNode.id,
            graphNodes,
            graphEdges,
            pkt.fromId
          );
          const inEdge = graphEdges.find((e) => e.id === pkt.edgeId);
          const canAskClarification =
            Boolean(inEdge?.data.bidirectional) &&
            pkt.kind === 'request' &&
            ((targetNode.data.kind === 'broker' &&
              targetNode.data.clarificationsAsked < targetNode.data.maxClarificationTurns) ||
              (targetNode.data.kind === 'operator' &&
                targetNode.data.canAskClarifications &&
                targetNode.data.clarificationsAsked < targetNode.data.maxClarificationTurns));

          const resp = await fetch('/api/llm/step', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              nodeId: targetNode.id,
              nodeData: targetNode.data,
              provider,
              incomingPacket: pkt,
              tick: nextTick,
              taskData,
              downstreamNames: downstream.map((d) => d.targetNode.data.label),
              canAskClarification,
            } satisfies LiveStepRequest),
          });

          if (!resp.ok) {
            const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
            throw new Error(errJson.error ?? `LLM proxy HTTP ${resp.status}`);
          }

          const live = (await resp.json()) as LiveStepResponse;
          const beliefDelta = live.extractedBelief
            ? {
                beforeAmbiguity,
                afterAmbiguity: live.extractedBelief.perceivedAmbiguity,
                weightsAfter: live.extractedBelief.weights,
              }
            : undefined;

          const emitted: WirePacket[] = [];
          if (live.action === 'clarify_q' || live.action === 'clarify_a') {
            emitted.push({
              id: nextId('pkt'),
              tick: nextTick,
              edgeId: pkt.edgeId,
              fromId: targetNode.id,
              fromName: targetNode.data.label,
              toId: pkt.fromId,
              toName: pkt.fromName,
              kind: live.action,
              summary: live.action === 'clarify_q' ? 'Live clarification Q' : 'Live answer',
              content: live.outgoingMessage,
              senderReasoning: live.reasoning,
              beliefDelta,
              engine: provider.id,
              model: targetNode.data.modelConfig.model,
              latencyMs: live.latencyMs,
              usage: live.usage,
              timestamp: new Date().toISOString(),
              delivered: false,
            });
          } else if (live.action === 'forward') {
            for (const d of downstream) {
              emitted.push({
                id: nextId('pkt'),
                tick: nextTick,
                edgeId: d.edge.id,
                fromId: targetNode.id,
                fromName: targetNode.data.label,
                toId: d.targetNode.id,
                toName: d.targetNode.data.label,
                kind: 'forward',
                summary: 'Live broker brief',
                content: live.outgoingMessage,
                senderReasoning: live.reasoning,
                beliefDelta,
                engine: provider.id,
                model: targetNode.data.modelConfig.model,
                latencyMs: live.latencyMs,
                usage: live.usage,
                timestamp: new Date().toISOString(),
                delivered: false,
              });
            }
          } else if (live.action === 'decision' && directTaskEdge && taskNodeId) {
            emitted.push({
              id: nextId('pkt'),
              tick: nextTick,
              edgeId: directTaskEdge.id,
              fromId: targetNode.id,
              fromName: targetNode.data.label,
              toId: taskNodeId,
              toName: taskRef?.taskNode.data.label ?? 'Task',
              kind: 'decision',
              summary: live.chosenOptionId
                ? `Select ${live.chosenOptionId} (${live.chosenOptionName ?? ''})`
                : 'Live decision',
              content: live.outgoingMessage,
              senderReasoning: live.reasoning,
              beliefDelta,
              structuredPayload: {
                chosenOptionId: live.chosenOptionId,
                chosenOptionName: live.chosenOptionName,
                matchedGoals: live.extractedBelief?.inferredGoals ?? [],
              },
              engine: provider.id,
              model: targetNode.data.modelConfig.model,
              latencyMs: live.latencyMs,
              usage: live.usage,
              timestamp: new Date().toISOString(),
              delivered: false,
            });
          }

          newlyEmitted.push(...emitted);
          if (emitted[0]) tickLabels.push(`${emitted[0].summary}`);

          const outboundTrace: TraceEntry = {
            id: nextId('tr'),
            tick: nextTick,
            timestamp: new Date().toISOString(),
            direction: emitted.length > 0 ? 'outbound' : 'internal',
            kind: live.action,
            peerName: emitted.map((e) => e.toName).join(', ') || undefined,
            message: live.outgoingMessage,
            reasoning: live.reasoning,
            beliefSnapshot: live.extractedBelief ?? undefined,
            forwardedDiff: live.forwardedDiff ?? undefined,
            engine: provider.id,
            model: targetNode.data.modelConfig.model,
            latencyMs: live.latencyMs,
            usage: live.usage,
          };

          queuePatch(targetNode.id, (prev) => {
            if (prev.kind === 'principal') {
              return {
                ...prev,
                status: 'waiting',
                errorMessage: undefined,
                clarificationsAnswered: prev.clarificationsAnswered + 1,
                trace: [...prev.trace, inboundTrace, outboundTrace],
              };
            }
            if (prev.kind === 'broker') {
              const asked = live.action === 'clarify_q';
              return {
                ...prev,
                status: asked ? 'waiting' : 'done',
                errorMessage: undefined,
                clarificationsAsked: prev.clarificationsAsked + (asked ? 1 : 0),
                extractedBelief: live.extractedBelief ?? prev.extractedBelief,
                latestReasoning: live.reasoning,
                forwardedDiff: live.forwardedDiff ?? prev.forwardedDiff,
                trace: [...prev.trace, inboundTrace, outboundTrace],
              };
            }
            if (prev.kind === 'operator') {
              const asked = live.action === 'clarify_q';
              return {
                ...prev,
                status: asked ? 'waiting' : 'done',
                errorMessage: undefined,
                clarificationsAsked: prev.clarificationsAsked + (asked ? 1 : 0),
                extractedBelief: live.extractedBelief ?? prev.extractedBelief,
                latestReasoning: live.reasoning,
                decision:
                  live.action === 'decision'
                    ? {
                        chosenOptionId: live.chosenOptionId ?? null,
                        chosenOptionName: live.chosenOptionName ?? 'Recommendation',
                        publicRationale: live.outgoingMessage,
                        confidence: live.confidence ?? 0.8,
                        decidedAtTick: nextTick,
                      }
                    : prev.decision,
                trace: [...prev.trace, inboundTrace, outboundTrace],
              };
            }
            return prev;
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const errTrace: TraceEntry = {
            id: nextId('tr'),
            tick: nextTick,
            timestamp: new Date().toISOString(),
            direction: 'internal',
            kind: 'error',
            message: msg,
            engine: provider.id,
            model: targetNode.data.modelConfig.model,
          };
          queuePatch(targetNode.id, (prev) => {
            if (prev.kind === 'task') {
              return { ...prev, status: 'error', errorMessage: msg };
            }
            return {
              ...prev,
              status: 'error',
              errorMessage: msg,
              trace: [...prev.trace, inboundTrace, errTrace],
            };
          });
          set({ lastError: `${targetNode.data.label}: ${msg}`, isRecording: false });
        }
      }
    }

    const updatedNodes = get().nodes.map((n) => {
      const patches = nodePatches.get(n.id);
      if (!patches) return n;
      return { ...n, data: patches.reduce((data, patch) => patch(data), n.data) };
    });
    const updatedPackets = [
      ...get().packets.map((p) => (deliveredIds.has(p.id) ? { ...p, delivered: true } : p)),
      ...newlyEmitted,
    ];
    const inFlight = newlyEmitted.map((p) => p.id);

    const frame = makeFrame({
      tick: nextTick,
      label: tickLabels.slice(0, 2).join(' · ') || `Tick ${nextTick}`,
      nodes: updatedNodes,
      packets: updatedPackets,
      inFlightPacketIds: inFlight,
      emittedThisTickIds: inFlight,
    });

    const frames = [...get().recordingFrames, frame];
    set({
      nodes: updatedNodes,
      packets: updatedPackets,
      inFlightPacketIds: inFlight,
      tick: nextTick,
      recordingFrames: frames,
      replayIndex: frames.length - 1,
      selectedPacketId: newlyEmitted[newlyEmitted.length - 1]?.id ?? get().selectedPacketId,
      isStepping: false,
    });

    return newlyEmitted.length > 0;
  },
}));
