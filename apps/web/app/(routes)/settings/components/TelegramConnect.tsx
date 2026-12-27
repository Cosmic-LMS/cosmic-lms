'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Send, Loader2, Check, Link2, Unlink, ExternalLink, RefreshCw } from 'lucide-react';
import {
  getTelegramLinkStatus,
  generateTelegramLink,
  disconnectTelegram,
  verifyTelegramLink,
} from '@/app/api/settings';

export function TelegramConnect() {
  const t = useTranslations('settings');

  const [isLoading, setIsLoading] = useState(true);
  const [botConfigured, setBotConfigured] = useState(false);
  const [connected, setConnected] = useState(false);
  const [deepLink, setDeepLink] = useState('');
  const [linkToken, setLinkToken] = useState('');
  const [isLinking, setIsLinking] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<'none' | 'success' | 'not_yet' | 'error'>('none');
  const [error, setError] = useState('');

  useEffect(() => {
    loadStatus();
  }, []);

  const loadStatus = async () => {
    try {
      const status = await getTelegramLinkStatus();
      setBotConfigured(status.botConfigured);
      setConnected(status.connected);
    } catch (error) {
      console.error('Failed to load Telegram status:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateLink = async () => {
    setIsLinking(true);
    setError('');
    setVerifyResult('none');
    try {
      const result = await generateTelegramLink();
      setDeepLink(result.deepLink);
      const url = new URL(result.deepLink);
      setLinkToken(url.searchParams.get('start') ?? '');
    } catch (error) {
      console.error('Failed to generate Telegram link:', error);
      setError(error instanceof Error ? error.message : 'Failed to generate link');
    } finally {
      setIsLinking(false);
    }
  };

  const handleVerify = async () => {
    setIsVerifying(true);
    setVerifyResult('none');
    try {
      const result = await verifyTelegramLink();
      if (result.connected) {
        setVerifyResult('success');
        setConnected(true);
        setDeepLink('');
      } else {
        setVerifyResult('not_yet');
      }
    } catch (error) {
      console.error('Failed to verify Telegram link:', error);
      setVerifyResult('error');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm(t('telegram.disconnectConfirm'))) return;

    try {
      await disconnectTelegram();
      setConnected(false);
      setDeepLink('');
      setLinkToken('');
      setVerifyResult('none');
    } catch (error) {
      console.error('Failed to disconnect Telegram:', error);
    }
  };

  if (isLoading) return null;
  if (!botConfigured) return null;

  return (
    <div id="telegram-connect" className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Send className="w-5 h-5 text-indigo-400" />
            {t('telegram.title')}
          </h2>
          <p className="text-slate-400 text-sm mt-1">{t('telegram.description')}</p>
        </div>
      </div>

      {connected ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-emerald-400">
            <Check className="w-4 h-4" />
            <span className="text-sm font-medium">{t('telegram.connected')}</span>
          </div>
          <button
            onClick={handleDisconnect}
            className="flex items-center gap-2 px-3 py-1.5 text-sm text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg transition-colors"
          >
            <Unlink className="w-4 h-4" />
            {t('telegram.disconnect')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {deepLink ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-300">{t('telegram.clickLink')}</p>
              <a
                href={deepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#2AABEE] hover:bg-[#229ED9] text-white rounded-lg transition-colors text-sm font-medium"
              >
                <ExternalLink className="w-4 h-4" />
                {t('telegram.openBot')}
              </a>
              <p className="text-xs text-slate-500">{t('telegram.afterConnect')}</p>

              {linkToken && (
                <div className="mt-1 space-y-1">
                  <p className="text-xs text-slate-500">{t('telegram.manualHint')}</p>
                  <code className="block text-xs bg-slate-900 text-slate-300 rounded px-3 py-2 font-mono select-all">
                    /start {linkToken}
                  </code>
                </div>
              )}

              <button
                onClick={handleVerify}
                disabled={isVerifying}
                className="flex items-center gap-2 px-3 py-1.5 text-sm bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 rounded-lg transition-colors"
              >
                {isVerifying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                {t('telegram.checkConnection')}
              </button>

              {verifyResult === 'not_yet' && (
                <p className="text-sm text-amber-400">{t('telegram.notYet')}</p>
              )}
              {verifyResult === 'error' && (
                <p className="text-sm text-red-400">{t('telegram.verifyError')}</p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {error && (
                <p className="text-sm text-red-400">{error}</p>
              )}
              <button
                onClick={handleGenerateLink}
                disabled={isLinking}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors text-sm font-medium"
              >
                {isLinking ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                {t('telegram.connect')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
