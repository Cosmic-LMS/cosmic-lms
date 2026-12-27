'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { BarChart3, Loader2, Check, AlertCircle, Trash2 } from 'lucide-react';
import {
  getAnalyticsSettings,
  updateAnalyticsSettings,
  deleteAnalyticsSettings,
} from '@/app/api/settings';

export function AnalyticsSection() {
  const t = useTranslations('settings');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const [googleAnalyticsId, setGoogleAnalyticsId] = useState('');
  const [yandexMetrikaId, setYandexMetrikaId] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await getAnalyticsSettings();
      setGoogleAnalyticsId(data.googleAnalyticsId || '');
      setYandexMetrikaId(data.yandexMetrikaId || '');
      setIsConfigured(!!(data.googleAnalyticsId || data.yandexMetrikaId));
    } catch (error) {
      console.error('Failed to load analytics settings:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setStatus('saving');
    setErrorMessage('');

    try {
      await updateAnalyticsSettings({
        googleAnalyticsId: googleAnalyticsId || null,
        yandexMetrikaId: yandexMetrikaId || null,
      });
      setStatus('saved');
      setIsConfigured(!!(googleAnalyticsId || yandexMetrikaId));
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to save analytics settings:', error);
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save');
      setTimeout(() => {
        setStatus('idle');
        setErrorMessage('');
      }, 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(t('school.analytics.deleteConfirm'))) {
      return;
    }

    setIsSaving(true);
    setStatus('saving');

    try {
      await deleteAnalyticsSettings();
      setStatus('saved');
      setIsConfigured(false);
      setGoogleAnalyticsId('');
      setYandexMetrikaId('');
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to delete analytics settings:', error);
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to delete');
      setTimeout(() => {
        setStatus('idle');
        setErrorMessage('');
      }, 3000);
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
      </div>
    );
  }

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
                <h3 className="font-medium text-emerald-300">{t('school.analytics.configured')}</h3>
                {googleAnalyticsId && (
                  <p className="text-sm text-emerald-200/70 mt-1">
                    Google Analytics: {googleAnalyticsId}
                  </p>
                )}
                {yandexMetrikaId && (
                  <p className="text-sm text-emerald-200/70">
                    Yandex Metrika: {yandexMetrikaId}
                  </p>
                )}
              </div>
              <button
                onClick={handleDelete}
                disabled={isSaving}
                className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg transition-colors"
                title={t('school.analytics.delete')}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Form */}
        <div className="space-y-4">
          {/* Google Analytics ID */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('school.analytics.googleAnalyticsId')}
            </label>
            <input
              type="text"
              value={googleAnalyticsId}
              onChange={(e) => setGoogleAnalyticsId(e.target.value)}
              placeholder={t('school.analytics.googleAnalyticsIdPlaceholder')}
              className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
            />
            <p className="text-xs text-slate-500 mt-1">{t('school.analytics.googleAnalyticsIdHint')}</p>
          </div>

          {/* Yandex Metrika ID */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('school.analytics.yandexMetrikaId')}
            </label>
            <input
              type="text"
              value={yandexMetrikaId}
              onChange={(e) => setYandexMetrikaId(e.target.value)}
              placeholder={t('school.analytics.yandexMetrikaIdPlaceholder')}
              className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
            />
            <p className="text-xs text-slate-500 mt-1">{t('school.analytics.yandexMetrikaIdHint')}</p>
          </div>

          {/* Save Button */}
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
              {isConfigured ? t('school.analytics.update') : t('school.analytics.save')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
