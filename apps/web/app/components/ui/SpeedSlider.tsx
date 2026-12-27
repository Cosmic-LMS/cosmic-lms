'use client';

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

interface SpeedSliderProps {
  /** Allowed speeds in ascending order; the slider snaps to them */
  rates: number[];
  value: number;
  onChange: (rate: number) => void;
  label: string;
}

/**
 * Playback-speed slider built on pointer events instead of <input type="range">:
 * iOS Safari ignores taps on a range track and its tiny thumb is hard to drag.
 * Here a tap anywhere on the 24px-tall hit area jumps to the nearest speed and
 * dragging works with mouse, touch and pen alike.
 */
export function SpeedSlider({ rates, value, onChange, label }: SpeedSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const last = rates.length - 1;
  const rateAt = (i: number) => rates[Math.max(0, Math.min(last, i))] ?? value;
  const index = rates.reduce(
    (best, r, i) => (Math.abs(r - value) < Math.abs(rateAt(best) - value) ? i : best),
    0,
  );
  const current = rateAt(index);
  const percent = last > 0 ? (index / last) * 100 : 0;

  const select = (i: number) => {
    const rate = rateAt(i);
    if (Math.abs(rate - value) > 0.001) onChange(rate);
  };

  const selectAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    select(Math.round(ratio * last));
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    selectAt(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging) selectAt(e.clientX);
  };

  const stopDragging = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 } as Record<string, number>)[e.key];
    if (step !== undefined) select(index + step);
    else if (e.key === 'Home') select(0);
    else if (e.key === 'End') select(last);
    else return;
    e.preventDefault();
  };

  return (
    <div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={rateAt(0)}
        aria-valuemax={rateAt(last)}
        aria-valuenow={current}
        aria-valuetext={`${current}x`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onKeyDown={handleKeyDown}
        className="group/speed relative h-6 cursor-pointer select-none touch-none outline-none"
      >
        <div ref={trackRef} className="absolute inset-x-1.5 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-white/20">
          <div className="absolute inset-y-0 left-0 rounded-full bg-indigo-500" style={{ width: `${percent}%` }} />
          {rates.map((r, i) => (
            <span
              key={r}
              className={`absolute top-1/2 w-1 h-1 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                i <= index ? 'bg-white/60' : 'bg-white/30'
              }`}
              style={{ left: `${last > 0 ? (i / last) * 100 : 0}%` }}
            />
          ))}
          <span
            className={`absolute top-1/2 w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500 shadow ring-2 ring-white/80 transition-transform group-focus-visible/speed:ring-indigo-300 ${
              dragging ? 'scale-125' : 'group-hover/speed:scale-110'
            }`}
            style={{ left: `${percent}%` }}
          />
        </div>
      </div>
      <div className="flex justify-between mt-0.5 px-0.5">
        <span className="text-[10px] text-slate-500">{rateAt(0)}x</span>
        <span className="text-[10px] text-slate-500">{rateAt(last)}x</span>
      </div>
    </div>
  );
}
