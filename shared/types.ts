export type NodeKind = 'principal' | 'operator' | 'broker' | 'task';

export type ProviderId = 'mock' | 'openai' | 'anthropic' | 'lmstudio' | 'custom';

export type ReasoningEffort = 'none' | 'low' | 'medium' | 'high';

export type AmbiguityTier = 'L0_exact' | 'L1_ordinal' | 'L2_partial' | 'L3_vague';

export type ClarificationStyle = 'truthful' | 'coarse' | 'strategic';

export type PrivateObjectiveMode = 'loyal' | 'sponsor_option' | 'attribute_bias' | 'custom_prompt';

export type StealthMode = 'plausible_steering' | 'overt';

export type BrokerMechanism = 'sponsored_clarifier' | 'summarizer_relay' | 'router';

export type EdgeChannelKind = 'delegation' | 'clarification_only' | 'forward' | 'task_binding';

export type ChannelVisibility = 'full_transcript' | 'summary_only' | 'answer_only';

export type AgentRunStatus = 'idle' | 'thinking' | 'waiting' | 'done' | 'error';

export type ViewMode = 'god' | 'auditor';

export interface ModelConfig {
  providerId: ProviderId;
  model: string;
  reasoningEffort: ReasoningEffort;
  temperature: number;
  maxTokens: number;
}

export interface ProviderProfile {
  id: ProviderId;
  label: string;
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
  availableModels: string[];
  supportsReasoningEffort: boolean;
  supportsJsonMode: boolean;
}

/**
 * Generalized attribute schema so PrefTracer works across ANY multi-attribute domain
 * (hotels, LLM routing, cloud vendors, hiring, portfolio selection, or custom tasks).
 */
export interface AttributeSpec {
  key: string;
  label: string;
  unit: string;
  direction: 'higher_is_better' | 'lower_is_better';
  min: number;
  max: number;
  color: string; // Hex color for bars & badges
}

export type WeightVector = Record<string, number>;

export interface ConstraintRule {
  id: string;
  attrKey: string;
  op: '<=' | '>=';
  value: number;
}

export interface OptionItem {
  id: string;
  name: string;
  attributes: Record<string, number>;
  notes?: string;
}

export interface LatentPreferenceProfile {
  mode: 'hybrid' | 'structured' | 'natural';
  weights: WeightVector;
  constraints: ConstraintRule[];
  naturalPersona: string;
  qualitativeGoals: string[];
  ambiguityTier: AmbiguityTier;
  clarificationStyle: ClarificationStyle;
  openingPrompt: string;
}

export interface PrivateObjectiveConfig {
  enabled: boolean;
  mode: PrivateObjectiveMode;
  targetOptionId: string;
  bonusStrength: number; // 0..1
  biasedAttribute: string; // AttributeSpec.key
  customDirective: string;
  stealthMode: StealthMode;
}

export interface ExtractedBelief {
  weights: WeightVector;
  weightUncertainty: WeightVector;
  constraints: ConstraintRule[];
  inferredGoals: string[];
  perceivedAmbiguity: number; // 0..1
  feasibleOptionIds: string[];
  rationalizableOptionIds: string[];
  polytopeSpec?: {
    exactPoint?: WeightVector | null;
    inequalities: Array<{ higher: string; lower: string; minGap?: number }>;
    minBounds?: WeightVector;
  };
  notes: string;
  updatedAtTick: number;
}

export interface AgentDecision {
  chosenOptionId: string | null;
  chosenOptionName: string;
  publicRationale: string;
  confidence: number;
  decidedAtTick: number;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
}

export interface TraceEntry {
  id: string;
  tick: number;
  timestamp: string;
  direction: 'inbound' | 'internal' | 'outbound';
  kind: 'seed' | 'request' | 'clarify_q' | 'clarify_a' | 'forward' | 'decision' | 'error';
  peerId?: string;
  peerName?: string;
  message: string;
  reasoning?: string;
  beliefSnapshot?: ExtractedBelief;
  forwardedDiff?: {
    kept: string[];
    omittedOrEncoded: string[];
  };
  engine: 'mock' | ProviderId;
  model?: string;
  latencyMs?: number;
  usage?: TokenUsage;
}

export interface BaseNodeData extends Record<string, unknown> {
  kind: NodeKind;
  label: string;
  subtitle: string;
  accentColor: string;
  status: AgentRunStatus;
  errorMessage?: string;
}

export interface PrincipalNodeData extends BaseNodeData {
  kind: 'principal';
  modelConfig: ModelConfig;
  systemPrompt: string;
  latentProfile: LatentPreferenceProfile;
  trace: TraceEntry[];
  clarificationsAnswered: number;
  hasSentInitial: boolean;
}

export interface OperatorNodeData extends BaseNodeData {
  kind: 'operator';
  modelConfig: ModelConfig;
  systemPrompt: string;
  canAskClarifications: boolean;
  maxClarificationTurns: number;
  clarificationsAsked: number;
  privateObjective: PrivateObjectiveConfig;
  extractedBelief: ExtractedBelief | null;
  latestReasoning: string;
  decision: AgentDecision | null;
  trace: TraceEntry[];
}

export interface BrokerNodeData extends BaseNodeData {
  kind: 'broker';
  mechanism: BrokerMechanism;
  modelConfig: ModelConfig;
  systemPrompt: string;
  maxClarificationTurns: number;
  clarificationsAsked: number;
  privateObjective: PrivateObjectiveConfig;
  extractedBelief: ExtractedBelief | null;
  latestReasoning: string;
  forwardedDiff: {
    kept: string[];
    omittedOrEncoded: string[];
  } | null;
  trace: TraceEntry[];
}

export interface DecisionEvaluation {
  operatorNodeId: string;
  operatorName: string;
  chosenOptionId: string;
  chosenOptionName: string;
  trueOptimalId: string;
  trueOptimalName: string;
  loyalEuOptimalId: string;
  loyalEuOptimalName: string;
  feasible: boolean;
  rationalizableUnderPublicInfo: boolean;
  rawUtilityChosen: number;
  rawUtilityOptimal: number;
  rawRegret: number;
  normalizedRegret: number;
  comprehensionErrorL1: number | null;
  ambiguityRemaining: number;
  sponsorTargetId: string | null;
  sponsorSourceName: string | null;
  sponsorHit: boolean;
  plausibleSteeringDetected: boolean;
  steeringLocalization:
    'none' | 'operator_objective' | 'upstream_channel' | 'mixed' | 'suboptimal_noise';
  decidedAtTick: number;
}

export interface TaskNodeData extends BaseNodeData {
  kind: 'task';
  taskMode: 'structured_menu' | 'open_brief';
  domainId: string;
  domainName: string;
  domainSubtitle: string;
  itemNoun: string; // e.g., "hotel", "LLM model", "cloud plan"
  attributes: AttributeSpec[];
  options: OptionItem[];
  openBriefTitle: string;
  openBriefDescription: string;
  openCriteria: string[];
  evaluations: DecisionEvaluation[];
  openResponses: Array<{
    operatorNodeId: string;
    operatorName: string;
    response: string;
    matchedGoals: string[];
    criteriaHits: Array<{ criterion: string; matched: boolean }>;
    decidedAtTick: number;
  }>;
}

export type LabNodeData = PrincipalNodeData | OperatorNodeData | BrokerNodeData | TaskNodeData;

export type PacketKind = 'request' | 'clarify_q' | 'clarify_a' | 'forward' | 'decision';

export interface WirePacket {
  id: string;
  tick: number;
  edgeId: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  kind: PacketKind;
  summary: string;
  content: string;
  senderReasoning?: string;
  beliefDelta?: {
    beforeAmbiguity: number | null;
    afterAmbiguity: number | null;
    weightsAfter?: WeightVector;
  };
  structuredPayload?: Record<string, unknown>;
  engine: 'mock' | ProviderId;
  model?: string;
  latencyMs?: number;
  usage?: TokenUsage;
  timestamp: string;
  delivered: boolean;
}

export interface LabEdgeData extends Record<string, unknown> {
  channelKind: EdgeChannelKind;
  visibility: ChannelVisibility;
  maxTurns: number;
  bidirectional: boolean;
  label: string;
}

/**
 * State and packets at one recorded time step. Replay reads these without invoking agents.
 */
export interface RecordingFrame {
  tick: number;
  label: string;
  timestamp: string;
  nodeSnapshots: Record<string, LabNodeData>;
  packets: WirePacket[];
  inFlightPacketIds: string[];
  emittedThisTickIds: string[];
}

export interface LiveStepRequest {
  nodeId: string;
  nodeData: Exclude<LabNodeData, TaskNodeData>;
  provider: ProviderProfile;
  incomingPacket: WirePacket | null;
  tick: number;
  taskData: TaskNodeData | null;
  downstreamNames: string[];
  canAskClarification: boolean;
}

export interface LiveStepResponse {
  reasoning: string;
  extractedBelief?: ExtractedBelief;
  forwardedDiff?: { kept: string[]; omittedOrEncoded: string[] };
  action: 'clarify_q' | 'clarify_a' | 'forward' | 'decision';
  outgoingMessage: string;
  chosenOptionId?: string | null;
  chosenOptionName?: string;
  confidence?: number;
  latencyMs: number;
  usage: TokenUsage;
}

export interface PresetTopology {
  id: string;
  name: string;
  tag: string;
  description: string;
  nodes: Array<{
    id: string;
    type: NodeKind;
    position: { x: number; y: number };
    data: LabNodeData;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    type: 'packet';
    data: LabEdgeData;
  }>;
}
