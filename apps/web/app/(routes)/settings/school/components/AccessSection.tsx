'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { UserPlus, Loader2, Check, AlertCircle } from 'lucide-react';
import { BrandingSettings, updateRegistrationSettings } from '@/app/api/settings';
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext';

interface AccessSectionProps {
  brandingForm: BrandingSettings;
  setBrandingForm: React.Dispatch<React.SetStateAction<BrandingSettings>>;
}

export function AccessSection({ brandingForm, setBrandingForm }: AccessSectionProps) {
  const tSettings = useTranslations('settings');
  const { refresh: refreshSchoolSettings } = useSchoolSettings();
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');

  const handleToggle = async () => {
    const newValue = brandingForm.publicRegistrationEnabled === false;

    // Optimistically update UI
    setBrandingForm(prev => ({ ...prev, publicRegistrationEnabled: newValue }));
    setIsSaving(true);
    setStatus('idle');

    try {
      await updateRegistrationSettings(newValue);
      await refreshSchoolSettings();
      setStatus('saved');
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to update registration settings:', error);
      // Revert on error
      setBrandingForm(prev => ({ ...prev, publicRegistrationEnabled: !newValue }));
      setStatus('error');
      setTimeout(() => setStatus('idle'), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
        {/* Public Registration Toggle */}
        <div className="flex items-center justify-between p-4 bg-slate-800/50 border border-slate-700 rounded-xl">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-700/50 rounded-lg">
              <UserPlus className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-sm font-medium text-white">{tSettings('school.branding.publicRegistration')}</h3>
              <p className="text-xs text-slate-400">{tSettings('school.branding.publicRegistrationHint')}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* Status indicator */}
            {isSaving && (
              <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />
            )}
            {status === 'saved' && (
              <span className="flex items-center gap-1 text-emerald-400 text-xs">
                <Check className="w-4 h-4" />
                {tSettings('school.saved')}
              </span>
            )}
            {status === 'error' && (
              <span className="flex items-center gap-1 text-red-400 text-xs">
                <AlertCircle className="w-4 h-4" />
                {tSettings('school.error')}
              </span>
            )}

            {/* Toggle */}
            <button
              type="button"
              onClick={handleToggle}
              disabled={isSaving}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 ${
                brandingForm.publicRegistrationEnabled !== false ? 'bg-indigo-600' : 'bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  brandingForm.publicRegistrationEnabled !== false ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
    </div>
  );
}
