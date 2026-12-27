'use client';

import React from 'react';

interface LessonProgressBarProps {
  progress: number;
}

/**
 * Progress bar at the bottom of the screen
 */
export function LessonProgressBar({ progress }: LessonProgressBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 h-1 bg-[var(--cosmic-bg-card)]/80 backdrop-blur border-t border-white/10">
      <div
        className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-500 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
