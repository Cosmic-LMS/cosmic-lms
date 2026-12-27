'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Flame, Zap } from 'lucide-react';
import { getMomentum, type MomentumState, type MomentumLevel } from '@/app/api/momentum';
import { useFeatureFlag } from '@/app/contexts/FeatureFlagsContext';
import { FEATURE_FLAG_KEYS } from '@/app/api/settings';

const LEVEL_CONFIG: Record<MomentumLevel, {
  flame: string;
  bar: string;
  accent: string;
  bg: string;
}> = {
  cold: {
    flame: 'text-indigo-400',
    bar: 'bg-gradient-to-r from-indigo-500 to-indigo-400',
    accent: 'text-indigo-400',
    bg: 'from-indigo-900/10 to-slate-900/30',
  },
  warm: {
    flame: 'text-amber-400',
    bar: 'bg-gradient-to-r from-amber-500 to-amber-400',
    accent: 'text-amber-400',
    bg: 'from-amber-900/10 to-slate-900/30',
  },
  hot: {
    flame: 'text-orange-400',
    bar: 'bg-gradient-to-r from-orange-500 to-orange-400',
    accent: 'text-orange-400',
    bg: 'from-orange-900/10 to-slate-900/30',
  },
  blazing: {
    flame: 'text-red-400',
    bar: 'bg-gradient-to-r from-red-500 via-orange-400 to-yellow-400',
    accent: 'text-red-400',
    bg: 'from-red-900/10 via-orange-900/5 to-slate-900/30',
  },
};

export const MomentumCard: React.FC = () => {
  const t = useTranslations('momentum');
  const enabled = useFeatureFlag(FEATURE_FLAG_KEYS.GAMIFICATION_DRIVE);
  const [state, setState] = useState<MomentumState | null>(null);

  useEffect(() => {
    if (enabled) getMomentum().then(setState);
  }, [enabled]);

  if (!enabled || !state) return null;

  const config = LEVEL_CONFIG[state.level];

  return (
    <div className={`bg-gradient-to-r ${config.bg} border border-slate-800 rounded-xl p-6`}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${state.level === 'cold' ? 'bg-slate-800/50' : 'bg-slate-800/30'}`}>
            <Flame className={`w-6 h-6 ${config.flame} ${state.level === 'blazing' ? 'animate-pulse' : ''}`} />
          </div>
          <div>
            <h3 className="text-sm font-medium text-slate-300">{t('title')}</h3>
            <span className={`text-xs font-medium ${config.accent}`}>
              {t(`levels.${state.level}`)}
            </span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-white tabular-nums">{state.momentum}</div>
          <div className="text-xs text-slate-500">/ 100</div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-3 bg-slate-800 rounded-full overflow-hidden mb-3">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${config.bar}`}
          style={{ width: `${state.momentum}%` }}
        />
      </div>

      {/* Streak info */}
      <div className="flex items-center gap-2 text-sm">
        <Zap className="w-3.5 h-3.5 text-slate-500" />
        <span className="text-slate-400">
          {state.dayStreak > 0
            ? t('streakActive', { days: state.dayStreak })
            : t('streakNone')
          }
        </span>
      </div>
    </div>
  );
};
