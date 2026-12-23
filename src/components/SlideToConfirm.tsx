import { PointerEvent, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';

interface SlideToConfirmProps {
  label: string;
  onConfirm: () => void;
  tone?: 'lime' | 'emerald' | 'amber';
  disabled?: boolean;
}

export function SlideToConfirm({
  label,
  onConfirm,
  tone = 'lime',
  disabled = false,
}: SlideToConfirmProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const [dragPx, setDragPx] = useState(0);
  const [maxPx, setMaxPx] = useState(0);
  const [confirmed, setConfirmed] = useState(false);

  const thumbSize = 46;

  const updateMax = () => {
    const el = trackRef.current;
    if (!el) return 0;
    const m = Math.max(0, el.clientWidth - thumbSize - 8);
    setMaxPx(m);
    return m;
  };

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || confirmed) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    startXRef.current = e.clientX - dragPx;
    updateMax();
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current || disabled || confirmed) return;
    const m = maxPx || updateMax();
    const next = Math.max(0, Math.min(m, e.clientX - startXRef.current));
    setDragPx(next);
  };

  const finishDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const m = maxPx || updateMax();
    if (m > 0 && dragPx >= m * 0.72) {
      setDragPx(m);
      setConfirmed(true);
      window.setTimeout(() => {
        onConfirm();
        setDragPx(0);
        setConfirmed(false);
      }, 160);
    } else {
      setDragPx(0);
    }
  };

  const toneClasses =
    tone === 'emerald'
      ? {
          track: 'bg-emerald-950/90 border-emerald-500/40',
          fill: 'bg-emerald-500/30',
          thumb: 'bg-emerald-400 text-emerald-950',
          text: 'text-emerald-100',
        }
      : tone === 'amber'
      ? {
          track: 'bg-amber-950/90 border-amber-500/40',
          fill: 'bg-amber-500/30',
          thumb: 'bg-amber-400 text-amber-950',
          text: 'text-amber-100',
        }
      : {
          track: 'bg-slate-950 border-[#A7F432]/40',
          fill: 'bg-[#A7F432]/25',
          thumb: 'bg-[#A7F432] text-slate-950',
          text: 'text-white',
        };

  const pct = maxPx > 0 ? Math.min(1, dragPx / maxPx) : 0;

  return (
    <div
      ref={trackRef}
      className={`relative flex h-[54px] w-full select-none items-center overflow-hidden rounded-full border p-1 ${toneClasses.track} ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      {/* Progress wash */}
      <div
        className={`pointer-events-none absolute inset-y-0 left-0 ${toneClasses.fill} ${
          draggingRef.current ? '' : 'transition-all duration-200'
        }`}
        style={{ width: dragPx + thumbSize + 4 }}
      />

      {/* Centered guidance label */}
      <div
        className={`pointer-events-none w-full pl-12 pr-4 text-center text-xs font-extrabold tracking-wide ${toneClasses.text}`}
        style={{ opacity: Math.max(0.2, 1 - pct * 1.1) }}
      >
        {label}
      </div>

      {/* Draggable swipe thumb */}
      <button
        type="button"
        disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onDoubleClick={() => {
          if (!disabled && !confirmed) onConfirm();
        }}
        aria-label={label}
        style={{ transform: `translateX(${dragPx}px)` }}
        className={`absolute left-1 flex h-[46px] w-[46px] touch-none items-center justify-center rounded-full shadow-lg cursor-grab active:cursor-grabbing ${
          draggingRef.current ? '' : 'transition-transform duration-200'
        } ${toneClasses.thumb}`}
      >
        <ChevronRight className="h-5 w-5" strokeWidth={3} />
      </button>
    </div>
  );
}
