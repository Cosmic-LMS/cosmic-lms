'use client'

import { CheckCircle, XCircle } from 'lucide-react'

interface GradeSliderProps {
  score: number
  passThreshold: number
  isPassing: boolean
  onChange: (score: number) => void
}

export function GradeSlider({ score, passThreshold, isPassing, onChange }: GradeSliderProps) {
  return (
    <>
      <div className="flex items-center gap-2 mb-4">
        <span className={`text-4xl font-bold ${isPassing ? 'text-emerald-400' : 'text-amber-400'}`}>
          {score}%
        </span>
        {isPassing ? (
          <CheckCircle className="w-6 h-6 text-emerald-400" />
        ) : (
          <XCircle className="w-6 h-6 text-amber-400" />
        )}
      </div>

      {/* Slider */}
      <div className="relative select-none">
        <input
          type="range"
          min="0"
          max="100"
          value={score}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full h-3 bg-slate-700 rounded-full appearance-none cursor-pointer touch-none
            [&::-webkit-slider-thumb]:appearance-none
            [&::-webkit-slider-thumb]:w-6
            [&::-webkit-slider-thumb]:h-6
            [&::-webkit-slider-thumb]:rounded-full
            [&::-webkit-slider-thumb]:bg-white
            [&::-webkit-slider-thumb]:shadow-lg
            [&::-webkit-slider-thumb]:cursor-pointer
            [&::-webkit-slider-thumb]:hover:scale-110
            [&::-webkit-slider-thumb]:active:scale-105
            [&::-moz-range-thumb]:w-6
            [&::-moz-range-thumb]:h-6
            [&::-moz-range-thumb]:rounded-full
            [&::-moz-range-thumb]:bg-white
            [&::-moz-range-thumb]:border-0
            [&::-moz-range-thumb]:shadow-lg
            [&::-moz-range-thumb]:cursor-pointer"
          style={{
            background: `linear-gradient(to right, ${isPassing ? '#10b981' : '#f59e0b'} 0%, ${isPassing ? '#10b981' : '#f59e0b'} ${score}%, #334155 ${score}%, #334155 100%)`
          }}
        />
        {/* Threshold Marker */}
        <div
          className="absolute top-1/2 -translate-y-1/2 w-0.5 h-5 bg-white/50 pointer-events-none"
          style={{ left: `${passThreshold}%` }}
        />
      </div>

      <div className="flex items-center justify-between mt-2 text-xs text-slate-500">
        <span>0%</span>
        <span>100%</span>
      </div>
    </>
  )
}
