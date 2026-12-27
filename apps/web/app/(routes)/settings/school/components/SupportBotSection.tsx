'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Check, AlertCircle, Trash2 } from 'lucide-react';
import {
  getSupportBotSettings,
  updateSupportBotSettings,
  deleteSupportBotSettings,
  updateSupportChat,
} from '@/app/api/settings';

const INPUT_CLASS = 'w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors';

/** Where support requests land — without it the site chat widget stays hidden */
function SupportChatField({
  initialChatId,
  ownChatId,
}: {
  initialChatId: number | null;
  ownChatId: number | null;
}) {
  const t = useTranslations('settings');
  const [savedChatId, setSavedChatId] = useState(initialChatId ? String(initialChatId) : '');
  const [chatId, setChatId] = useState(savedChatId);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorCode, setErrorCode] = useState('');

  useEffect(() => {
    const value = initialChatId ? String(initialChatId) : '';
    setSavedChatId(value);
    setChatId(value);
  }, [initialChatId]);

  const save = async (value: string) => {
    setStatus('saving');
    setErrorCode('');
    try {
      const result = await updateSupportChat(value.trim() || null);
      const next = result.supportChatId ? String(result.supportChatId) : '';
      setSavedChatId(next);
      setChatId(next);
      setStatus('saved');
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      setStatus('error');
      setErrorCode(error instanceof Error ? error.message : '');
    }
  };

  const errorText =
    errorCode === 'chat_unreachable' ? t('school.supportBot.chatUnreachable')
    : errorCode === 'invalid_chat_id' ? t('school.supportBot.chatInvalid')
    : t('school.error');

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-300">
        {t('school.supportBot.chatLabel')}
      </label>
      {!savedChatId && (
        <p className="flex items-center gap-2 text-xs text-amber-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {t('school.supportBot.chatMissing')}
        </p>
      )}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          inputMode="numeric"
          value={chatId}
          onChange={(e) => { setChatId(e.target.value); setStatus('idle'); }}
          placeholder={t('school.supportBot.chatPlaceholder')}
          className={INPUT_CLASS}
        />
        <button
          onClick={() => save(chatId)}
          disabled={status === 'saving' || chatId.trim() === savedChatId}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors shrink-0"
        >
          {status === 'saving' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          {t('school.supportBot.save')}
        </button>
      </div>
      {ownChatId && String(ownChatId) !== savedChatId && (
        <button
          onClick={() => save(String(ownChatId))}
          disabled={status === 'saving'}
          className="text-xs text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
        >
          {t('school.supportBot.chatUseMine', { id: ownChatId })}
        </button>
      )}
      {status === 'saved' && (
        <p className="flex items-center gap-1 text-xs text-emerald-400">
          <Check className="w-3.5 h-3.5" /> {t('school.supportBot.chatSaved')}
        </p>
      )}
      {status === 'error' && (
        <p className="flex items-center gap-1 text-xs text-red-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errorText}
        </p>
      )}
      <p className="text-xs text-slate-500">{t('school.supportBot.chatHint')}</p>
    </div>
  );
}

export function SupportBotSection() {
  const t = useTranslations('settings');

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const [botToken, setBotToken] = useState('');
  const [botUsername, setBotUsername] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);
  const [supportChatId, setSupportChatId] = useState<number | null>(null);
  const [ownChatId, setOwnChatId] = useState<number | null>(null);

  useEffect(() => {
    getSupportBotSettings()
      .then(data => {
        setIsConfigured(data.configured);
        setBotUsername(data.botUsername || '');
        setSupportChatId(data.supportChatId);
        setOwnChatId(data.ownChatId);
      })
      .catch(err => console.error('Failed to load support bot settings:', err))
      .finally(() => setIsLoading(false));
  }, []);

  const handleSave = async () => {
    if (!botToken.trim()) return;

    setIsSaving(true);
    setStatus('saving');
    setErrorMessage('');

    try {
      const result = await updateSupportBotSettings(botToken.trim());
      setStatus('saved');
      setIsConfigured(true);
      setBotUsername(result.botUsername);
      setSupportChatId(result.supportChatId);
      setBotToken('');
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save');
      setTimeout(() => { setStatus('idle'); setErrorMessage(''); }, 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(t('school.supportBot.deleteConfirm'))) return;

    setIsSaving(true);
    setStatus('saving');

    try {
      await deleteSupportBotSettings();
      setStatus('saved');
      setIsConfigured(false);
      setBotUsername('');
      setBotToken('');
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to delete');
      setTimeout(() => { setStatus('idle'); setErrorMessage(''); }, 3000);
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
                <h3 className="font-medium text-emerald-300">{t('school.supportBot.configured')}</h3>
                {botUsername && (
                  <p className="text-sm text-emerald-200/70 mt-1">@{botUsername}</p>
                )}
              </div>
              <button
                onClick={handleDelete}
                disabled={isSaving}
                className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg transition-colors"
                title={t('school.supportBot.delete')}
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
              {t('school.supportBot.botTokenLabel')}
            </label>
            <input
              type="password"
              value={botToken}
              onChange={(e) => setBotToken(e.target.value)}
              placeholder={t('school.supportBot.botTokenPlaceholder')}
              className={INPUT_CLASS}
            />
            <p className="text-xs text-slate-500 mt-1">{t('school.supportBot.botTokenHint')}</p>
          </div>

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
              {isConfigured ? t('school.supportBot.update') : t('school.supportBot.save')}
            </button>
          </div>
        </div>

        <SupportChatField initialChatId={supportChatId} ownChatId={ownChatId} />

        {/* Help */}
        <div className="bg-slate-800/30 border border-slate-700/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-slate-300 mb-1">{t('school.supportBot.helpTitle')}</h4>
          <p className="text-xs text-slate-500">{t('school.supportBot.helpDescription')}</p>
        </div>
      </div>
    </div>
  );
}
