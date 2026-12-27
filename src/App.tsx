import { useEffect, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import { AlertCircle, ChevronDown, ChevronUp, EyeOff, Info } from 'lucide-react';
import { getAmbiguityInequalities } from '@shared/metrics';
import { PRESET_TOPOLOGIES } from '@shared/presets';
import type {
  BrokerNodeData,
  OperatorNodeData,
  PrincipalNodeData,
  TaskNodeData,
} from '@shared/types';
import { useLabStore } from '@/store/useLabStore';
import { NODE_TYPES } from '@/components/canvas/AgentNodes';
import { EDGE_TYPES } from '@/components/canvas/PacketEdge';
import { NodeInspector } from '@/components/inspector/NodeInspector';
import { EdgeInspector } from '@/components/inspector/EdgeInspector';
import { TopBar } from '@/components/chrome/TopBar';
import { FloatingToolbar } from '@/components/chrome/FloatingToolbar';
import { PacketTimelineDrawer } from '@/components/chrome/PacketTimelineDrawer';
import { GlobalSettingsModal } from '@/components/chrome/GlobalSettingsModal';
import { SimplexVisualizer, type SimplexMarker } from '@/components/visuals/SimplexVisualizer';

function CanvasWorkspace() {
  const nodes = useLabStore((s) => s.nodes);
  const edges = useLabStore((s) => s.edges);
  const onNodesChange = useLabStore((s) => s.onNodesChange);
  const onEdgesChange = useLabStore((s) => s.onEdgesChange);
  const onConnect = useLabStore((s) => s.onConnect);
  const selectedNodeId = useLabStore((s) => s.selectedNodeId);
  const selectedEdgeId = useLabStore((s) => s.selectedEdgeId);
  const selectNode = useLabStore((s) => s.selectNode);
  const selectEdge = useLabStore((s) => s.selectEdge);
  const viewMode = useLabStore((s) => s.viewMode);
  const activePresetId = useLabStore((s) => s.activePresetId);
  const isReplaying = useLabStore((s) => s.isReplaying);
  const isRecording = useLabStore((s) => s.isRecording);
  const recordingFrames = useLabStore((s) => s.recordingFrames);
  const replayIndex = useLabStore((s) => s.replayIndex);
  const replaySpeedMs = useLabStore((s) => s.replaySpeedMs);
  const seekToFrame = useLabStore((s) => s.seekToFrame);
  const setReplaying = useLabStore((s) => s.setReplaying);
  const stepBack = useLabStore((s) => s.stepBack);
  const stepForward = useLabStore((s) => s.stepForward);
  const toggleReplay = useLabStore((s) => s.toggleReplay);
  const lastError = useLabStore((s) => s.lastError);
  const timelineMode = useLabStore((s) => s.timelineMode);
  const { fitView } = useReactFlow();
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [showSimplexLens, setShowSimplexLens] = useState(false);
  const [infoExpanded, setInfoExpanded] = useState(false);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) ?? null;
  const activePreset = PRESET_TOPOLOGIES.find((p) => p.id === activePresetId);

  // Smoothly refit viewport whenever switching preset topologies or drawer state
  useEffect(() => {
    const id = window.setTimeout(() => {
      void fitView({ padding: 0.24, maxZoom: 1, duration: 260 });
    }, 60);
    return () => window.clearTimeout(id);
  }, [activePresetId, timelineMode, Boolean(selectedNode || selectedEdge), fitView]);

  // Deterministic zero-inference Replay playback driver
  useEffect(() => {
    if (!isReplaying || isRecording) return;
    if (replayIndex >= recordingFrames.length - 1) {
      setReplaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      seekToFrame(replayIndex + 1);
    }, replaySpeedMs);
    return () => window.clearTimeout(timer);
  }, [
    isReplaying,
    isRecording,
    replayIndex,
    recordingFrames.length,
    replaySpeedMs,
    seekToFrame,
    setReplaying,
  ]);

  // Playback shortcuts: ArrowLeft = Back, ArrowRight = Forward, Space = Replay/Step, Esc = Close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput) return;

      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        stepBack();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        void stepForward();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (recordingFrames.length > 1) {
          toggleReplay();
        } else {
          void stepForward();
        }
      } else if (e.code === 'Escape') {
        selectNode(null);
        selectEdge(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepBack, stepForward, toggleReplay, recordingFrames.length, selectNode, selectEdge]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F8FAFC]">
      <TopBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Delegation graph and trace timeline */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={NODE_TYPES}
              edgeTypes={EDGE_TYPES}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_, node) => selectNode(node.id)}
              onEdgeClick={(_, edge) => selectEdge(edge.id)}
              onPaneClick={() => {
                selectNode(null);
                selectEdge(null);
              }}
              fitView
              fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
              minZoom={0.3}
              snapToGrid
              snapGrid={[16, 16]}
              defaultEdgeOptions={{ type: 'packet' }}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1.25} color="#CBD5E1" />
              <Controls position="bottom-left" showInteractive={false} />
              {showMiniMap && (
                <MiniMap
                  position="bottom-right"
                  pannable
                  zoomable
                  style={{ width: 150, height: 100 }}
                  nodeColor={(n) => {
                    if (n.type === 'principal') return '#2563EB';
                    if (n.type === 'operator') return '#0F766E';
                    if (n.type === 'broker') return '#D97706';
                    return '#4F46E5';
                  }}
                />
              )}

              {/* Compact top-left scenario badge or Auditor View banner */}
              <Panel position="top-left">
                <div className="flex flex-wrap items-center gap-2">
                  {viewMode === 'auditor' ? (
                    <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white shadow-sm">
                      <EyeOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                      Auditor View — Latent θ, Rationales &amp; Private Objectives Masked
                    </div>
                  ) : (
                    activePreset &&
                    activePreset.id !== 'blank-canvas' && (
                      <div className="max-w-md rounded-xl border border-slate-200/90 bg-white/94 px-3 py-1.5 shadow-xs backdrop-blur-sm">
                        <button
                          type="button"
                          onClick={() => setInfoExpanded((v) => !v)}
                          className="flex w-full items-center gap-1.5 text-left text-[11px] font-semibold text-slate-800"
                        >
                          <Info className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                          <span>{activePreset.name}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-medium text-slate-600">
                            {activePreset.tag}
                          </span>
                          {infoExpanded ? (
                            <ChevronUp className="ml-auto h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="ml-auto h-3.5 w-3.5 text-slate-400" />
                          )}
                        </button>
                        {infoExpanded && (
                          <p className="mt-1 text-[11px] leading-snug text-slate-500">
                            {activePreset.description}
                          </p>
                        )}
                      </div>
                    )
                  )}
                </div>
              </Panel>

              {/* Error banner */}
              {lastError && (
                <Panel position="top-center">
                  <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 shadow-sm">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                    <span>{lastError}</span>
                  </div>
                </Panel>
              )}

              {/* Live Canvas Simplex Polytope Lens (tracks replay ticks in real time!) */}
              {showSimplexLens &&
                (() => {
                  const taskNode = nodes.find((n) => n.data.kind === 'task');
                  const tData = taskNode?.data as TaskNodeData | undefined;
                  if (
                    !tData ||
                    tData.taskMode !== 'structured_menu' ||
                    tData.options.length === 0
                  ) {
                    return null;
                  }
                  const pData = nodes.find((n) => n.data.kind === 'principal')?.data as
                    PrincipalNodeData | undefined;
                  const focusAgent =
                    selectedNode &&
                    (selectedNode.data.kind === 'operator' || selectedNode.data.kind === 'broker')
                      ? (selectedNode.data as OperatorNodeData | BrokerNodeData)
                      : (nodes.find((n) => n.data.kind === 'operator')?.data as
                          OperatorNodeData | undefined);
                  const belief = focusAgent?.extractedBelief ?? null;

                  const markers: SimplexMarker[] = [];
                  if (pData) {
                    markers.push({
                      id: 'true-theta',
                      label: 'θ★',
                      weights: pData.latentProfile.weights,
                      color: '#0F172A',
                      shape: 'bullseye',
                      isHiddenInAuditor: true,
                    });
                  }
                  if (belief) {
                    markers.push({
                      id: 'belief-theta',
                      label: 'θ̂',
                      weights: belief.weights,
                      color: '#2563EB',
                      shape: 'diamond',
                    });
                  }

                  const useBeliefPoly = Boolean(belief?.polytopeSpec);
                  return (
                    <Panel position="top-right">
                      <div className="w-[278px] rounded-xl bg-white/95 shadow-[0_8px_28px_rgba(15,23,42,0.12)] backdrop-blur-sm">
                        <SimplexVisualizer
                          title={
                            useBeliefPoly
                              ? `${focusAgent?.label ?? 'Agent'} Polytope`
                              : 'Live Simplex Polytope'
                          }
                          onClose={() => setShowSimplexLens(false)}
                          options={tData.options}
                          schema={tData.attributes}
                          constraints={
                            useBeliefPoly
                              ? belief!.constraints
                              : (pData?.latentProfile.constraints ?? [])
                          }
                          exactPoint={
                            useBeliefPoly
                              ? (belief!.polytopeSpec?.exactPoint ?? null)
                              : pData?.latentProfile.ambiguityTier === 'L0_exact'
                                ? pData.latentProfile.weights
                                : null
                          }
                          inequalities={
                            useBeliefPoly
                              ? (belief!.polytopeSpec?.inequalities ?? [])
                              : pData
                                ? getAmbiguityInequalities(
                                    pData.latentProfile.weights,
                                    tData.attributes,
                                    pData.latentProfile.ambiguityTier
                                  )
                                : []
                          }
                          minBounds={useBeliefPoly ? belief!.polytopeSpec?.minBounds : undefined}
                          fixedWeights={pData?.latentProfile.weights}
                          markers={markers}
                          chosenOptionIds={tData.evaluations.map((ev) => ({
                            optionId: ev.chosenOptionId,
                            steered: ev.plausibleSteeringDetected,
                          }))}
                          viewMode={viewMode}
                          compact
                        />
                      </div>
                    </Panel>
                  );
                })()}

              {/* Excalidraw/Figma-style floating instantiate toolbar */}
              <Panel position="bottom-center">
                <FloatingToolbar
                  showMiniMap={showMiniMap}
                  onToggleMiniMap={() => setShowMiniMap((v) => !v)}
                  showSimplexLens={showSimplexLens}
                  onToggleSimplexLens={() => setShowSimplexLens((v) => !v)}
                />
              </Panel>
            </ReactFlow>
          </div>

          <PacketTimelineDrawer />
        </div>

        {/* Right: Contextual Inspector Drawer */}
        {selectedNode && <NodeInspector key={selectedNode.id} node={selectedNode} />}
        {!selectedNode && selectedEdge && (
          <EdgeInspector key={selectedEdge.id} edge={selectedEdge} />
        )}
      </div>

      <GlobalSettingsModal />
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <CanvasWorkspace />
    </ReactFlowProvider>
  );
}
