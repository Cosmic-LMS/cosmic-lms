'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Power } from 'lucide-react';
import { FeatureFlag } from '@/app/types';
import { FeatureFlagToggle } from './FeatureFlagToggle';

interface SubFeatureConfig {
  key: string;
  icon: React.ReactNode;
  titleKey: string;
  descriptionKey: string;
}

interface ModuleSectionProps {
  icon: React.ReactNode;
  iconColor: string;
  titleKey: string;
  descriptionKey: string;
  masterFlag: FeatureFlag | undefined;
  masterDescriptionKey: string;
  subFeatures: SubFeatureConfig[];
  flags: FeatureFlag[];
  onToggle: (key: string, enabled: boolean) => Promise<void>;
  isSaving: boolean;
  isWipFlag: (key: string) => boolean;
  isMasterWip?: boolean;
  variant?: 'default' | 'cloud';
}

export function ModuleSection({
  icon,
  iconColor,
  titleKey,
  descriptionKey,
  masterFlag,
  masterDescriptionKey,
  subFeatures,
  flags,
  onToggle,
  isSaving,
  isWipFlag,
  isMasterWip = false,
  variant = 'default',
}: ModuleSectionProps) {
  const tSettings = useTranslations('settings');
  
  const isMasterEnabled = masterFlag?.enabled ?? true;
  const getFlag = (key: string) => flags.find((f) => f.key === key);

  const containerClass = variant === 'cloud'
    ? 'bg-gradient-to-br from-purple-950/30 to-indigo-950/30 border border-purple-500/20 rounded-2xl p-6'
    : 'bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-6';

  return (
    <div className={containerClass}>
      <div className="mb-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <span className={iconColor}>{icon}</span>
          {tSettings(titleKey)}
        </h2>
        <p className="text-slate-400 text-sm mt-1">{tSettings(descriptionKey)}</p>
      </div>

      <div className="space-y-3">
        {/* Master Switch */}
        {masterFlag && (
          <FeatureFlagToggle
            flag={masterFlag}
            icon={<Power className="w-5 h-5" />}
            title={tSettings('school.modules.masterSwitch')}
            description={tSettings(masterDescriptionKey)}
            onToggle={onToggle}
            isSaving={isSaving}
            isMaster={true}
            isWip={isMasterWip}
          />
        )}

        {/* Disabled hint */}
        {!isMasterEnabled && (
          <div className="px-4 py-2 bg-amber-950/30 border border-amber-500/20 rounded-lg">
            <p className="text-sm text-amber-300">{tSettings('school.modules.disabledHint')}</p>
          </div>
        )}
        
        {/* Sub-features */}
        <div className={`space-y-2 ${!isMasterEnabled ? 'pl-4 border-l-2 border-slate-800' : ''}`}>
          {subFeatures.map((config) => {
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
                disabled={!isMasterEnabled}
                isWip={isWipFlag(config.key)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
