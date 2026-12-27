'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Construction } from 'lucide-react';
import { FeatureFlag } from '@/app/types';

interface FeatureFlagToggleProps {
  flag: FeatureFlag;
  icon: React.ReactNode;
  title: string;
  description: string;
  onToggle: (key: string, enabled: boolean) => Promise<void>;
  isSaving: boolean;
  disabled?: boolean;
  isMaster?: boolean;
  isWip?: boolean;
}

export function FeatureFlagToggle({ 
  flag, 
  icon, 
  title, 
  description, 
  onToggle, 
  isSaving, 
  disabled = false, 
  isMaster = false, 
  isWip = false 
}: FeatureFlagToggleProps) {
  const tSettings = useTranslations('settings');
  const [isToggling, setIsToggling] = useState(false);

  const handleToggle = async () => {
    if (disabled || isWip) return;
    setIsToggling(true);
    try {
      await onToggle(flag.key, !flag.enabled);
    } finally {
      setIsToggling(false);
    }
  };

  const isDisabledState = disabled || isToggling || isSaving || isWip;

  return (
    <div className={`flex items-center justify-between p-4 rounded-xl transition-colors ${
      isMaster 
        ? 'bg-gradient-to-r from-indigo-950/50 to-purple-950/50 border-2 border-indigo-500/30' 
        : 'bg-[var(--cosmic-bg-card)]/50 border border-slate-800 hover:border-slate-700'
    } ${disabled || isWip ? 'opacity-50' : ''}`}>
      <div className="flex items-center gap-4">
        <div className={`p-3 rounded-xl ${
          isWip
            ? 'bg-amber-900/20 text-amber-500'
            : flag.enabled 
              ? isMaster ? 'bg-indigo-600/30 text-indigo-300' : 'bg-indigo-600/20 text-indigo-400' 
              : 'bg-slate-800 text-slate-500'
        }`}>
          {isWip ? <Construction className="w-5 h-5" /> : icon}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h3 className={`font-medium ${isMaster ? 'text-lg text-white' : 'text-white'}`}>{title}</h3>
            {isWip && (
              <span className="px-2 py-0.5 text-xs font-medium bg-amber-900/30 text-amber-400 rounded-full border border-amber-500/20">
                {tSettings('school.modules.wip')}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400">{description}</p>
        </div>
      </div>
      <button
        onClick={handleToggle}
        disabled={isDisabledState}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-slate-900 ${
          flag.enabled ? 'bg-indigo-600' : 'bg-slate-700'
        } ${isDisabledState ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            flag.enabled ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
        {isToggling && (
          <span className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="w-3 h-3 animate-spin text-white" />
          </span>
        )}
      </button>
    </div>
  );
}
