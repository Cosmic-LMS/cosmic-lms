'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { X, Search, Link2, Loader2, Type } from 'lucide-react';
import { getSharedBlocks, SharedBlockInfo } from '@/app/api/editor';
import { blockTypeIcons, getBlockTypeLabel } from './editors';

interface SharedBlockPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (block: SharedBlockInfo) => void;
}

export default function SharedBlockPicker({ isOpen, onClose, onSelect }: SharedBlockPickerProps) {
  const t = useTranslations('editor');
  const [blocks, setBlocks] = useState<SharedBlockInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      loadBlocks();
    }
  }, [isOpen]);

  const loadBlocks = async () => {
    setLoading(true);
    try {
      const data = await getSharedBlocks();
      setBlocks(data);
    } catch (error) {
      console.error('Failed to load shared blocks:', error);
    } finally {
      setLoading(false);
    }
  };

  const filtered = blocks.filter((b) =>
    (b.sharing.name || '').toLowerCase().includes(search.toLowerCase())
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-indigo-400" />
            <h2 className="text-lg font-semibold text-white">{t('sharedBlocks.pickerTitle')}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 py-3 border-b border-slate-700/50">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
              placeholder={t('sharedBlocks.pickerSearch')}
              autoFocus
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-slate-400">{t('sharedBlocks.pickerEmpty')}</p>
              <p className="text-sm text-slate-500 mt-1">{t('sharedBlocks.pickerEmptyHint')}</p>
            </div>
          ) : (
            <div className="space-y-1">
              {filtered.map((block) => {
                const Icon = blockTypeIcons[block.type] || Type;
                return (
                  <button
                    key={block.id}
                    onClick={() => onSelect(block)}
                    className="w-full flex items-center gap-3 px-3 py-3 rounded-lg hover:bg-slate-800 transition-colors text-left group"
                  >
                    <div className="p-1.5 rounded-lg bg-slate-700/50 group-hover:bg-slate-700">
                      <Icon className="w-4 h-4 text-indigo-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {block.sharing.name}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {getBlockTypeLabel(block.type, t)}
                        {block.courseTitle && ` \u00b7 ${block.courseTitle}`}
                        {block.lessonTitle && ` \u00b7 ${block.lessonTitle}`}
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 shrink-0">
                      {t('sharedBlocks.usages', { count: block.refCount })}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
