'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { FeatureFlag } from '@/app/types';
import { FeatureFlagToggle } from './FeatureFlagToggle';

interface ModuleConfig {
  key: string;
  icon: React.ReactNode;
  titleKey: string;
  descriptionKey: string;
  isWip?: boolean;
}

interface StandaloneModulesSectionProps {
  titleKey: string;
  descriptionKey: string;
  modules: ModuleConfig[];
  flags: FeatureFlag[];
  onToggle: (key: string, enabled: boolean) => Promise<void>;
  isSaving: boolean;
  variant?: 'default' | 'cloud';
  icon?: React.ReactNode;
  iconColor?: string;
}

export function StandaloneModulesSection({
  titleKey,
  descriptionKey,
  modules,
  flags,
  onToggle,
  isSaving,
  variant = 'default',
  icon,
  iconColor,
}: StandaloneModulesSectionProps) {
  const tSettings = useTranslations('settings');
  
  const getFlag = (key: string) => flags.find((f) => f.key === key);

  const containerClass = variant === 'cloud'
    ? 'bg-gradient-to-br from-purple-950/30 to-indigo-950/30 border border-purple-500/20 rounded-2xl p-6'
    : 'bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-6';

  return (
    <div className={containerClass}>
      <div className="mb-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          {icon && <span className={iconColor}>{icon}</span>}
          {tSettings(titleKey)}
        </h2>
        <p className="text-slate-400 text-sm mt-1">{tSettings(descriptionKey)}</p>
      </div>

      <div className="space-y-2">
        {modules.map((config) => {
          const flag = getFlag(config.key);
          if (!flag) return null;
          return (
            <FeatureFlagToggle
              key={config.key}
              flag={flag}
              icon={config.icon}
              title={tSettings(config.titleKey)}
              description={tSettings(config.descriptionKey)}
              onToggle={onToggle}
              isSaving={isSaving}
              isWip={config.isWip}
            />
          );
        })}
      </div>
    </div>
  );
}
