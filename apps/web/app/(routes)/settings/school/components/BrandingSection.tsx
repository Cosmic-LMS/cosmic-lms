'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Type, Loader2, Check, AlertCircle, RotateCcw, Image as ImageIcon, X, Pencil, Sun } from 'lucide-react';
import { BrandingSettings } from '@/app/api/settings';
import { ImageUploadInput } from '@/app/components/ui/ImageUploadInput';
import { TimezoneSelect } from '@/app/components/ui/TimezoneSelect';
import { loadCloudComponent } from '@/app/utils/load-cloud-component';

// Dynamically load SlugField from cloud folder
const SlugField = loadCloudComponent('settings/SlugField');

type LogoMode = 'text' | 'image';

interface BrandingSectionProps {
  brandingForm: BrandingSettings;
  setBrandingForm: React.Dispatch<React.SetStateAction<BrandingSettings>>;
  onSave: () => Promise<void>;
  onReset: () => Promise<void>;
  isSaving: boolean;
  status: 'idle' | 'saving' | 'saved' | 'error';
  tenantId: string;
  isCloudEdition?: boolean;
}

export function BrandingSection({
  brandingForm,
  setBrandingForm,
  onSave,
  onReset,
  isSaving,
  status,
  tenantId,
  isCloudEdition = false
}: BrandingSectionProps) {
  const tSettings = useTranslations('settings');
  const [isEditingIcon, setIsEditingIcon] = useState(false);
  const [isEditingLogo, setIsEditingLogo] = useState(false);
  const [isEditingLogoLight, setIsEditingLogoLight] = useState(false);
  // Determine initial logo mode based on whether schoolLogo is set
  const [logoMode, setLogoMode] = useState<LogoMode>(brandingForm.schoolLogo ? 'image' : 'text');

  // Sync logoMode when brandingForm.schoolLogo changes externally (e.g., data loaded from server)
  useEffect(() => {
    setLogoMode(brandingForm.schoolLogo ? 'image' : 'text');
  }, [brandingForm.schoolLogo]);

  return (
    <div className="space-y-4">
      {/* Branding Status */}
      {status !== 'idle' && (
        <div
          className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
            status === 'saving'
              ? 'bg-slate-800 text-slate-300'
              : status === 'saved'
              ? 'bg-emerald-900/50 text-emerald-400'
              : 'bg-red-900/50 text-red-400'
          }`}
        >
          {status === 'saving' && <Loader2 className="w-4 h-4 animate-spin" />}
          {status === 'saved' && <Check className="w-4 h-4" />}
          {status === 'error' && <AlertCircle className="w-4 h-4" />}
          <span className="text-sm">
            {status === 'saving' && tSettings('school.saving')}
            {status === 'saved' && tSettings('school.saved')}
            {status === 'error' && tSettings('school.error')}
          </span>
        </div>
      )}
        {/* Branding Preview - Icon + Name/Tagline like sidebar */}
        <div className="flex items-start gap-4">
          {/* Icon with edit buttons below */}
          <div className="flex flex-col items-center gap-1.5">
            {brandingForm.schoolIcon ? (
              <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-800 border border-slate-700">
                <img
                  src={brandingForm.schoolIcon}
                  alt="School icon"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    e.currentTarget.parentElement?.classList.add('bg-gradient-to-br', 'from-indigo-600', 'to-purple-600', 'flex', 'items-center', 'justify-center');
                  }}
                />
              </div>
            ) : (
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center">
                <ImageIcon className="w-7 h-7 text-white" />
              </div>
            )}
            {/* Icon action buttons */}
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setIsEditingIcon(!isEditingIcon)}
                className={`p-1.5 transition-colors ${isEditingIcon ? 'text-indigo-400' : 'text-slate-500 hover:text-indigo-400'}`}
                title={tSettings('school.branding.changeIcon')}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              {brandingForm.schoolIcon && (
                <button
                  type="button"
                  onClick={() => setBrandingForm(prev => ({ ...prev, schoolIcon: null }))}
                  className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                  title={tSettings('school.branding.removeIcon')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Name/Logo and Tagline */}
          <div className="flex-1 space-y-3">
            {/* School Name / Logo with mode toggle */}
            <div className="flex items-center gap-2">
              {/* Text Mode - School Name Input */}
              {logoMode === 'text' && (
                <input
                  type="text"
                  value={brandingForm.schoolName}
                  onChange={(e) => setBrandingForm(prev => ({ ...prev, schoolName: e.target.value }))}
                  placeholder={tSettings('school.branding.schoolNamePlaceholder')}
                  maxLength={100}
                  className="flex-1 bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-3 text-lg font-bold text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                />
              )}

              {/* Image Mode - Logo Preview/Upload */}
              {logoMode === 'image' && (
                <div className="flex-1 flex items-center gap-2">
                  {brandingForm.schoolLogo ? (
                    <>
                      <div className="h-12 rounded-lg overflow-hidden bg-slate-800 border border-slate-700 px-2 py-1">
                        <img
                          src={brandingForm.schoolLogo}
                          alt="School logo"
                          className="h-full w-auto object-contain"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsEditingLogo(!isEditingLogo)}
                        className={`p-1.5 transition-colors ${isEditingLogo ? 'text-indigo-400' : 'text-slate-500 hover:text-indigo-400'}`}
                        title={tSettings('school.branding.changeLogo')}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setBrandingForm(prev => ({ ...prev, schoolLogo: null }))}
                        className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                        title={tSettings('school.branding.removeLogo')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsEditingLogo(true)}
                      className="flex-1 flex items-center gap-2 px-4 py-2.5 bg-slate-800/50 border border-dashed border-slate-600 rounded-lg text-slate-400 hover:text-slate-300 hover:border-slate-500 transition-colors"
                    >
                      <ImageIcon className="w-5 h-5" />
                      <span className="text-sm">{tSettings('school.branding.uploadLogo')}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Mode toggle buttons */}
              <div className="flex items-center gap-0.5 bg-slate-800/50 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setLogoMode('text')}
                  className={`p-2 rounded-md transition-all ${
                    logoMode === 'text'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title={tSettings('school.branding.textMode')}
                >
                  <Type className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLogoMode('image')}
                  className={`p-2 rounded-md transition-all ${
                    logoMode === 'image'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title={tSettings('school.branding.imageMode')}
                >
                  <ImageIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Light-theme logo variant (optional) */}
            {logoMode === 'image' && brandingForm.schoolLogo && (
              <div className="flex items-center gap-2">
                {brandingForm.schoolLogoLight ? (
                  <>
                    {/* Fixed light backdrop: theme tokens flip in the light theme */}
                    <div className="h-10 rounded-lg overflow-hidden bg-[#f5f3ef] border border-slate-700 px-2 py-1">
                      <img
                        src={brandingForm.schoolLogoLight}
                        alt="School logo (light theme)"
                        className="h-full w-auto object-contain"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                    <span className="text-xs text-slate-500">{tSettings('school.branding.schoolLogoLight')}</span>
                    <button
                      type="button"
                      onClick={() => setIsEditingLogoLight(!isEditingLogoLight)}
                      className={`p-1.5 transition-colors ${isEditingLogoLight ? 'text-indigo-400' : 'text-slate-500 hover:text-indigo-400'}`}
                      title={tSettings('school.branding.changeLogo')}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrandingForm(prev => ({ ...prev, schoolLogoLight: null }))}
                      className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                      title={tSettings('school.branding.removeLogo')}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingLogoLight(true)}
                    className="flex items-center gap-2 px-3 py-1.5 bg-slate-800/50 border border-dashed border-slate-600 rounded-lg text-xs text-slate-400 hover:text-slate-300 hover:border-slate-500 transition-colors"
                  >
                    <Sun className="w-4 h-4" />
                    {tSettings('school.branding.uploadLogoLight')}
                  </button>
                )}
              </div>
            )}

            {/* Tagline */}
            <div>
              <input
                type="text"
                value={brandingForm.schoolTagline}
                onChange={(e) => setBrandingForm(prev => ({ ...prev, schoolTagline: e.target.value }))}
                placeholder={tSettings('school.branding.schoolTaglinePlaceholder')}
                maxLength={255}
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-indigo-400 uppercase tracking-widest placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>
          </div>
        </div>

        {/* School ID (slug) - only in Cloud Edition */}
        {isCloudEdition && (
          <SlugField
            value={brandingForm.slug || ''}
            onChange={(value: string) => setBrandingForm(prev => ({ ...prev, slug: value }))}
            labels={{
              label: tSettings('school.branding.schoolId'),
              hint: tSettings('school.branding.schoolIdHint')
            }}
          />
        )}

        {/* Icon upload modal */}
        {isEditingIcon && (
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-300">{tSettings('school.branding.schoolIcon')}</span>
              <button
                type="button"
                onClick={() => setIsEditingIcon(false)}
                className="p-1 text-slate-400 hover:text-slate-300 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ImageUploadInput
              value={brandingForm.schoolIcon || ''}
              onChange={(url) => {
                setBrandingForm(prev => ({ ...prev, schoolIcon: url || null }));
                if (url) setIsEditingIcon(false);
              }}
              entityType="tenant"
              entityId={tenantId}
              field="schoolIcon"
              showPreview={false}
            />
            <p className="text-xs text-slate-500">{tSettings('school.branding.schoolIconHint')}</p>
          </div>
        )}

        {/* Logo upload modal */}
        {isEditingLogo && (
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-300">{tSettings('school.branding.schoolLogo')}</span>
              <button
                type="button"
                onClick={() => setIsEditingLogo(false)}
                className="p-1 text-slate-400 hover:text-slate-300 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ImageUploadInput
              value={brandingForm.schoolLogo || ''}
              onChange={(url) => {
                setBrandingForm(prev => ({ ...prev, schoolLogo: url || null }));
                if (url) setIsEditingLogo(false);
              }}
              entityType="tenant"
              entityId={tenantId}
              field="schoolLogo"
              showPreview={false}
            />
            <p className="text-xs text-slate-500">{tSettings('school.branding.schoolLogoHint')}</p>
          </div>
        )}

        {/* Light-theme logo upload */}
        {isEditingLogoLight && (
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-300">{tSettings('school.branding.schoolLogoLight')}</span>
              <button
                type="button"
                onClick={() => setIsEditingLogoLight(false)}
                className="p-1 text-slate-400 hover:text-slate-300 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ImageUploadInput
              value={brandingForm.schoolLogoLight || ''}
              onChange={(url) => {
                setBrandingForm(prev => ({ ...prev, schoolLogoLight: url || null }));
                if (url) setIsEditingLogoLight(false);
              }}
              entityType="tenant"
              entityId={tenantId}
              field="schoolLogoLight"
              showPreview={false}
            />
            <p className="text-xs text-slate-500">{tSettings('school.branding.schoolLogoLightHint')}</p>
          </div>
        )}

        {/* Default timezone for the school */}
        <div>
          <label htmlFor="school-timezone" className="block text-sm font-medium text-slate-300 mb-2">
            {tSettings('school.branding.timezone')}
          </label>
          <TimezoneSelect
            id="school-timezone"
            value={brandingForm.timezone || ''}
            onChange={(tz) => setBrandingForm(prev => ({ ...prev, timezone: tz }))}
            placeholder={tSettings('school.branding.timezonePlaceholder')}
          />
          <p className="text-xs text-slate-500 mt-1">{tSettings('school.branding.timezoneHint')}</p>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-2">
          <button
            onClick={onSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            {tSettings('school.branding.save')}
          </button>
          <button
            onClick={onReset}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed text-slate-300 rounded-lg transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            {tSettings('school.branding.reset')}
          </button>
        </div>
    </div>
  );
}
