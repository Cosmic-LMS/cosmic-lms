'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Check, AlertCircle, Trash2 } from 'lucide-react';
import {
  getTelegramSettings,
  updateTelegramSettings,
  deleteTelegramSettings,
} from '@/app/api/settings';

export function TelegramSection() {
  const t = useTranslations('settings');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const [botToken, setBotToken] = useState('');
  const [botUsername, setBotUsername] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await getTelegramSettings();
      setIsConfigured(data.configured);
      setBotUsername(data.botUsername || '');
    } catch (error) {
      console.error('Failed to load Telegram settings:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!botToken.trim()) return;

    setIsSaving(true);
    setStatus('saving');
    setErrorMessage('');

    try {
      const result = await updateTelegramSettings(botToken.trim());
      setStatus('saved');
      setIsConfigured(true);
      setBotUsername(result.botUsername);
      setBotToken('');
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to save Telegram settings:', error);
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
    if (!confirm(t('school.telegram.deleteConfirm'))) {
      return;
    }

    setIsSaving(true);
    setStatus('saving');

    try {
      await deleteTelegramSettings();
      setStatus('saved');
      setIsConfigured(false);
      setBotUsername('');
      setBotToken('');
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to delete Telegram settings:', error);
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
                <h3 className="font-medium text-emerald-300">{t('school.telegram.configured')}</h3>
                {botUsername && (
                  <p className="text-sm text-emerald-200/70 mt-1">
                    @{botUsername}
                  </p>
                )}
              </div>
              <button
                onClick={handleDelete}
                disabled={isSaving}
                className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg transition-colors"
                title={t('school.telegram.delete')}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Form */}
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('school.telegram.botTokenLabel')}
            </label>
            <input
              type="password"
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
              placeholder={t('school.telegram.botTokenPlaceholder')}
              className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
            />
            <p className="text-xs text-slate-500 mt-1">{t('school.telegram.botTokenHint')}</p>
          </div>

          {/* Save Button */}
          <div className="flex items-center gap-3">
            <button
              onClick={handleSave}
              disabled={isSaving || !botToken.trim()}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {isConfigured ? t('school.telegram.update') : t('school.telegram.save')}
            </button>
          </div>
        </div>

        {/* Help */}
        <div className="bg-slate-800/30 border border-slate-700/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-slate-300 mb-1">{t('school.telegram.helpTitle')}</h4>
          <p className="text-xs text-slate-500">{t('school.telegram.helpDescription')}</p>
        </div>
      </div>
    </div>
  );
}
