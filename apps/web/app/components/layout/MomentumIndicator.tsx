'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { Flame } from 'lucide-react';
import { getMomentum, type MomentumState } from '@/app/api/momentum';
import { useFeatureFlag } from '@/app/contexts/FeatureFlagsContext';
import { FEATURE_FLAG_KEYS } from '@/app/api/settings';

/** Dispatch this from anywhere to trigger momentum refresh + animation */
export const MOMENTUM_EVENT = 'momentum:activity';

export type MomentumIntensity = 'small' | 'large';

/**
 * Fire momentum event with optional source coordinates and intensity.
 * 'small' = subtle golden glow (tests/quizzes)
 * 'large' = full fire particles (lesson completion, homework)
 */
export function dispatchMomentumEvent(
  source?: { x: number; y: number } | MouseEvent,
  intensity: MomentumIntensity = 'large'
) {
  let x: number | undefined;
  let y: number | undefined;

  if (source) {
    if (source instanceof MouseEvent) {
      x = source.clientX;
      y = source.clientY;
    } else {
      x = source.x;
      y = source.y;
    }
  }

  window.dispatchEvent(new CustomEvent(MOMENTUM_EVENT, { detail: { x, y, intensity } }));
}

const LEVEL_STYLES = {
  cold: {
    flame: 'text-indigo-400',
    bg: 'bg-indigo-900/20',
    bar: 'bg-gradient-to-r from-indigo-500 to-indigo-400',
    glow: '',
    particleColor: 'text-indigo-400',
    particleGlow: 'rgba(129, 140, 248, 0.8)',
  },
  warm: {
    flame: 'text-amber-400',
    bg: 'bg-amber-900/20',
    bar: 'bg-gradient-to-r from-amber-500 to-amber-400',
    glow: '',
    particleColor: 'text-amber-400',
    particleGlow: 'rgba(251, 191, 36, 0.8)',
  },
  hot: {
    flame: 'text-orange-400',
    bg: 'bg-orange-900/20',
    bar: 'bg-gradient-to-r from-orange-500 to-orange-400',
    glow: 'drop-shadow-[0_0_6px_rgba(251,146,60,0.5)]',
    particleColor: 'text-orange-400',
    particleGlow: 'rgba(251, 146, 60, 0.9)',
  },
  blazing: {
    flame: 'text-red-400',
    bg: 'bg-red-900/20',
    bar: 'bg-gradient-to-r from-red-500 via-orange-400 to-yellow-400',
    glow: 'drop-shadow-[0_0_8px_rgba(248,113,113,0.6)]',
    particleColor: 'text-red-400',
    particleGlow: 'rgba(248, 113, 113, 0.9)',
  },
} as const;

interface Particle {
  id: number;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  delay: number;
  size: number;
  intensity: MomentumIntensity;
}

let particleId = 0;

export const MomentumIndicator: React.FC = () => {
  const t = useTranslations('momentum');
  const enabled = useFeatureFlag(FEATURE_FLAG_KEYS.GAMIFICATION_DRIVE);
  const [state, setState] = useState<MomentumState | null>(null);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [bump, setBump] = useState(false);
  const [mounted, setMounted] = useState(false);
  const indicatorRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMounted(true); }, []);

  // Initial fetch
  useEffect(() => {
    if (enabled) getMomentum().then(setState);
  }, [enabled]);

  // Spawn particles from source point toward the indicator
  const spawnParticles = useCallback((sourceX?: number, sourceY?: number, intensity: MomentumIntensity = 'large') => {
    if (!indicatorRef.current) return;

    const rect = indicatorRef.current.getBoundingClientRect();
    const targetCenterX = rect.left + rect.width / 2;
    const targetCenterY = rect.top + rect.height / 2;

    // Default source: center-left of viewport
    const baseX = sourceX ?? window.innerWidth * 0.4;
    const baseY = sourceY ?? window.innerHeight * 0.5;

    const isSmall = intensity === 'small';
    const count = isSmall ? 4 : 10;
    const sizeMin = isSmall ? 6 : 22;
    const sizeMax = isSmall ? 12 : 40;
    const spreadRadius = isSmall ? 15 : 30;
    const spreadRandom = isSmall ? 20 : 50;

    const newParticles: Particle[] = Array.from({ length: count }, (_, i) => {
      const size = sizeMin + Math.random() * (sizeMax - sizeMin);
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spread = spreadRadius + Math.random() * spreadRandom;
      const startX = baseX + Math.cos(angle) * spread - size / 2;
      const startY = baseY + Math.sin(angle) * spread - size / 2;

      return {
        id: ++particleId,
        startX,
        startY,
        offsetX: targetCenterX - startX - size / 2,
        offsetY: targetCenterY - startY - size / 2,
        delay: i * (isSmall ? 30 : 40),
        size,
        intensity,
      };
    });

    setParticles((prev) => [...prev, ...newParticles]);

    const lifetime = isSmall ? 1200 : 1600;
    setTimeout(() => {
      setParticles((prev) => prev.filter((p) => !newParticles.includes(p)));
    }, lifetime);

    // Bump indicator when particles arrive
    setTimeout(() => {
      setBump(true);
      setTimeout(() => setBump(false), 500);
    }, isSmall ? 400 : 600);
  }, []);

  // Listen for momentum events
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      spawnParticles(detail?.x, detail?.y, detail?.intensity || 'large');
      setTimeout(() => {
        getMomentum().then(setState);
      }, 1000);
    };

    window.addEventListener(MOMENTUM_EVENT, handler);
    return () => window.removeEventListener(MOMENTUM_EVENT, handler);
  }, [spawnParticles]);

  if (!enabled || !state) return null;

  const styles = LEVEL_STYLES[state.level];

  // Particles rendered via portal to document.body (escapes backdrop-blur containing block)
  const particlesPortal = mounted && particles.length > 0 && createPortal(
    <div className="fixed inset-0 pointer-events-none" style={{ zIndex: 99999 }}>
      {particles.map((p) => (
        <div
          key={p.id}
          style={{
            position: 'absolute',
            left: p.startX,
            top: p.startY,
            width: p.size,
            height: p.size,
            animationName: p.intensity === 'small' ? 'momentum-fly-soft' : 'momentum-fly',
            animationDuration: p.intensity === 'small' ? '0.7s' : '0.85s',
            animationTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
            animationFillMode: 'forwards',
            animationDelay: `${p.delay}ms`,
            opacity: 0,
            '--fly-x': `${p.offsetX}px`,
            '--fly-y': `${p.offsetY}px`,
          } as React.CSSProperties}
        >
          {p.intensity === 'small' ? (
            /* Golden glow dot */
            <div
              className="rounded-full"
              style={{
                width: p.size,
                height: p.size,
                background: 'radial-gradient(circle, rgba(253,224,71,0.9) 0%, rgba(251,191,36,0.4) 60%, transparent 100%)',
                boxShadow: '0 0 8px 2px rgba(251,191,36,0.5)',
              }}
            />
          ) : (
            /* Full fire particle */
            <>
              <Flame
                style={{ width: p.size, height: p.size }}
                className={styles.particleColor}
                strokeWidth={2.5}
              />
              <div
                className="absolute rounded-full blur-md"
                style={{
                  width: p.size * 1.6,
                  height: p.size * 1.6,
                  top: -(p.size * 0.3),
                  left: -(p.size * 0.3),
                  backgroundColor: styles.particleGlow,
                  opacity: 0.5,
                }}
              />
            </>
          )}
        </div>
      ))}
    </div>,
    document.body
  );

  return (
    <>
      <style jsx global>{`
        @keyframes momentum-fly {
          0% {
            transform: translate(0, 0) scale(1.4) rotate(-15deg);
            opacity: 1;
          }
          50% {
            opacity: 1;
          }
          100% {
            transform: translate(var(--fly-x), var(--fly-y)) scale(0.15) rotate(15deg);
            opacity: 0;
          }
        }
        @keyframes momentum-fly-soft {
          0% {
            transform: translate(0, 0) scale(1);
            opacity: 0.8;
          }
          40% {
            opacity: 0.6;
          }
          100% {
            transform: translate(var(--fly-x), var(--fly-y)) scale(0.3);
            opacity: 0;
          }
        }
        @keyframes momentum-bump {
          0% { transform: scale(1); }
          30% { transform: scale(1.4); }
          60% { transform: scale(0.9); }
          100% { transform: scale(1); }
        }
      `}</style>

      {particlesPortal}

      <div
        ref={indicatorRef}
        className="relative group"
        title={t('tooltip', { value: state.momentum, streak: state.dayStreak })}
      >
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-700/50 ${styles.bg} transition-all`}
          style={bump ? { animation: 'momentum-bump 0.5s ease-out' } : undefined}
        >
          <Flame
            className={`w-4 h-4 ${styles.flame} ${styles.glow} ${state.level === 'blazing' ? 'animate-pulse' : ''}`}
          />
          <span className="text-sm font-medium text-slate-200 tabular-nums">{state.momentum}</span>

          {state.dayStreak > 0 && (
            <span className="text-xs text-slate-500 ml-0.5">
              {state.dayStreak}{t('dayAbbr')}
            </span>
          )}
        </div>

        {/* Hover tooltip with progress bar */}
        <div className="absolute top-full right-0 mt-2 w-56 p-3 bg-[var(--cosmic-bg-card)] border border-slate-700 rounded-lg shadow-xl opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity z-50">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-300">{t('title')}</span>
            <span className={`text-xs font-medium ${styles.flame}`}>
              {t(`levels.${state.level}`)}
            </span>
          </div>

          <div className="h-2 bg-slate-800 rounded-full overflow-hidden mb-2">
            <div
              className={`h-full rounded-full transition-all duration-500 ${styles.bar}`}
              style={{ width: `${state.momentum}%` }}
            />
          </div>

          <div className="text-xs text-slate-500">
            {state.dayStreak > 0
              ? t('streakActive', { days: state.dayStreak })
              : t('streakNone')
            }
          </div>
        </div>
      </div>
    </>
  );
};
