'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Mail, Loader2, Check, AlertCircle, Send, Trash2, Eye, EyeOff } from 'lucide-react';
import {
  getSmtpSettings,
  updateSmtpSettings,
  deleteSmtpSettings,
  sendTestEmail,
  SmtpSettings
} from '@/app/api/settings';

interface EmailSectionProps {
  isCloudEdition?: boolean;
}

export function EmailSection({ isCloudEdition = false }: EmailSectionProps) {
  const t = useTranslations('settings');

  const [isConfigured, setIsConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // SMTP Form
  const [smtpForm, setSmtpForm] = useState<SmtpSettings>({
    host: '',
    port: 587,
    secure: false,
    user: '',
    from: '',
    password: ''
  });

  // Test Email
  const [testEmail, setTestEmail] = useState('');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');

  useEffect(() => {
    loadSmtpSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSmtpSettings = async () => {
    if (isCloudEdition) {
      setIsLoading(false);
      setIsConfigured(true);
      return;
    }

    try {
      const response = await getSmtpSettings();
      setIsConfigured(response.configured);
      if (response.smtp) {
        setSmtpForm(prev => ({
          ...prev,
          ...response.smtp,
          password: '' // Never show password
        }));
      }
    } catch (error) {
      console.error('Failed to load SMTP settings:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveSmtp = async () => {
    setIsSaving(true);
    setStatus('saving');
    setErrorMessage('');

    try {
      await updateSmtpSettings(smtpForm);
      setStatus('saved');
      setIsConfigured(true);
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to save SMTP settings:', error);
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save SMTP settings');
      setTimeout(() => {
        setStatus('idle');
        setErrorMessage('');
      }, 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSmtp = async () => {
    if (!confirm(t('school.email.smtp.deleteConfirm'))) {
      return;
    }

    setIsSaving(true);
    setStatus('saving');

    try {
      await deleteSmtpSettings();
      setStatus('saved');
      setIsConfigured(false);
      setSmtpForm({
        host: '',
        port: 587,
        secure: false,
        user: '',
        from: '',
        password: ''
      });
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to delete SMTP settings:', error);
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to delete SMTP settings');
      setTimeout(() => {
        setStatus('idle');
        setErrorMessage('');
      }, 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmail) return;

    setIsSendingTest(true);
    setTestStatus('sending');
    setTestMessage('');

    try {
      const response = await sendTestEmail(testEmail);
      setTestStatus('sent');
      setTestMessage(response.message);
      setTimeout(() => {
        setTestStatus('idle');
        setTestMessage('');
      }, 5000);
    } catch (error) {
      console.error('Failed to send test email:', error);
      setTestStatus('error');
      setTestMessage(error instanceof Error ? error.message : 'Failed to send test email');
      setTimeout(() => {
        setTestStatus('idle');
        setTestMessage('');
      }, 5000);
    } finally {
      setIsSendingTest(false);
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

      {/* Cloud Edition - Simple test */}
      {isCloudEdition ? (
        <div className="space-y-4">
          <div className="bg-indigo-950/30 border border-indigo-500/20 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Check className="w-5 h-5 text-indigo-400 mt-0.5" />
              <div>
                <h3 className="font-medium text-indigo-300">{t('school.email.cloud.configured')}</h3>
                <p className="text-sm text-indigo-200/70 mt-1">
                  {t('school.email.cloud.description')}
                </p>
              </div>
            </div>
          </div>

          {/* Test Email Form */}
          <form onSubmit={handleSendTest} className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.email.test.label')}
              </label>
              <input
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder={t('school.email.test.placeholder')}
                required
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={isSendingTest || !testEmail}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
            >
              {isSendingTest ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {t('school.email.test.send')}
            </button>
          </form>

          {/* Test Status */}
          {testStatus !== 'idle' && (
            <div
              className={`flex items-center gap-2 px-4 py-2 rounded-lg ${
                testStatus === 'sending'
                  ? 'bg-slate-800 text-slate-300'
                  : testStatus === 'sent'
                  ? 'bg-emerald-900/50 text-emerald-400'
                  : 'bg-red-900/50 text-red-400'
              }`}
            >
              {testStatus === 'sending' && <Loader2 className="w-4 h-4 animate-spin" />}
              {testStatus === 'sent' && <Check className="w-4 h-4" />}
              {testStatus === 'error' && <AlertCircle className="w-4 h-4" />}
              <span className="text-sm">
                {testStatus === 'sending' && t('school.email.test.sending')}
                {testStatus === 'sent' && (testMessage || t('school.email.test.sent'))}
                {testStatus === 'error' && (testMessage || t('school.email.test.error'))}
              </span>
            </div>
          )}
        </div>
      ) : (
        /* Community Edition - SMTP Configuration */
        <div className="space-y-6">
          {/* SMTP Configuration Status */}
          {isConfigured && (
            <div className="bg-emerald-950/30 border border-emerald-500/20 rounded-lg p-4">
              <div className="flex items-start gap-3">
                <Check className="w-5 h-5 text-emerald-400 mt-0.5" />
                <div className="flex-1">
                  <h3 className="font-medium text-emerald-300">{t('school.email.smtp.configured')}</h3>
                  <p className="text-sm text-emerald-200/70 mt-1">
                    {t('school.email.smtp.host')}: {smtpForm.host}:{smtpForm.port}
                  </p>
                </div>
                <button
                  onClick={handleDeleteSmtp}
                  disabled={isSaving}
                  className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg transition-colors"
                  title={t('school.email.smtp.delete')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* SMTP Form */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {/* Host */}
              <div className="col-span-2">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {t('school.email.smtp.hostLabel')}
                </label>
                <input
                  type="text"
                  value={smtpForm.host}
                  onChange={(e) => setSmtpForm(prev => ({ ...prev, host: e.target.value }))}
                  placeholder="smtp.gmail.com"
                  required
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                />
              </div>

              {/* Port */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {t('school.email.smtp.portLabel')}
                </label>
                <input
                  type="number"
                  value={smtpForm.port}
                  onChange={(e) => setSmtpForm(prev => ({ ...prev, port: parseInt(e.target.value) }))}
                  placeholder="587"
                  required
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                />
              </div>

              {/* Secure */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {t('school.email.smtp.secureLabel')}
                </label>
                <select
                  value={smtpForm.secure ? 'true' : 'false'}
                  onChange={(e) => setSmtpForm(prev => ({ ...prev, secure: e.target.value === 'true' }))}
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                >
                  <option value="false">STARTTLS (587, 2587)</option>
                  <option value="true">SSL/TLS (465, 2465)</option>
                </select>
              </div>

              {/* User */}
              <div className="col-span-2">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {t('school.email.smtp.userLabel')}
                </label>
                <input
                  type="text"
                  value={smtpForm.user}
                  onChange={(e) => setSmtpForm(prev => ({ ...prev, user: e.target.value }))}
                  placeholder="your-email@gmail.com"
                  required
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                />
              </div>

              {/* Password */}
              <div className="col-span-2">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {t('school.email.smtp.passwordLabel')}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={smtpForm.password}
                    onChange={(e) => setSmtpForm(prev => ({ ...prev, password: e.target.value }))}
                    placeholder={isConfigured ? '••••••••' : t('school.email.smtp.passwordPlaceholder')}
                    required={!isConfigured}
                    className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 pr-12 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-300"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1">{t('school.email.smtp.passwordHint')}</p>
              </div>

              {/* From */}
              <div className="col-span-2">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {t('school.email.smtp.fromLabel')}
                </label>
                <input
                  type="email"
                  value={smtpForm.from}
                  onChange={(e) => setSmtpForm(prev => ({ ...prev, from: e.target.value }))}
                  placeholder="noreply@yourschool.com"
                  required
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                />
              </div>
            </div>

            {/* Save Button */}
            <button
              onClick={handleSaveSmtp}
              disabled={isSaving}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {isConfigured ? t('school.email.smtp.update') : t('school.email.smtp.save')}
            </button>
          </div>

          {/* Test Email Section */}
          {isConfigured && (
            <div className="pt-6 border-t border-slate-800">
              <h3 className="text-sm font-medium text-slate-300 mb-4">{t('school.email.test.title')}</h3>

              <form onSubmit={handleSendTest} className="space-y-3">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder={t('school.email.test.placeholder')}
                  required
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                />

                <button
                  type="submit"
                  disabled={isSendingTest || !testEmail}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
                >
                  {isSendingTest ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  {t('school.email.test.send')}
                </button>
              </form>

              {/* Test Status */}
              {testStatus !== 'idle' && (
                <div
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg mt-3 ${
                    testStatus === 'sending'
                      ? 'bg-slate-800 text-slate-300'
                      : testStatus === 'sent'
                      ? 'bg-emerald-900/50 text-emerald-400'
                      : 'bg-red-900/50 text-red-400'
                  }`}
                >
                  {testStatus === 'sending' && <Loader2 className="w-4 h-4 animate-spin" />}
                  {testStatus === 'sent' && <Check className="w-4 h-4" />}
                  {testStatus === 'error' && <AlertCircle className="w-4 h-4" />}
                  <span className="text-sm">
                    {testStatus === 'sending' && t('school.email.test.sending')}
                    {testStatus === 'sent' && (testMessage || t('school.email.test.sent'))}
                    {testStatus === 'error' && (testMessage || t('school.email.test.error'))}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
