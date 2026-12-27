'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import { KeyRound, Loader2, Check, Eye, EyeOff } from 'lucide-react';
import { changePassword } from '@/app/api/settings';
import { forgotPassword } from '@/lib/api';

interface PasswordSectionProps {
  /** true = account has a password (change mode), false = OAuth-only (set mode),
   *  null = still loading */
  hasPassword: boolean | null;
  /** Account email — the reset link goes here. */
  email: string;
}

type Status = 'idle' | 'saving' | 'saved' | 'error';
type ResetStatus = 'idle' | 'sending' | 'sent' | 'error';

export function PasswordSection({ hasPassword, email }: PasswordSectionProps) {
  const t = useTranslations('settings');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [resetStatus, setResetStatus] = useState<ResetStatus>('idle');

  // Students who sign in with Google often have a password they never use and
  // don't remember — without this they had to log out to reach /forgot-password.
  const handleForgot = async () => {
    setResetStatus('sending');
    try {
      await forgotPassword({ email });
      setResetStatus('sent');
    } catch {
      setResetStatus('error');
    }
  };

  // Change mode when a password already exists; set mode for OAuth-only accounts.
  const isSetMode = hasPassword === false;

  // Mirror the backend passwordSchema so we can show a localized hint before the
  // request instead of a raw English validation message from the API.
  const isStrong = (pw: string): boolean =>
    pw.length >= 10 &&
    pw.length <= 128 &&
    /[a-z]/.test(pw) &&
    /[A-Z]/.test(pw) &&
    /[0-9]/.test(pw) &&
    /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw);

  const mapError = (code?: string, fallback?: string): string => {
    switch (code) {
      case 'CURRENT_PASSWORD_INVALID':
        return t('password.errorCurrentInvalid');
      case 'CURRENT_PASSWORD_REQUIRED':
        return t('password.errorCurrentRequired');
      case 'VALIDATION_ERROR':
        return t('password.errorWeak');
      default:
        return fallback || t('password.errorGeneric');
    }
  };

  const handleSubmit = async () => {
    setError('');

    if (!isSetMode && !currentPassword) {
      setError(t('password.errorCurrentRequired'));
      return;
    }
    if (!isStrong(newPassword)) {
      setError(t('password.errorWeak'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('password.errorMismatch'));
      return;
    }

    setStatus('saving');
    const result = await changePassword(newPassword, isSetMode ? undefined : currentPassword);

    if (!result.ok) {
      setStatus('error');
      setError(mapError(result.code, result.error));
      return;
    }

    setStatus('saved');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setTimeout(() => setStatus('idle'), 4000);
  };

  const canSubmit =
    status !== 'saving' &&
    newPassword.length > 0 &&
    confirmPassword.length > 0 &&
    (isSetMode || currentPassword.length > 0);

  const inputClass =
    'w-full px-3 py-2 bg-slate-800/50 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-all';

  return (
    <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-6">
      <div className="flex items-center gap-2.5 mb-1">
        <KeyRound className="w-5 h-5 text-indigo-400" />
        <h2 className="text-xl font-bold text-white">
          {isSetMode ? t('password.setTitle') : t('password.title')}
        </h2>
      </div>
      <p className="text-slate-400 text-sm mb-4">
        {isSetMode ? t('password.setDescription') : t('password.description')}
      </p>

      {hasPassword === null ? (
        <div className="flex items-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          {t('password.loading')}
        </div>
      ) : (
        <div className="space-y-3">
          {!isSetMode && (
            <div className="max-w-xs">
              <label htmlFor="currentPassword" className="block text-xs font-medium text-slate-300 mb-1">
                {t('password.current')}
              </label>
              <input
                id="currentPassword"
                type={show ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className={inputClass}
              />
              {resetStatus === 'sent' ? (
                <p className="text-xs text-green-400 mt-1.5">
                  {t('password.resetSent', { email })}
                </p>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleForgot}
                    disabled={resetStatus === 'sending'}
                    className="text-xs text-indigo-400 hover:text-indigo-300 disabled:opacity-60 mt-1.5 transition-colors"
                  >
                    {resetStatus === 'sending' ? t('password.resetSending') : t('password.forgot')}
                  </button>
                  {resetStatus === 'error' && (
                    <p className="text-xs text-red-400 mt-1">{t('password.resetError')}</p>
                  )}
                </>
              )}
            </div>
          )}

          {/* New + confirm side by side; the show toggle sits on the new field. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="newPassword" className="block text-xs font-medium text-slate-300 mb-1">
                {t('password.new')}
              </label>
              <div className="relative">
                <input
                  id="newPassword"
                  type={show ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  className={`${inputClass} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShow(!show)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                  title={show ? t('password.hide') : t('password.show')}
                >
                  {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-xs font-medium text-slate-300 mb-1">
                {t('password.confirm')}
              </label>
              <input
                id="confirmPassword"
                type={show ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                className={inputClass}
              />
            </div>
          </div>

          <p className="text-xs text-slate-500">{t('password.hint')}</p>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${
                canSubmit
                  ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  : 'bg-slate-700 text-slate-400 cursor-not-allowed'
              }`}
            >
              {status === 'saving' ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {t('password.saving')}
                </span>
              ) : isSetMode ? (
                t('password.setSubmit')
              ) : (
                t('password.submit')
              )}
            </button>
            {status === 'saved' && (
              <span className="text-sm text-green-400 flex items-center gap-1">
                <Check className="w-4 h-4" />
                {t('password.saved')}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
