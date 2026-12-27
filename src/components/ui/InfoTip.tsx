import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';

interface InfoTipProps {
  title?: string;
  content: string;
  className?: string;
}

/**
 * Portal-rendered (i) hover/focus documentation tooltip that never clips inside scrollable drawers.
 */
export function InfoTip({ title, content, className = '' }: InfoTipProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    placement: 'above' | 'below';
  } | null>(null);

  useEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const tipWidth = 264;
    const margin = 12;

    let left = rect.left + rect.width / 2 - tipWidth / 2;
    left = Math.max(margin, Math.min(window.innerWidth - tipWidth - margin, left));

    const spaceAbove = rect.top;
    const placement = spaceAbove > 140 ? 'above' : 'below';
    const top = placement === 'above' ? rect.top - 8 : rect.bottom + 8;

    setCoords({ top, left, placement });
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={title ? `Help: ${title}` : 'More info'}
        className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400/50 ${className}`}
      >
        <Info className="h-3 w-3" />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: 264,
              transform: coords.placement === 'above' ? 'translateY(-100%)' : 'none',
              zIndex: 9999,
            }}
            className="pointer-events-none rounded-lg border border-slate-700/80 bg-slate-900/96 px-3 py-2 text-[11px] leading-relaxed text-slate-100 shadow-xl backdrop-blur-sm"
          >
            {title && <div className="mb-0.5 font-semibold text-white">{title}</div>}
            <div className="text-slate-200">{content}</div>
          </div>,
          document.body
        )}
    </>
  );
}

export function FieldLabel({
  label,
  tip,
  tipTitle,
}: {
  label: string;
  tip: string;
  tipTitle?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
      <span>{label}</span>
      <InfoTip title={tipTitle ?? label} content={tip} />
    </span>
  );
}
