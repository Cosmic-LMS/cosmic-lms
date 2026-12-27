'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, CheckCircle, XCircle, Clock, Table2, AlertCircle } from 'lucide-react';
import type { SqlQueryResult } from '@/app/types';
import { authFetch } from '@/lib/auth-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

interface SqlTaskBlockProps {
  content: {
    description?: string;
    database?: string;
    validationQuery?: string;
  };
  tLesson: (key: string, params?: Record<string, string>) => string;
  onSolved?: () => void;
  isSolved?: boolean;
}

interface DatabaseInfo {
  id: string;
  name: string;
  slug: string;
  description?: string;
  schemaImageUrl?: string;
  schemaPdfUrl?: string;
  maxRows: number;
}

export function SqlTaskBlock({ content, tLesson, onSolved, isSolved = false }: SqlTaskBlockProps) {
  const database = content?.database || '';

  const [userQuery, setUserQuery] = useState('');
  const [dbInfo, setDbInfo] = useState<DatabaseInfo | null>(null);
  const [isLoadingDb, setIsLoadingDb] = useState(true);
  const [isExecuting, setIsExecuting] = useState(false);
  const [result, setResult] = useState<SqlQueryResult | null>(null);
  const [isSchemaOpen, setIsSchemaOpen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [hasBeenSolved, setHasBeenSolved] = useState(isSolved);

  // Fetch database info
  useEffect(() => {
    const fetchDbInfo = async () => {
      if (!database) {
        setIsLoadingDb(false);
        return;
      }

      try {
        const response = await authFetch(`${API_URL}/databases/public/${database}`);

        if (response.ok) {
          const data = await response.json();
          setDbInfo(data.database);
        }
      } catch {
        // Ignore fetch errors
      } finally {
        setIsLoadingDb(false);
      }
    };

    fetchDbInfo();
  }, [database]);

  const executeQuery = async () => {
    if (!userQuery.trim() || !database) return;

    setIsExecuting(true);
    setResult(null);

    try {
      const response = await authFetch(`${API_URL}/databases/${database}/query`, {
        method: 'POST',
        body: JSON.stringify({
          query: userQuery,
          expectedQuery: content?.validationQuery || undefined,
        }),
      });

      const data = await response.json();
      setResult(data);

      // Check if task was solved successfully
      if (data.success && data.validation?.isCorrect && !hasBeenSolved) {
        setHasBeenSolved(true);
        onSolved?.();
      }
    } catch {
      setResult({
        success: false,
        error: 'Failed to execute query. Please try again.',
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl/Cmd + Enter to execute
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      executeQuery();
    }
  };

  return (
    <div className={`my-4 p-5 rounded-xl bg-gradient-to-br ${hasBeenSolved ? 'from-emerald-900/30 to-teal-900/20 border-emerald-500/30' : 'from-indigo-900/30 to-purple-900/20 border-indigo-500/30'} border space-y-4`}>
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className={`w-8 h-8 rounded-lg ${hasBeenSolved ? 'bg-emerald-500/20' : 'bg-indigo-500/20'} flex items-center justify-center`}>
          {hasBeenSolved ? (
            <CheckCircle className="w-5 h-5 text-emerald-400" />
          ) : (
            <span className="text-indigo-400 text-sm font-bold">SQL</span>
          )}
        </div>
        <span className={`font-medium ${hasBeenSolved ? 'text-emerald-300' : 'text-indigo-300'}`}>{tLesson('sqlTask')}</span>
        {hasBeenSolved && (
          <span className="ml-auto text-xs text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">{tLesson('completed')}</span>
        )}
      </div>

      {/* Schema Preview */}
      {dbInfo && (dbInfo.schemaImageUrl || dbInfo.schemaPdfUrl) && (
        <details
          className="group"
          open={isSchemaOpen}
          onToggle={(e) => setIsSchemaOpen((e.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer list-none text-slate-400 hover:text-white transition-colors inline-flex items-center text-sm">
            <span className="mr-2">{tLesson('databaseSchema')}</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className={`h-4 w-4 transition-transform ${isSchemaOpen ? 'rotate-180' : ''}`}
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.24a.75.75 0 01-1.06 0L5.21 8.29a.75.75 0 01.02-1.08z" clipRule="evenodd" />
            </svg>
          </summary>
          <div className="mt-3 bg-[var(--cosmic-bg-card)]/50 border border-slate-700 rounded-lg p-3">
            {dbInfo.schemaPdfUrl ? (
              <object
                data={dbInfo.schemaPdfUrl}
                type="application/pdf"
                className="w-full rounded"
                style={{ height: '500px' }}
              >
                {dbInfo.schemaImageUrl && (
                  <img
                    src={dbInfo.schemaImageUrl}
                    alt={`${tLesson('databaseSchema')}: ${dbInfo.name}`}
                    className="w-full h-auto rounded cursor-zoom-in"
                    onClick={() => setIsZoomed(true)}
                  />
                )}
              </object>
            ) : dbInfo.schemaImageUrl ? (
              <img
                src={dbInfo.schemaImageUrl}
                alt={`${tLesson('databaseSchema')}: ${dbInfo.name}`}
                className="w-full h-auto rounded cursor-zoom-in hover:opacity-90 transition-opacity"
                onClick={() => setIsZoomed(true)}
              />
            ) : null}

            <button
              onClick={() => setIsZoomed(true)}
              className="mt-2 text-xs text-slate-400 hover:text-white transition-colors"
            >
              {tLesson('clickToZoom')}
            </button>
          </div>
        </details>
      )}

      {/* Zoom Modal — shows the same source as the preview: PDF first, image otherwise */}
      {isZoomed && dbInfo && (dbInfo.schemaPdfUrl || dbInfo.schemaImageUrl) && createPortal(
        <div
          className="fixed inset-0 z-[2000] bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setIsZoomed(false)}
        >
          <button
            onClick={() => setIsZoomed(false)}
            className="absolute top-4 right-4 z-10 p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white"
          >
            <X className="w-6 h-6" />
          </button>
          {dbInfo.schemaPdfUrl ? (
            <object
              data={dbInfo.schemaPdfUrl}
              type="application/pdf"
              className="w-full h-full max-w-6xl rounded bg-white cursor-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <a
                href={dbInfo.schemaPdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block p-6 text-center text-indigo-600 underline"
                onClick={(e) => e.stopPropagation()}
              >
                {tLesson('openSchemaPdf')}
              </a>
            </object>
          ) : (
            <img
              src={dbInfo.schemaImageUrl}
              alt={`${tLesson('databaseSchema')}: ${dbInfo.name}`}
              className="max-w-full max-h-full object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          )}
        </div>,
        document.body
      )}

      {/* Description */}
      {content?.description && (
        <div className="bg-[var(--cosmic-bg-card)]/30 border border-slate-700/50 rounded-lg p-4">
          <p className="text-white/90 whitespace-pre-wrap">{content.description}</p>
        </div>
      )}

      {/* Database info */}
      {isLoadingDb ? (
        <div className="flex items-center gap-2 text-slate-400 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading database info...</span>
        </div>
      ) : dbInfo ? (
        <div className="flex items-center gap-2 text-slate-400 text-sm">
          <span>{tLesson('database')}:</span>
          <code className="text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded">{dbInfo.name}</code>
          <span className="text-slate-600">•</span>
          <span className="text-slate-500">{tLesson('maxRows')}: {dbInfo.maxRows}</span>
        </div>
      ) : database ? (
        <div className="flex items-center gap-2 text-amber-400 text-sm">
          <AlertCircle className="w-4 h-4" />
          <span>{tLesson('databaseNotFound')}</span>
        </div>
      ) : null}

      {/* Query Input */}
      <div className="space-y-2">
        <label className="block text-slate-400 text-sm">{tLesson('enterQuery')}</label>
        <textarea
          value={userQuery}
          onChange={(e) => setUserQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="SELECT * FROM table_name WHERE condition..."
          className="cosmic-night w-full bg-[#0d1117] border border-slate-700 rounded-lg px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 h-32 resize-y font-mono text-sm"
        />
        <p className="text-xs text-slate-600">
          Ctrl+Enter {tLesson('toExecute')}
        </p>
      </div>

      {/* Execute Button */}
      <div className="flex items-center gap-3">
        <button
          onClick={executeQuery}
          disabled={!userQuery.trim() || isExecuting || !dbInfo}
          className="bg-indigo-500 hover:bg-indigo-600 disabled:bg-slate-700 disabled:cursor-not-allowed text-white disabled:text-slate-400 px-6 py-2.5 rounded-lg font-medium transition-all flex items-center gap-2"
        >
          {isExecuting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {tLesson('executing')}
            </>
          ) : (
            tLesson('runQuery')
          )}
        </button>
      </div>

      {/* Results */}
      {result && (
        <div className="mt-4">
          {result.success ? (
            <div className="space-y-3">
              {/* Validation Status */}
              {result.validation && (
                <div className={`p-3 rounded-lg border ${
                  result.validation.isCorrect
                    ? 'bg-green-900/20 border-green-500/50'
                    : 'bg-amber-900/20 border-amber-500/50'
                }`}>
                  <div className="flex items-center gap-2">
                    {result.validation.isCorrect ? (
                      <>
                        <CheckCircle className="w-5 h-5 text-green-400" />
                        <span className="text-green-300 font-medium">{tLesson('validationPassed')}</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-5 h-5 text-amber-400" />
                        <span className="text-amber-300 font-medium">{tLesson('validationFailed')}</span>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Query Executed Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-slate-400">
                  <Table2 className="w-4 h-4" />
                  <span className="text-sm">{tLesson('queryExecuted')}</span>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-500">
                  <span className="flex items-center gap-1">
                    <Table2 className="w-3.5 h-3.5" />
                    {result.rowCount} {tLesson('rows')}
                    {result.truncated && ` (${tLesson('limitedTo')} ${result.maxRows})`}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {result.executionTimeMs}ms
                  </span>
                </div>
              </div>

              {/* Results Table */}
              {result.rows && result.rows.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-slate-700">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-800">
                        {result.fields?.map((field, i) => (
                          <th key={i} className="px-3 py-2 text-left text-slate-300 font-medium border-b border-slate-700">
                            {field.name}
                            <span className="ml-1 text-xs text-slate-500 font-normal">
                              ({field.dataType})
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.map((row, i) => (
                        <tr key={i} className="border-b border-slate-800 hover:bg-slate-800/50">
                          {result.fields?.map((field, j) => (
                            <td key={j} className="px-3 py-2 text-slate-300 font-mono text-xs">
                              {formatCellValue(row[field.name])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 text-center text-slate-500 bg-[var(--cosmic-bg-card)]/50 rounded-lg border border-slate-700">
                  {tLesson('noResults')}
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-lg bg-red-900/20 border border-red-500/50">
              <div className="flex items-start gap-2">
                <XCircle className="w-5 h-5 text-red-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-red-300 font-medium">
                    {result.errorCode === 'db_unavailable'
                      ? tLesson('databaseUnavailableTitle')
                      : tLesson('queryError')}
                  </p>
                  <p className="text-red-200/80 text-sm mt-1">
                    {result.errorCode === 'db_unavailable'
                      ? tLesson('databaseUnavailable')
                      : result.error}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function formatCellValue(value: unknown): string {
  if (value === null) return 'NULL';
  if (value === undefined) return '';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}
