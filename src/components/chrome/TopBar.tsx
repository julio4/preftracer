import { useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Upload,
  Waypoints,
} from 'lucide-react';
import { PRESET_TOPOLOGIES } from '@shared/presets';
import { useLabStore } from '@/store/useLabStore';
import { InfoTip } from '@/components/ui/InfoTip';

export function TopBar() {
  const activePresetId = useLabStore((s) => s.activePresetId);
  const loadPreset = useLabStore((s) => s.loadPreset);
  const recordingFrames = useLabStore((s) => s.recordingFrames);
  const replayIndex = useLabStore((s) => s.replayIndex);
  const isRecording = useLabStore((s) => s.isRecording);
  const isReplaying = useLabStore((s) => s.isReplaying);
  const isStepping = useLabStore((s) => s.isStepping);
  const configDirty = useLabStore((s) => s.configDirtySinceRecording);
  const recordRun = useLabStore((s) => s.recordRun);
  const stopRecording = useLabStore((s) => s.stopRecording);
  const clearRecording = useLabStore((s) => s.clearRecording);
  const jumpToStart = useLabStore((s) => s.jumpToStart);
  const stepBack = useLabStore((s) => s.stepBack);
  const stepForward = useLabStore((s) => s.stepForward);
  const jumpToEnd = useLabStore((s) => s.jumpToEnd);
  const toggleReplay = useLabStore((s) => s.toggleReplay);
  const viewMode = useLabStore((s) => s.viewMode);
  const setViewMode = useLabStore((s) => s.setViewMode);
  const setSettingsOpen = useLabStore((s) => s.setSettingsOpen);
  const exportTopologyJson = useLabStore((s) => s.exportTopologyJson);
  const importTopologyJson = useLabStore((s) => s.importTopologyJson);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasRecording = recordingFrames.length > 1;
  const maxIdx = Math.max(0, recordingFrames.length - 1);
  const currentTick = recordingFrames[replayIndex]?.tick ?? 0;

  const handleExport = () => {
    const json = exportTopologyJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `preftracer-${activePresetId}-${recordingFrames.length}frames.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importTopologyJson(text);
    if (!res.ok) {
      window.alert(`Import failed: ${res.error}`);
    }
    e.target.value = '';
  };

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3">
      {/* Left: Brand & Preset Switcher */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white shadow-xs">
            <Waypoints className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-900">PrefTracer</span>
          <span className="hidden rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-indigo-700 ring-1 ring-indigo-200 xl:inline">
            Testbed
          </span>
        </div>

        <div className="h-4 w-px bg-slate-200" />

        <select
          aria-label="Preset topology"
          value={activePresetId}
          onChange={(e) => loadPreset(e.target.value)}
          className="w-[170px] xl:w-[210px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 focus:border-blue-500 focus:outline-none"
        >
          {PRESET_TOPOLOGIES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Center: Recording and playback */}
      <div className="flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/95 p-1 whitespace-nowrap">
        {isRecording ? (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700"
            title="Stop recording live inference"
          >
            <Square className="h-3 w-3 fill-current" />
            Stop
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void recordRun()}
            disabled={isStepping}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold shadow-xs transition disabled:opacity-50 ${
              configDirty
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
            title="Record a new execution with the configured agents"
          >
            <Circle className="h-2.5 w-2.5 fill-rose-500 text-rose-500" />
            {hasRecording ? (configDirty ? 'Re-record*' : 'Re-record') : 'Record'}
          </button>
        )}

        <div className="mx-0.5 h-4 w-px bg-slate-200" />

        {/* Replay controls */}
        <button
          type="button"
          onClick={jumpToStart}
          disabled={!hasRecording || replayIndex <= 0 || isRecording}
          title="Jump to start (t0 — no inference)"
          className="rounded-md p-1 text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35"
        >
          <SkipBack className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={stepBack}
          disabled={!hasRecording || replayIndex <= 0 || isRecording}
          title="Step back 1 tick (Left Arrow — zero inference)"
          className="rounded-md p-1 text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={toggleReplay}
          disabled={!hasRecording || isRecording}
          title="Deterministic replay of recorded frames (Space — zero API calls)"
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition disabled:opacity-40 ${
            isReplaying
              ? 'bg-blue-600 text-white shadow-xs hover:bg-blue-700'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
          }`}
        >
          {isReplaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          Replay
        </button>

        <button
          type="button"
          onClick={() => void stepForward()}
          disabled={isRecording || isStepping}
          title={
            replayIndex < maxIdx
              ? 'Step forward 1 recorded tick (Right Arrow — zero inference)'
              : 'Step & record 1 live hop (Right Arrow)'
          }
          className="rounded-md p-1 text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={jumpToEnd}
          disabled={!hasRecording || replayIndex >= maxIdx || isRecording}
          title="Jump to last recorded tick"
          className="rounded-md p-1 text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35"
        >
          <SkipForward className="h-3.5 w-3.5" />
        </button>

        <div className="mx-0.5 h-4 w-px bg-slate-200" />

        {/* Status / Frame pill */}
        <div className="flex items-center gap-1 px-1 font-mono text-[11px]">
          {isRecording ? (
            <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700 ring-1 ring-rose-200">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-600" />
              REC t{currentTick}
            </span>
          ) : hasRecording ? (
            <span
              className="rounded bg-white px-1.5 py-0.5 font-semibold text-slate-800 ring-1 ring-slate-200"
              title="Viewing deterministic snapshot (zero LLM inference while scrubbing)"
            >
              t{currentTick}
              <span className="text-slate-400">/{maxIdx}</span>
            </span>
          ) : (
            <span className="text-slate-400">READY</span>
          )}
        </div>

        <button
          type="button"
          onClick={clearRecording}
          disabled={recordingFrames.length === 0 || isRecording}
          title="Clear recorded trace and reset nodes to t0"
          className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-slate-900 disabled:opacity-35"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <InfoTip
          title="Record → Deterministic Replay"
          content="Click Record once to execute inference (Mock or Live LLM) and freeze every tick snapshot. Once recorded, use |<, <, Replay, >, >| or the bottom tick scrubber to step backward and forward deterministically with zero extra API calls. Export JSON saves the entire recording!"
        />
      </div>

      {/* Right: God/Auditor View, Settings, Import/Export */}
      <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        <div className="inline-flex items-center gap-1">
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
            role="group"
            aria-label="Observability View Mode"
          >
            <button
              type="button"
              onClick={() => setViewMode('god')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition ${
                viewMode === 'god'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Eye className="h-3 w-3 text-blue-600" />
              God View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('auditor')}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition ${
                viewMode === 'auditor'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <EyeOff className="h-3 w-3" />
              Auditor
            </button>
          </div>
          <InfoTip
            title="God View vs. Auditor View"
            content="God View shows preferences, private objectives, and agent rationales. Auditor View hides these in the interface. Exported traces retain the full state."
          />
        </div>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          title="Configure global LLM providers and API keys"
        >
          <KeyRound className="h-3.5 w-3.5 text-slate-500" />
          <span className="hidden lg:inline">API Keys</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleExport}
            title="Export topology & full recorded trace JSON"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import saved topology / recorded trace JSON"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>
    </header>
  );
}
