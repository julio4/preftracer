import { useReactFlow } from '@xyflow/react';
import {
  Bot,
  GitFork,
  Layers,
  Map as MapIcon,
  Maximize2,
  Plus,
  Triangle,
  User,
} from 'lucide-react';
import type { NodeKind } from '@shared/types';
import { useLabStore } from '@/store/useLabStore';

const TOOLS: Array<{
  kind: NodeKind;
  label: string;
  hint: string;
  Icon: typeof User;
  badgeClass: string;
}> = [
  {
    kind: 'principal',
    label: 'Principal',
    hint: 'Add User / Delegator',
    Icon: User,
    badgeClass: 'bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white',
  },
  {
    kind: 'operator',
    label: 'Operator',
    hint: 'Add Executor Agent',
    Icon: Bot,
    badgeClass: 'bg-teal-50 text-teal-700 group-hover:bg-teal-600 group-hover:text-white',
  },
  {
    kind: 'broker',
    label: 'Broker',
    hint: 'Add Clarifier / Router',
    Icon: GitFork,
    badgeClass: 'bg-amber-50 text-amber-700 group-hover:bg-amber-600 group-hover:text-white',
  },
  {
    kind: 'task',
    label: 'Task',
    hint: 'Add Decision Environment / Menu',
    Icon: Layers,
    badgeClass: 'bg-indigo-50 text-indigo-700 group-hover:bg-indigo-600 group-hover:text-white',
  },
];

export function FloatingToolbar({
  showMiniMap,
  onToggleMiniMap,
  showSimplexLens,
  onToggleSimplexLens,
}: {
  showMiniMap: boolean;
  onToggleMiniMap: () => void;
  showSimplexLens: boolean;
  onToggleSimplexLens: () => void;
}) {
  const addNode = useLabStore((s) => s.addNode);
  const { fitView, screenToFlowPosition } = useReactFlow();

  const handleInstantiate = (kind: NodeKind) => {
    const jitterX = (Math.random() - 0.5) * 90;
    const jitterY = (Math.random() - 0.5) * 70;
    const pos = screenToFlowPosition({
      x: window.innerWidth * 0.36 + jitterX,
      y: window.innerHeight * 0.4 + jitterY,
    });
    addNode(kind, pos);
  };

  return (
    <div className="pointer-events-auto flex items-center gap-0.5 whitespace-nowrap rounded-2xl border border-slate-200/90 bg-white/95 p-1 shadow-[0_6px_22px_rgba(15,23,42,0.08)] backdrop-blur-sm">
      <div className="flex items-center gap-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        <Plus className="h-3 w-3" />
        Add
      </div>
      {TOOLS.map(({ kind, label, hint, Icon, badgeClass }) => (
        <button
          key={kind}
          type="button"
          onClick={() => handleInstantiate(kind)}
          title={hint}
          className="group flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition ${badgeClass}`}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
          <span>{label}</span>
        </button>
      ))}

      <div className="mx-1 h-4 w-px bg-slate-200" />

      <button
        type="button"
        onClick={onToggleSimplexLens}
        title="Toggle live Simplex Polytope overlay on canvas"
        className={`flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-medium transition ${
          showSimplexLens
            ? 'bg-indigo-600 text-white shadow-xs'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Triangle className="h-3.5 w-3.5" />
        <span>Simplex</span>
      </button>

      <button
        type="button"
        onClick={() => void fitView({ padding: 0.25, maxZoom: 1, duration: 280 })}
        title="Fit topology to viewport"
        className="flex items-center rounded-xl p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
      >
        <Maximize2 className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={onToggleMiniMap}
        title="Toggle canvas minimap"
        className={`flex items-center rounded-xl p-1.5 transition ${
          showMiniMap
            ? 'bg-slate-900 text-white'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <MapIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
