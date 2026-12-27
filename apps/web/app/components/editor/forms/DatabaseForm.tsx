'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { X, Database, Loader2, CheckCircle, XCircle, Link } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import type { ExternalDatabaseForm, ParsedDatabaseUrl, ConnectionTestResult } from '@/app/types';

interface DatabaseFormProps {
  isOpen: boolean;
  isEditing: boolean;
  isSaving: boolean;
  formData: ExternalDatabaseForm;
  onClose: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onChange: (data: ExternalDatabaseForm) => void;
  onParseUrl: (url: string) => Promise<ParsedDatabaseUrl | null>;
  onTestConnection: (data: ExternalDatabaseForm) => Promise<ConnectionTestResult>;
}

export const DatabaseForm: React.FC<DatabaseFormProps> = ({
  isOpen,
  isEditing,
  isSaving,
  formData,
  onClose,
  onSubmit,
  onChange,
  onParseUrl,
  onTestConnection,
}) => {
  const t = useTranslations('editor.databases');
  const [urlInput, setUrlInput] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);

  // Reset state when form closes
  useEffect(() => {
    if (!isOpen) {
      setUrlInput('');
      setParseError(null);
      setTestResult(null);
    }
  }, [isOpen]);

  const handleParseUrl = async () => {
    if (!urlInput.trim()) return;

    setIsParsing(true);
    setParseError(null);

    try {
      const parsed = await onParseUrl(urlInput);
      if (parsed) {
        onChange({
          ...formData,
          host: parsed.host,
          port: parsed.port,
          databaseName: parsed.databaseName,
          username: parsed.username,
          password: parsed.password,
          sslMode: parsed.sslMode,
        });
        setUrlInput('');
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to parse URL');
    } finally {
      setIsParsing(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);

    try {
      const result = await onTestConnection(formData);
      setTestResult(result);
    } finally {
      setIsTesting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-[var(--cosmic-bg-card)] border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600/20 rounded-lg flex items-center justify-center">
              <Database className="w-5 h-5 text-indigo-400" />
            </div>
            <h2 className="text-xl font-semibold text-white">
              {isEditing ? t('editDatabase') : t('addDatabase')}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-6 space-y-6">
          {/* URL Parser Section */}
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
            <label className="block text-sm font-medium text-slate-300 mb-2">
              <Link className="w-4 h-4 inline mr-2" />
              {t('pasteConnectionUrl')}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="postgresql://user:password@host:5432/database"
                className="flex-1 bg-[var(--cosmic-bg-card)] border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent font-mono text-sm"
              />
              <Button
                type="button"
                variant="secondary"
                onClick={handleParseUrl}
                disabled={!urlInput.trim() || isParsing}
              >
                {isParsing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  t('parse')
                )}
              </Button>
            </div>
            {parseError && (
              <p className="mt-2 text-sm text-red-400">{parseError}</p>
            )}
          </div>

          <div className="border-t border-slate-700 pt-6">
            <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider mb-4">
              {t('connectionDetails')}
            </h3>

            {/* Name and Description */}
            <div className="grid grid-cols-1 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('name')} *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => onChange({ ...formData, name: e.target.value })}
                  placeholder={t('namePlaceholder')}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('description')}
                </label>
                <input
                  type="text"
                  value={formData.description || ''}
                  onChange={(e) => onChange({ ...formData, description: e.target.value })}
                  placeholder={t('descriptionPlaceholder')}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
            </div>

            {/* Host and Port */}
            <div className="grid grid-cols-3 gap-4 mb-4">
              <div className="col-span-2">
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('host')} *
                </label>
                <input
                  type="text"
                  required
                  value={formData.host}
                  onChange={(e) => onChange({ ...formData, host: e.target.value })}
                  placeholder="db.example.com"
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('port')}
                </label>
                <input
                  type="number"
                  value={formData.port}
                  onChange={(e) => onChange({ ...formData, port: parseInt(e.target.value) || 5432 })}
                  min={1}
                  max={65535}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
            </div>

            {/* Database Name */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-300 mb-1">
                {t('databaseName')} *
              </label>
              <input
                type="text"
                required
                value={formData.databaseName}
                onChange={(e) => onChange({ ...formData, databaseName: e.target.value })}
                placeholder="my_database"
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>

            {/* Username and Password */}
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('username')} *
                </label>
                <input
                  type="text"
                  required
                  value={formData.username}
                  onChange={(e) => onChange({ ...formData, username: e.target.value })}
                  placeholder="db_user"
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('password')} {!isEditing && '*'}
                </label>
                <input
                  type="password"
                  required={!isEditing}
                  value={formData.password || ''}
                  onChange={(e) => onChange({ ...formData, password: e.target.value })}
                  placeholder={isEditing ? t('leaveBlankToKeep') : '••••••••'}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
            </div>

            {/* SSL Mode */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-300 mb-1">
                {t('sslMode')}
              </label>
              <select
                value={formData.sslMode}
                onChange={(e) => onChange({ ...formData, sslMode: e.target.value as 'disable' | 'prefer' | 'require' })}
                className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              >
                <option value="prefer">{t('sslPrefer')}</option>
                <option value="require">{t('sslRequire')}</option>
                <option value="disable">{t('sslDisable')}</option>
              </select>
            </div>
          </div>

          {/* Schema URLs */}
          <div className="border-t border-slate-700 pt-6">
            <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider mb-4">
              {t('schemaDocumentation')}
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('schemaImageUrl')}
                </label>
                <input
                  type="url"
                  value={formData.schemaImageUrl || ''}
                  onChange={(e) => onChange({ ...formData, schemaImageUrl: e.target.value })}
                  placeholder="https://example.com/schema.png"
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('schemaPdfUrl')}
                </label>
                <input
                  type="url"
                  value={formData.schemaPdfUrl || ''}
                  onChange={(e) => onChange({ ...formData, schemaPdfUrl: e.target.value })}
                  placeholder="https://example.com/schema.pdf"
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm"
                />
              </div>
            </div>
          </div>

          {/* Limits */}
          <div className="border-t border-slate-700 pt-6">
            <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider mb-4">
              {t('queryLimits')}
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('maxQueryTime')}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    value={formData.maxQueryTime}
                    onChange={(e) => onChange({ ...formData, maxQueryTime: parseInt(e.target.value) || 5000 })}
                    min={1000}
                    max={30000}
                    className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">
                    ms
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1">
                  {t('maxRows')}
                </label>
                <input
                  type="number"
                  value={formData.maxRows}
                  onChange={(e) => onChange({ ...formData, maxRows: parseInt(e.target.value) || 100 })}
                  min={10}
                  max={1000}
                  className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Test Connection Button and Result */}
          <div className="border-t border-slate-700 pt-6">
            <Button
              type="button"
              variant="secondary"
              onClick={handleTestConnection}
              disabled={isTesting || !formData.host || !formData.databaseName || !formData.username || (!isEditing && !formData.password)}
              className="w-full"
            >
              {isTesting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {t('testingConnection')}
                </>
              ) : (
                t('testConnection')
              )}
            </Button>

            {testResult && (
              <div
                className={`mt-3 p-4 rounded-lg ${
                  testResult.success
                    ? 'bg-green-900/20 border border-green-500/50'
                    : 'bg-red-900/20 border border-red-500/50'
                }`}
              >
                <div className="flex items-center gap-2">
                  {testResult.success ? (
                    <CheckCircle className="w-5 h-5 text-green-400" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-400" />
                  )}
                  <span className={testResult.success ? 'text-green-300' : 'text-red-300'}>
                    {testResult.success ? t('connectionSuccess') : testResult.message}
                  </span>
                </div>
                {testResult.success && testResult.latencyMs && (
                  <p className="mt-1 text-sm text-slate-400">
                    {t('latency')}: {testResult.latencyMs}ms
                    {testResult.serverVersion && ` • ${testResult.serverVersion}`}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-700">
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('cancel')}
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {t('saving')}
                </>
              ) : isEditing ? (
                t('saveChanges')
              ) : (
                t('createDatabase')
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
