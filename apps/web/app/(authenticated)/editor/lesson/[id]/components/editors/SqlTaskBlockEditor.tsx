'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Database, Loader2, ExternalLink } from 'lucide-react';
import type { ExternalDatabase } from '@/app/types';
import { authFetch } from '@/lib/auth-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

interface SqlTaskBlockEditorProps {
  content: {
    description?: string;
    database?: string;
    validationQuery?: string;
  };
  onUpdate: (content: { description?: string; database?: string; validationQuery?: string }) => void;
}

export default function SqlTaskBlockEditor({ content, onUpdate }: SqlTaskBlockEditorProps) {
  const t = useTranslations('editor');
  const tDb = useTranslations('editor.databases');

  const [databases, setDatabases] = useState<ExternalDatabase[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchDatabases = async () => {
      try {
        const response = await authFetch(`${API_URL}/databases`);

        if (response.ok) {
          const data = await response.json();
          setDatabases(data.databases.filter((db: ExternalDatabase) => db.isActive));
        }
      } catch {
        // Ignore fetch errors
      } finally {
        setIsLoading(false);
      }
    };

    fetchDatabases();
  }, []);

  const selectedDb = databases.find(db => db.slug === content?.database);

  return (
    <div className="space-y-3">
      {/* Description */}
      <div>
        <label className="block text-xs text-slate-400 mb-1">{t('taskDescription')}</label>
        <textarea
          value={content?.description || ''}
          onChange={(e) => onUpdate({ ...content, description: e.target.value })}
          rows={3}
          className="w-full px-3 py-2 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-white text-sm resize-y focus:border-indigo-500 focus:outline-none"
          placeholder={t('enterTaskDescription')}
        />
      </div>

      {/* Database Selector */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs text-slate-400">{t('database')}</label>
          <a
            href="/settings/school?tab=databases"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
          >
            {tDb('addDatabase')}
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-slate-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading...
          </div>
        ) : databases.length === 0 ? (
          <div className="px-3 py-3 rounded-lg bg-[var(--cosmic-bg-card)] border border-dashed border-slate-600 text-center">
            <Database className="w-5 h-5 text-slate-600 mx-auto mb-1" />
            <p className="text-sm text-slate-500">{tDb('noDatabases')}</p>
            <a
              href="/settings/school?tab=databases"
              className="inline-block mt-2 text-xs text-indigo-400 hover:text-indigo-300"
            >
              {tDb('addFirstDatabase')} →
            </a>
          </div>
        ) : (
          <select
            value={content?.database || ''}
            onChange={(e) => onUpdate({ ...content, database: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-white text-sm focus:border-indigo-500 focus:outline-none"
          >
            <option value="">{tDb('selectDatabase')}</option>
            {databases.map((db) => (
              <option key={db.id} value={db.slug}>
                {db.name} ({db.slug})
              </option>
            ))}
          </select>
        )}

        {selectedDb && (
          <div className="mt-2 p-2 rounded bg-indigo-500/10 border border-indigo-500/20 text-xs">
            <div className="flex items-center gap-2 text-indigo-300">
              <Database className="w-3.5 h-3.5" />
              <span className="font-medium">{selectedDb.name}</span>
            </div>
            {selectedDb.description && (
              <p className="mt-1 text-slate-400">{selectedDb.description}</p>
            )}
            <div className="flex items-center gap-3 mt-1 text-slate-500">
              <span>Max {selectedDb.maxRows} rows</span>
              <span>•</span>
              <span>Timeout: {selectedDb.maxQueryTime}ms</span>
            </div>
          </div>
        )}
      </div>

      {/* Expected Query */}
      <div>
        <label className="block text-xs text-slate-400 mb-1">
          {t('expectedQuery')} <span className="text-slate-600">({t('optional')})</span>
        </label>
        <textarea
          value={content?.validationQuery || ''}
          onChange={(e) => onUpdate({ ...content, validationQuery: e.target.value })}
          rows={2}
          className="w-full px-3 py-2 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-white font-mono text-sm resize-y focus:border-indigo-500 focus:outline-none"
          placeholder="SELECT * FROM users WHERE ..."
        />
        <p className="mt-1 text-xs text-slate-600">
          Optional: Query to validate student&apos;s answer
        </p>
      </div>
    </div>
  );
}
