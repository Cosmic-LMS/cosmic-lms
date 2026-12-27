'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Database,
  Plus,
  Edit2,
  Trash2,
  Loader2,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  AlertCircle,
  Server,
} from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { useDatabases } from './hooks/useDatabases';
import { DatabaseForm } from './forms/DatabaseForm';
import type { ExternalDatabase, ExternalDatabaseForm } from '@/app/types';

const initialFormData: ExternalDatabaseForm = {
  name: '',
  description: '',
  host: '',
  port: 5432,
  databaseName: '',
  username: '',
  password: '',
  sslMode: 'prefer',
  schemaImageUrl: '',
  schemaPdfUrl: '',
  maxQueryTime: 5000,
  maxRows: 100,
};

export const DatabasesManager: React.FC = () => {
  const t = useTranslations('editor.databases');

  const {
    databases,
    isLoading,
    isSaving,
    error,
    parseUrl,
    addDatabase,
    editDatabase,
    removeDatabase,
    testConnection,
    testConnectionInline,
  } = useDatabases();

  const [showForm, setShowForm] = useState(false);
  const [editingDatabase, setEditingDatabase] = useState<ExternalDatabase | null>(null);
  const [formData, setFormData] = useState<ExternalDatabaseForm>(initialFormData);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const openForm = (database?: ExternalDatabase) => {
    if (database) {
      setFormData({
        name: database.name,
        description: database.description || '',
        host: database.host,
        port: database.port,
        databaseName: database.databaseName,
        username: database.username,
        password: '',
        sslMode: database.sslMode,
        schemaImageUrl: database.schemaImageUrl || '',
        schemaPdfUrl: database.schemaPdfUrl || '',
        maxQueryTime: database.maxQueryTime,
        maxRows: database.maxRows,
      });
      setEditingDatabase(database);
    } else {
      setFormData(initialFormData);
      setEditingDatabase(null);
    }
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingDatabase(null);
    setFormData(initialFormData);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    let success: boolean;

    if (editingDatabase) {
      // Don't send password if it's empty (keep existing)
      const updateData = { ...formData };
      if (!updateData.password) {
        delete updateData.password;
      }
      success = await editDatabase(editingDatabase.id, updateData);
    } else {
      success = await addDatabase(formData);
    }

    if (success) {
      closeForm();
      showToast(editingDatabase ? t('databaseUpdated') : t('databaseCreated'));
    }
  };

  const handleTestConnection = async (id: string) => {
    setTestingId(id);
    const result = await testConnection(id);
    setTestingId(null);

    if (result.success) {
      showToast(t('connectionSuccess'));
    } else {
      showToast(result.message, 'error');
    }
  };

  const handleDelete = async (id: string) => {
    const success = await removeDatabase(id);
    if (success) {
      setDeleteConfirm(null);
      showToast(t('databaseDeleted'));
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    const toast = document.createElement('div');
    toast.className = `fixed bottom-4 right-4 px-6 py-3 rounded-lg shadow-lg z-50 animate-fade-in ${
      type === 'success' ? 'bg-green-600' : 'bg-red-600'
    } text-white`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3000);
  };

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return null;
    return new Date(dateString).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (isLoading && databases.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">{t('title')}</h1>
          <p className="text-slate-400 mt-1">{t('description')}</p>
        </div>
        <Button
          variant="primary"
          onClick={() => openForm()}
          className="flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          {t('addDatabase')}
        </Button>
      </div>

      {error && (
        <div className="bg-red-900/20 border border-red-500/50 text-red-200 px-4 py-3 rounded-lg flex items-center gap-2">
          <AlertCircle className="w-5 h-5" />
          {error}
        </div>
      )}

      {/* Info Banner */}
      <div className="bg-indigo-900/20 border border-indigo-500/30 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <Server className="w-5 h-5 text-indigo-400 mt-0.5" />
          <div>
            <h3 className="text-indigo-300 font-medium">{t('securityNote')}</h3>
            <p className="text-slate-400 text-sm mt-1">{t('securityDescription')}</p>
          </div>
        </div>
      </div>

      {/* Databases List */}
      {databases.length === 0 ? (
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-xl p-12 text-center">
          <Database className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-white mb-2">{t('noDatabases')}</h3>
          <p className="text-slate-400 mb-6">{t('noDatabasesDescription')}</p>
          <Button variant="primary" onClick={() => openForm()}>
            <Plus className="w-4 h-4 mr-2" />
            {t('addFirstDatabase')}
          </Button>
        </div>
      ) : (
        <div className="grid gap-4">
          {databases.map((database) => (
            <div
              key={database.id}
              className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 hover:border-slate-700 rounded-xl p-6 transition-all"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-indigo-600/20 rounded-xl flex items-center justify-center">
                    <Database className="w-6 h-6 text-indigo-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="text-lg font-semibold text-white">{database.name}</h3>
                      {database.lastTestSuccess != null && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                            database.lastTestSuccess
                              ? 'bg-green-500/20 text-green-400'
                              : 'bg-red-500/20 text-red-400'
                          }`}
                        >
                          {database.lastTestSuccess ? (
                            <>
                              <CheckCircle className="w-3 h-3" />
                              {t('connected')}
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" />
                              {t('failed')}
                            </>
                          )}
                        </span>
                      )}
                      {!database.isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-500/20 text-slate-400">
                          {t('inactive')}
                        </span>
                      )}
                    </div>
                    {database.description && (
                      <p className="text-slate-400 text-sm mt-1">{database.description}</p>
                    )}
                    <div className="flex items-center gap-4 mt-3 text-sm text-slate-500">
                      <span className="font-mono">
                        {database.host}:{database.port}/{database.databaseName}
                      </span>
                      <span>•</span>
                      <span>{database.username}@</span>
                      <span>•</span>
                      <span>SSL: {database.sslMode}</span>
                    </div>
                    {database.lastTestedAt && (
                      <div className="flex items-center gap-1 mt-2 text-xs text-slate-500">
                        <Clock className="w-3 h-3" />
                        {t('lastTested')}: {formatDate(database.lastTestedAt)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleTestConnection(database.id)}
                    disabled={testingId === database.id}
                    title={t('testConnection')}
                  >
                    {testingId === database.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openForm(database)}
                    title={t('edit')}
                  >
                    <Edit2 className="w-4 h-4" />
                  </Button>
                  {deleteConfirm === database.id ? (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteConfirm(null)}
                      >
                        {t('cancel')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDelete(database.id)}
                        className="text-red-400 hover:text-red-300"
                      >
                        {t('confirmDelete')}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteConfirm(database.id)}
                      title={t('delete')}
                    >
                      <Trash2 className="w-4 h-4 text-red-400" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Quick Stats */}
              <div className="flex items-center gap-6 mt-4 pt-4 border-t border-slate-800">
                <div className="text-sm">
                  <span className="text-slate-500">{t('maxQueryTime')}:</span>{' '}
                  <span className="text-slate-300">{database.maxQueryTime}ms</span>
                </div>
                <div className="text-sm">
                  <span className="text-slate-500">{t('maxRows')}:</span>{' '}
                  <span className="text-slate-300">{database.maxRows}</span>
                </div>
                <div className="text-sm">
                  <span className="text-slate-500">{t('slug')}:</span>{' '}
                  <code className="text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded text-xs">
                    {database.slug}
                  </code>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Database Form Modal */}
      <DatabaseForm
        isOpen={showForm}
        isEditing={!!editingDatabase}
        isSaving={isSaving}
        formData={formData}
        onClose={closeForm}
        onSubmit={handleSubmit}
        onChange={setFormData}
        onParseUrl={parseUrl}
        onTestConnection={async (data) => {
          // When editing and password is empty, use the saved password from DB
          if (editingDatabase && !data.password) {
            return testConnection(editingDatabase.id);
          }
          return testConnectionInline(data);
        }}
      />
    </div>
  );
};
