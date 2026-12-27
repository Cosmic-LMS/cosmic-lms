'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Video, Loader2, Check, AlertCircle, Trash2, Eye, EyeOff, Wifi, Plus } from 'lucide-react';
import {
  getBunnySettings,
  updateBunnySettings,
  deleteBunnySettings,
  testBunnyConnection,
  getCloudVideoConfig,
  provisionCloudVideoLibrary,
  BunnySettings
} from '@/app/api/settings';

interface BunnySectionProps {
  isCloudEdition?: boolean;
}

export function BunnySection({ isCloudEdition = false }: BunnySectionProps) {
  const t = useTranslations('settings');

  const [isConfigured, setIsConfigured] = useState(false);
  const [canProvision, setCanProvision] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  // Bunny Form
  const [bunnyForm, setBunnyForm] = useState<BunnySettings>({
    libraryId: '',
    pullZone: '',
    apiKey: ''
  });
  // Whether a read-only key is already stored server-side. The key itself never
  // comes back, so the placeholder is all the UI can show.
  const [webhookReady, setWebhookReady] = useState(false);

  // Test Connection
  const [isTesting, setIsTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');

  // Load error state
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (isCloudEdition) {
      loadCloudVideoConfig();
    } else {
      loadBunnySettings();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCloudEdition]);

  const loadCloudVideoConfig = async () => {
    setLoadError(null);
    try {
      const response = await getCloudVideoConfig();
      setIsConfigured(response.configured);
      setCanProvision(response.canProvision ?? false);
      if (response.libraryId) {
        setBunnyForm(prev => ({
          ...prev,
          libraryId: response.libraryId!,
          pullZone: response.pullZone || ''
        }));
      }
    } catch (error) {
      console.error('Failed to load cloud video config:', error);
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      setLoadError(errorMsg);
      setIsConfigured(false);
      setCanProvision(false);
    } finally {
      setIsLoading(false);
    }
  };

  const loadBunnySettings = async () => {
    try {
      // Always check real status from backend
      const response = await getBunnySettings();
      setIsConfigured(response.configured);
      setWebhookReady(!!response.bunny?.webhookReady);
      if (response.bunny) {
        setBunnyForm(prev => ({
          ...prev,
          ...response.bunny,
          apiKey: '', // Never show API key
          readOnlyApiKey: ''
        }));
      }
    } catch (error) {
      console.error('Failed to load Bunny settings:', error);
      setIsConfigured(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleProvision = async () => {
    setIsProvisioning(true);
    setStatus('saving');
    setErrorMessage('');

    try {
      const result = await provisionCloudVideoLibrary();
      if (result.success) {
        setIsConfigured(true);
        setBunnyForm(prev => ({
          ...prev,
          libraryId: result.libraryId || '',
          pullZone: result.pullZone || ''
        }));
        setStatus('saved');
        setTimeout(() => setStatus('idle'), 2000);
      } else {
        throw new Error(result.error || 'Failed to provision library');
      }
    } catch (error) {
      console.error('Failed to provision video library:', error);
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to provision video library');
      setTimeout(() => {
        setStatus('idle');
        setErrorMessage('');
      }, 5000);
    } finally {
      setIsProvisioning(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setStatus('saving');
    setErrorMessage('');

    try {
      await updateBunnySettings(bunnyForm);
      setStatus('saved');
      setIsConfigured(true);
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to save Bunny settings:', error);
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save Bunny settings');
      setTimeout(() => {
        setStatus('idle');
        setErrorMessage('');
      }, 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(t('school.bunny.deleteConfirm'))) {
      return;
    }

    setIsSaving(true);
    setStatus('saving');

    try {
      await deleteBunnySettings();
      setStatus('saved');
      setIsConfigured(false);
      setBunnyForm({
        libraryId: '',
        pullZone: '',
        apiKey: ''
      });
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to delete Bunny settings:', error);
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to delete Bunny settings');
      setTimeout(() => {
        setStatus('idle');
        setErrorMessage('');
      }, 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestStatus('testing');
    setTestMessage('');

    try {
      const response = await testBunnyConnection();
      setTestStatus('success');
      setTestMessage(response.message);
      setTimeout(() => {
        setTestStatus('idle');
        setTestMessage('');
      }, 5000);
    } catch (error) {
      console.error('Failed to test Bunny connection:', error);
      setTestStatus('error');
      setTestMessage(error instanceof Error ? error.message : 'Failed to test connection');
      setTimeout(() => {
        setTestStatus('idle');
        setTestMessage('');
      }, 5000);
    } finally {
      setIsTesting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
      </div>
    );
  }

  // Cloud Edition - library-per-tenant with provisioning
  if (isCloudEdition) {
    return (
      <div className="space-y-4">
        {/* Load Error */}
        {loadError && (
          <div className="bg-red-950/50 border border-red-500/30 rounded-lg p-4 mb-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-red-300">Failed to load video configuration</h3>
                <p className="text-sm text-red-200/70 mt-1 break-words">{loadError}</p>
                <button
                  onClick={loadCloudVideoConfig}
                  className="mt-3 text-sm text-red-300 hover:text-red-200 underline"
                >
                  Try again
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Status Message */}
        {status !== 'idle' && (
          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-lg mb-4 ${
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
              {status === 'saving' && t('school.bunny.provisioning')}
              {status === 'saved' && t('school.bunny.provisioned')}
              {status === 'error' && (errorMessage || t('school.error'))}
            </span>
          </div>
        )}

        {!loadError && isConfigured ? (
          <div className="bg-indigo-950/30 border border-indigo-500/20 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Check className="w-5 h-5 text-indigo-400 mt-0.5" />
              <div>
                <h3 className="font-medium text-indigo-300">{t('school.bunny.cloud.configured')}</h3>
                <p className="text-sm text-indigo-200/70 mt-1">
                  Library ID: {bunnyForm.libraryId}
                </p>
                {bunnyForm.pullZone && (
                  <p className="text-sm text-indigo-200/70">
                    CDN: {bunnyForm.pullZone}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : !loadError && canProvision ? (
          <div className="space-y-4">
            <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <Video className="w-5 h-5 text-slate-400 mt-0.5" />
                <div>
                  <h3 className="font-medium text-slate-300">{t('school.bunny.cloud.readyToProvision')}</h3>
                  <p className="text-sm text-slate-400 mt-1">
                    {t('school.bunny.cloud.provisionHint')}
                  </p>
                </div>
              </div>
            </div>
            <button
              onClick={handleProvision}
              disabled={isProvisioning}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
            >
              {isProvisioning ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {t('school.bunny.cloud.provision')}
            </button>
          </div>
        ) : !loadError ? (
          <div className="bg-amber-950/30 border border-amber-500/20 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-400 mt-0.5" />
              <div>
                <h3 className="font-medium text-amber-300">{t('school.bunny.cloud.notAvailable')}</h3>
                <p className="text-sm text-amber-200/70 mt-1">
                  {t('school.bunny.cloud.notAvailableHint')}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  // Community Edition - SMTP-like configuration form
  return (
    <div className="space-y-4">
      {/* Status Message */}
      {status !== 'idle' && (
        <div
          className={`flex items-center gap-2 px-4 py-2 rounded-lg mb-4 ${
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
            {status === 'saving' && t('school.saving')}
            {status === 'saved' && t('school.saved')}
            {status === 'error' && (errorMessage || t('school.error'))}
          </span>
        </div>
      )}

      <div className="space-y-6">
        {/* Configuration Status */}
        {isConfigured && (
          <div className="bg-emerald-950/30 border border-emerald-500/20 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Check className="w-5 h-5 text-emerald-400 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-medium text-emerald-300">{t('school.bunny.configured')}</h3>
                <p className="text-sm text-emerald-200/70 mt-1">
                  {t('school.bunny.libraryId')}: {bunnyForm.libraryId}
                </p>
              </div>
              <button
                onClick={handleDelete}
                disabled={isSaving}
                className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg transition-colors"
                title={t('school.bunny.delete')}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Bunny Form */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {/* Library ID */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.bunny.libraryIdLabel')}
              </label>
              <input
                type="text"
                value={bunnyForm.libraryId}
                onChange={(e) => setBunnyForm(prev => ({ ...prev, libraryId: e.target.value }))}
                placeholder="12345"
                required
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
              <p className="text-xs text-slate-500 mt-1">{t('school.bunny.libraryIdHint')}</p>
            </div>

            {/* Pull Zone */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.bunny.pullZoneLabel')}
              </label>
              <input
                type="text"
                value={bunnyForm.pullZone}
                onChange={(e) => setBunnyForm(prev => ({ ...prev, pullZone: e.target.value }))}
                placeholder="vz-xxxxx-xxx.b-cdn.net"
                required
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
              <p className="text-xs text-slate-500 mt-1">{t('school.bunny.pullZoneHint')}</p>
            </div>

            {/* API Key */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.bunny.apiKeyLabel')}
              </label>
              <div className="relative">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={bunnyForm.apiKey || ''}
                  onChange={(e) => setBunnyForm(prev => ({ ...prev, apiKey: e.target.value }))}
                  placeholder={isConfigured ? '••••••••' : t('school.bunny.apiKeyPlaceholder')}
                  required={!isConfigured}
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 pr-12 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-300"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-1">{t('school.bunny.apiKeyHint')}</p>
            </div>

            {/* Read-only API Key — optional, needed only for webhook verification */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.bunny.readOnlyKeyLabel')}
              </label>
              <input
                type="password"
                value={bunnyForm.readOnlyApiKey || ''}
                onChange={(e) => setBunnyForm(prev => ({ ...prev, readOnlyApiKey: e.target.value }))}
                placeholder={webhookReady ? '••••••••' : t('school.bunny.readOnlyKeyPlaceholder')}
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
              <p className="text-xs text-slate-500 mt-1">{t('school.bunny.readOnlyKeyHint')}</p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {isConfigured ? t('school.bunny.update') : t('school.bunny.save')}
            </button>

            {isConfigured && (
              <button
                onClick={handleTestConnection}
                disabled={isTesting}
                className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
              >
                {isTesting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wifi className="w-4 h-4" />
                )}
                {t('school.bunny.testConnection')}
              </button>
            )}
          </div>
        </div>

        {/* Test Status */}
        {testStatus !== 'idle' && (
          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
              testStatus === 'testing'
                ? 'bg-slate-800 text-slate-300'
                : testStatus === 'success'
                ? 'bg-emerald-900/50 text-emerald-400'
                : 'bg-red-900/50 text-red-400'
            }`}
          >
            {testStatus === 'testing' && <Loader2 className="w-4 h-4 animate-spin" />}
            {testStatus === 'success' && <Check className="w-4 h-4" />}
            {testStatus === 'error' && <AlertCircle className="w-4 h-4" />}
            <span className="text-sm">
              {testStatus === 'testing' && t('school.bunny.testing')}
              {testStatus === 'success' && (testMessage || t('school.bunny.testSuccess'))}
              {testStatus === 'error' && (testMessage || t('school.bunny.testError'))}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
