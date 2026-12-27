'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Check, AlertCircle, Trash2, Eye, EyeOff, Wifi } from 'lucide-react';
import {
  getStorageSettings,
  updateStorageSettings,
  deleteStorageSettings,
  testStorageConnection,
  StorageSettings
} from '@/app/api/settings';

const STORAGE_PROVIDERS = [
  { id: 's3', name: 'Amazon S3', endpoint: 'https://s3.{region}.amazonaws.com' },
  { id: 'minio', name: 'MinIO', endpoint: '' },
  { id: 'r2', name: 'Cloudflare R2', endpoint: 'https://{account_id}.r2.cloudflarestorage.com' },
  { id: 'digitalocean', name: 'DigitalOcean Spaces', endpoint: 'https://{region}.digitaloceanspaces.com' },
  { id: 'other', name: 'Other S3-compatible', endpoint: '' },
];

export function StorageSection() {
  const t = useTranslations('settings');

  const [isConfigured, setIsConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [showSecretKey, setShowSecretKey] = useState(false);

  // Storage Form
  const [storageForm, setStorageForm] = useState<StorageSettings>({
    provider: 's3',
    endpoint: '',
    region: '',
    bucket: '',
    accessKeyId: '',
    secretAccessKey: '',
    publicUrl: '',
  });

  // Test Connection
  const [isTesting, setIsTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');

  useEffect(() => {
    loadStorageSettings();
  }, []);

  const loadStorageSettings = async () => {
    try {
      const response = await getStorageSettings();
      setIsConfigured(response.configured);
      if (response.storage) {
        setStorageForm(prev => ({
          ...prev,
          ...response.storage,
          secretAccessKey: '' // Never show secret key
        }));
      }
    } catch (error) {
      console.error('Failed to load storage settings:', error);
      setIsConfigured(false);
    } finally {
      setIsLoading(false);
    }
  };

  const translateApiError = (error: unknown): string => {
    const message = error instanceof Error ? error.message : String(error);
    const details = error instanceof Error ? (error as any).details : '';
    const errorMap: Record<string, string> = {
      'STORAGE_CONNECTION_FAILED': t('school.storage.errors.connectionFailed'),
      'STORAGE_NOT_CONFIGURED': t('school.storage.errors.notConfigured'),
      'STORAGE_TEST_FAILED': t('school.storage.errors.testFailed'),
    };
    const translated = errorMap[message] || message;
    return details ? `${translated} (${details})` : translated;
  };

  const handleSave = async () => {
    setIsSaving(true);
    setStatus('saving');
    setErrorMessage('');

    try {
      await updateStorageSettings(storageForm);
      setStatus('saved');
      setIsConfigured(true);
      setStorageForm(prev => ({ ...prev, secretAccessKey: '' }));
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to save storage settings:', error);
      setStatus('error');
      setErrorMessage(translateApiError(error));
      setTimeout(() => {
        setStatus('idle');
        setErrorMessage('');
      }, 5000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(t('school.storage.deleteConfirm'))) {
      return;
    }

    setIsSaving(true);
    setStatus('saving');

    try {
      await deleteStorageSettings();
      setStatus('saved');
      setIsConfigured(false);
      setStorageForm({
        provider: 's3',
        endpoint: '',
        region: '',
        bucket: '',
        accessKeyId: '',
        secretAccessKey: '',
        publicUrl: '',
      });
      setTimeout(() => setStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to delete storage settings:', error);
      setStatus('error');
      setErrorMessage(translateApiError(error));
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
      const response = await testStorageConnection();
      setTestStatus('success');
      setTestMessage(response.message);
      setTimeout(() => {
        setTestStatus('idle');
        setTestMessage('');
      }, 5000);
    } catch (error) {
      console.error('Failed to test storage connection:', error);
      setTestStatus('error');
      setTestMessage(translateApiError(error));
      setTimeout(() => {
        setTestStatus('idle');
        setTestMessage('');
      }, 5000);
    } finally {
      setIsTesting(false);
    }
  };

  const handleProviderChange = (providerId: string) => {
    const provider = STORAGE_PROVIDERS.find(p => p.id === providerId);
    setStorageForm(prev => ({
      ...prev,
      provider: providerId,
      endpoint: provider?.endpoint || prev.endpoint,
    }));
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
                <h3 className="font-medium text-emerald-300">{t('school.storage.configured')}</h3>
                <p className="text-sm text-emerald-200/70 mt-1">
                  {t('school.storage.bucket')}: {storageForm.bucket}
                </p>
                {storageForm.region && (
                  <p className="text-sm text-emerald-200/70">
                    {t('school.storage.region')}: {storageForm.region}
                  </p>
                )}
              </div>
              <button
                onClick={handleDelete}
                disabled={isSaving}
                className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded-lg transition-colors"
                title={t('school.storage.delete')}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Storage Form */}
        <div className="space-y-4">
          {/* Provider Select */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('school.storage.providerLabel')}
            </label>
            <select
              value={storageForm.provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
            >
              {STORAGE_PROVIDERS.map(provider => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Endpoint */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.storage.endpointLabel')}
              </label>
              <input
                type="text"
                value={storageForm.endpoint}
                onChange={(e) => setStorageForm(prev => ({ ...prev, endpoint: e.target.value }))}
                placeholder="https://s3.us-east-1.amazonaws.com"
                required
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
              <p className="text-xs text-slate-500 mt-1">{t('school.storage.endpointHint')}</p>
            </div>

            {/* Region */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.storage.regionLabel')} <span className="text-slate-500 font-normal">({t('school.optional')})</span>
              </label>
              <input
                type="text"
                value={storageForm.region}
                onChange={(e) => setStorageForm(prev => ({ ...prev, region: e.target.value }))}
                placeholder="us-east-1"
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
              <p className="text-xs text-slate-500 mt-1">{t('school.storage.regionHint')}</p>
            </div>

            {/* Bucket */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.storage.bucketLabel')}
              </label>
              <input
                type="text"
                value={storageForm.bucket}
                onChange={(e) => setStorageForm(prev => ({ ...prev, bucket: e.target.value }))}
                placeholder="my-bucket"
                required
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>

            {/* Access Key ID */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.storage.accessKeyLabel')}
              </label>
              <input
                type="text"
                value={storageForm.accessKeyId}
                onChange={(e) => setStorageForm(prev => ({ ...prev, accessKeyId: e.target.value }))}
                placeholder="AKIAIOSFODNN7EXAMPLE"
                required
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
            </div>

            {/* Secret Access Key */}
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.storage.secretKeyLabel')}
              </label>
              <div className="relative">
                <input
                  type={showSecretKey ? 'text' : 'password'}
                  value={storageForm.secretAccessKey || ''}
                  onChange={(e) => setStorageForm(prev => ({ ...prev, secretAccessKey: e.target.value }))}
                  placeholder={isConfigured ? '••••••••' : t('school.storage.secretKeyPlaceholder')}
                  required={!isConfigured}
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 pr-12 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowSecretKey(!showSecretKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-300"
                >
                  {showSecretKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Public URL (optional) */}
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                {t('school.storage.publicUrlLabel')}
                <span className="text-slate-500 ml-1">({t('school.optional')})</span>
              </label>
              <input
                type="text"
                value={storageForm.publicUrl || ''}
                onChange={(e) => setStorageForm(prev => ({ ...prev, publicUrl: e.target.value }))}
                placeholder="https://cdn.example.com"
                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors"
              />
              <p className="text-xs text-slate-500 mt-1">{t('school.storage.publicUrlHint')}</p>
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
              {isConfigured ? t('school.storage.update') : t('school.storage.save')}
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
                {t('school.storage.testConnection')}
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
              {testStatus === 'testing' && t('school.storage.testing')}
              {testStatus === 'success' && (testMessage || t('school.storage.testSuccess'))}
              {testStatus === 'error' && (testMessage || t('school.storage.testError'))}
            </span>
          </div>
        )}

        {/* Help Section */}
        <div className="bg-indigo-950/30 border border-indigo-500/20 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-indigo-400 mt-0.5" />
            <div>
              <h3 className="font-medium text-indigo-300">{t('school.storage.helpTitle')}</h3>
              <p className="text-sm text-indigo-200/70 mt-1">
                {t('school.storage.helpDescription')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
