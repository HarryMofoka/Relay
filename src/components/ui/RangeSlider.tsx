"use client";

import { useCallback, useRef, useState } from "react";

interface RangeSliderProps {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  helperText?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

/**
 * Custom-made Obsidian & Liquid-Glass Range Slider (zero native <input type="range">).
 * Supports smooth pointer/touch drag, click-to-seek, WCAG keyboard controls
 * (ArrowLeft/Right/Up/Down, PageUp/PageDown, Home, End), and >=44px mobile touch ergonomics.
 */
export function RangeSlider({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  helperText,
  disabled = false,
  onChange,
}: RangeSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.min(max, Math.max(min, value));
  const span = max > min ? max - min : 1;
  const percent = ((clamped - min) / span) * 100;

  const snapValue = useCallback(
    (raw: number) => {
      const bounded = Math.min(max, Math.max(min, raw));
      const stepped = Math.round((bounded - min) / step) * step + min;
      return Math.min(max, Math.max(min, stepped));
    },
    [min, max, step]
  );

  const updateFromClientX = useCallback(
    (clientX: number) => {
      if (disabled || !trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const next = snapValue(min + ratio * (max - min));
      if (next !== value) {
        onChange(next);
      }
    },
    [disabled, min, max, snapValue, value, onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const bigStep = Math.max(step, Math.round((max - min) / 10));
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = snapValue(clamped + step);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = snapValue(clamped - step);
    else if (e.key === "PageUp") next = snapValue(clamped + bigStep);
    else if (e.key === "PageDown") next = snapValue(clamped - bigStep);
    else if (e.key === "Home") next = min;
    else if (e.key === "End") next = max;

    if (next !== null) {
      e.preventDefault();
      if (next !== value) onChange(next);
    }
  };

  const labelId = id ? `${id}-label` : undefined;

  return (
    <div className={`space-y-2 select-none ${disabled ? "opacity-45" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <span
          id={labelId}
          className="text-[11px] font-mono uppercase tracking-[0.15em] text-white/45"
        >
          {label}
        </span>
        <span
          className={`text-xs font-mono px-2.5 py-0.5 rounded-full border transition-colors ${
            dragging
              ? "border-white/50 bg-white text-black font-semibold"
              : "border-white/[0.14] bg-white/[0.04] text-white"
          }`}
        >
          {clamped}
          {unit ? ` ${unit}` : ""}
        </span>
      </div>

      {/* Custom Touch-Friendly Interactive Track (>=44px hit height) */}
      <div
        ref={trackRef}
        id={id}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-labelledby={labelId}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        aria-valuetext={`${clamped}${unit ? ` ${unit}` : ""}`}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className={`relative h-11 flex items-center touch-none outline-none group ${
          disabled ? "cursor-not-allowed" : "cursor-pointer"
        }`}
      >
        {/* Rail */}
        <div className="relative w-full h-2 rounded-full bg-white/[0.08] border border-white/[0.1] overflow-hidden shadow-[inset_0_1px_2px_rgba(0,0,0,0.85)]">
          {/* Active Illuminated Fill */}
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-white/55 via-white/85 to-white transition-[width] duration-75"
            style={{ width: `${percent}%` }}
          />
          {/* Subtle Precision Ticks */}
          <div className="absolute inset-0 flex items-center justify-between px-2 pointer-events-none">
            {[0, 1, 2, 3, 4].map((tick) => (
              <span key={tick} className="w-px h-1 bg-black/35" />
            ))}
          </div>
        </div>

        {/* Custom Liquid-Glass Thumb */}
        <div
          aria-hidden="true"
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-6 h-6 rounded-full flex items-center justify-center transition-transform duration-150 ${
            dragging
              ? "scale-115 shadow-[0_0_24px_4px_rgba(255,255,255,0.4)]"
              : "group-hover:scale-108 group-focus-visible:ring-2 group-focus-visible:ring-white/60 shadow-[0_4px_14px_rgba(0,0,0,0.8)]"
          } bg-white border border-white/80`}
          style={{ left: `${percent}%` }}
        >
          <span className="w-2 h-2 rounded-full bg-black/85" />
        </div>
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-white/35">
        <span>
          {min}
          {unit ? ` ${unit}` : ""}
        </span>
        {helperText && <span className="text-white/45 truncate px-2">{helperText}</span>}
        <span>
          {max}
          {unit ? ` ${unit}` : ""}
        </span>
      </div>
    </div>
  );
}
