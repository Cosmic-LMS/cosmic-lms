'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { X, Plus, Search } from 'lucide-react';
import { GlossaryTerm } from '@/app/types';
import { getEditorGlossaryTerms, createGlossaryTerm } from '@/app/api/editor';
import { slugify } from '@/app/components/editor/glossary/slugify';

interface GlossaryTermPickerModalProps {
  isOpen: boolean;
  professionId: number;
  selectedText: string;
  onClose: () => void;
  onSelect: (term: GlossaryTerm) => void;
}

export default function GlossaryTermPickerModal({
  isOpen,
  professionId,
  selectedText,
  onClose,
  onSelect,
}: GlossaryTermPickerModalProps) {
  const t = useTranslations('editor');
  const [terms, setTerms] = useState<GlossaryTerm[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newShortDef, setNewShortDef] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setQuery(selectedText.trim());
    setShowCreate(false);
    setNewTitle(selectedText.trim());
    setNewShortDef('');
    setCreateError(null);

    let cancelled = false;
    setIsLoading(true);
    getEditorGlossaryTerms(professionId)
      .then((data) => {
        if (!cancelled) setTerms(data);
      })
      .catch((err) => {
        console.error('Failed to load glossary terms:', err);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, professionId, selectedText]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return terms;
    return terms.filter(
      (term) =>
        term.title.toLowerCase().includes(q) ||
        term.shortDefinition.toLowerCase().includes(q),
    );
  }, [terms, query]);

  const handleCreate = async () => {
    const title = newTitle.trim();
    const shortDefinition = newShortDef.trim();
    if (!title || !shortDefinition) {
      setCreateError(t('glossary.picker.requiredFields'));
      return;
    }
    try {
      setIsCreating(true);
      setCreateError(null);
      const term = await createGlossaryTerm({
        professionId,
        title,
        slug: slugify(title),
        shortDefinition,
        isActive: true,
      });
      onSelect(term);
      onClose();
    } catch (err: any) {
      setCreateError(err?.message || t('glossary.picker.createError'));
    } finally {
      setIsCreating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
      <div className="relative w-full max-w-lg rounded-xl bg-slate-900 border border-slate-700 shadow-2xl">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 p-1 text-slate-400 hover:text-white"
          aria-label="Close"
          type="button"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="p-5">
          <h3 className="text-lg font-semibold text-white mb-3">
            {t('glossary.picker.title')}
          </h3>

          {!showCreate && (
            <>
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('glossary.picker.searchPlaceholder')}
                  className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded text-white text-sm focus:outline-none focus:border-indigo-500"
                  autoFocus
                />
              </div>

              <div className="max-h-72 overflow-y-auto space-y-1 mb-3">
                {isLoading && (
                  <p className="text-sm text-slate-400 py-4 text-center">
                    {t('glossary.picker.loading')}
                  </p>
                )}
                {!isLoading && filtered.length === 0 && (
                  <p className="text-sm text-slate-400 py-4 text-center">
                    {t('glossary.picker.empty')}
                  </p>
                )}
                {!isLoading &&
                  filtered.map((term) => (
                    <button
                      key={term.id}
                      onClick={() => {
                        onSelect(term);
                        onClose();
                      }}
                      type="button"
                      className="w-full text-left px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700"
                    >
                      <div className="text-sm font-medium text-white">{term.title}</div>
                      <div className="text-xs text-slate-400 line-clamp-2">
                        {term.shortDefinition}
                      </div>
                    </button>
                  ))}
              </div>

              <button
                onClick={() => {
                  setNewTitle(query.trim() || selectedText.trim());
                  setShowCreate(true);
                }}
                type="button"
                className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 rounded text-white text-sm"
              >
                <Plus className="w-4 h-4" />
                {t('glossary.picker.createNew')}
              </button>
            </>
          )}

          {showCreate && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  {t('glossary.picker.titleLabel')}
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded text-white text-sm focus:outline-none focus:border-indigo-500"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  {t('glossary.picker.shortDefLabel')}
                </label>
                <textarea
                  value={newShortDef}
                  onChange={(e) => setNewShortDef(e.target.value.slice(0, 300))}
                  rows={3}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded text-white text-sm focus:outline-none focus:border-indigo-500"
                />
                <div className="text-xs text-slate-500 text-right mt-1">
                  {newShortDef.length}/300
                </div>
              </div>
              {createError && (
                <p className="text-sm text-red-400">{createError}</p>
              )}
              <div className="flex gap-2">
                <button
                  onClick={() => setShowCreate(false)}
                  type="button"
                  disabled={isCreating}
                  className="flex-1 px-3 py-2 bg-slate-700 hover:bg-slate-600 rounded text-white text-sm disabled:opacity-50"
                >
                  {t('glossary.picker.back')}
                </button>
                <button
                  onClick={handleCreate}
                  type="button"
                  disabled={isCreating}
                  className="flex-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 rounded text-white text-sm disabled:opacity-50"
                >
                  {isCreating ? t('glossary.picker.creating') : t('glossary.picker.create')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
