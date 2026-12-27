'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Trash2 } from 'lucide-react';
import { ContentBlock } from '@/app/types';
import SqlTaskBlockEditor from './SqlTaskBlockEditor';

interface ModalBlockEditorProps {
  block: ContentBlock;
  onUpdate: (data: Partial<ContentBlock>) => void;
}

export default function ModalBlockEditor({ block, onUpdate }: ModalBlockEditorProps) {
  const t = useTranslations('editor');
  
  const nestedBlocks = Array.isArray(block.content?.blocks) ? block.content.blocks : [];
  
  const updateContent = (updates: Record<string, any>) => {
    onUpdate({ content: { ...block.content, ...updates } });
  };

  const getNestedBlockTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      text: t('textBlock'),
      image: t('imageBlock'),
      code: t('codeBlock'),
      test: t('testBlock'),
      'sql-task': t('sqlTaskBlock'),
    };
    return labels[type] || type;
  };

  const addNestedBlock = (type: string) => {
    const newBlock = {
      id: -Date.now(),
      block_type: type,
      position: nestedBlocks.length,
      content: type === 'text' ? { text: '' } 
        : type === 'code' ? { code: '', language: 'sql' }
        : type === 'sql-task' ? { description: '', database: '', validationQuery: '' }
        : {}
    };
    updateContent({ blocks: [...nestedBlocks, newBlock] });
  };

  const updateNestedBlock = (index: number, updates: any) => {
    const newBlocks = [...nestedBlocks];
    newBlocks[index] = { ...newBlocks[index], ...updates };
    updateContent({ blocks: newBlocks });
  };

  const removeNestedBlock = (index: number) => {
    const newBlocks = nestedBlocks.filter((_: any, i: number) => i !== index);
    updateContent({ blocks: newBlocks });
  };

  const display = block.content?.display === 'spoiler' ? 'spoiler' : 'modal';

  return (
    <div className="space-y-4">
      {/* Display mode */}
      <div>
        <label className="block text-xs text-slate-400 mb-1">{t('modalDisplay')}</label>
        <div className="inline-flex rounded-lg bg-slate-800 border border-slate-700 p-0.5">
          {(['modal', 'spoiler'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => updateContent({ display: mode })}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                display === mode ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t(mode === 'modal' ? 'modalDisplayModal' : 'modalDisplaySpoiler')}
            </button>
          ))}
        </div>
      </div>

      {/* Trigger Text */}
      <div>
        <label className="block text-xs text-slate-400 mb-1">{t('triggerButtonText')}</label>
        <input
          type="text"
          value={block.content?.triggerText || ''}
          onChange={(e) => updateContent({ triggerText: e.target.value })}
          className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 text-sm"
          placeholder={t('enterTriggerText')}
        />
      </div>

      {/* Nested Blocks */}
      <div>
        <label className="block text-xs text-slate-400 mb-2">{t('modalContent')}</label>
        <div className="space-y-3 p-3 rounded-lg bg-[var(--cosmic-bg-card)]/50 border border-slate-700">
          {nestedBlocks.length === 0 ? (
            <p className="text-slate-500 text-sm text-center py-4">{t('noNestedBlocks')}</p>
          ) : (
            nestedBlocks.map((nested: any, index: number) => (
              <div key={nested.id || index} className="p-3 rounded-lg bg-slate-800 border border-slate-700">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-indigo-400">
                    {getNestedBlockTypeLabel(nested.block_type || nested.type)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeNestedBlock(index)}
                    className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                
                {/* Render nested block editor based on type */}
                {(nested.block_type === 'text' || nested.type === 'text') && (
                  <textarea
                    value={nested.content?.text || ''}
                    onChange={(e) => updateNestedBlock(index, { content: { ...nested.content, text: e.target.value } })}
                    rows={2}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-white text-sm resize-y"
                    placeholder={t('enterText')}
                  />
                )}
                
                {(nested.block_type === 'code' || nested.type === 'code') && (
                  <textarea
                    value={nested.content?.code || ''}
                    onChange={(e) => updateNestedBlock(index, { content: { ...nested.content, code: e.target.value } })}
                    rows={3}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-white font-mono text-sm resize-y"
                    placeholder="-- SQL code..."
                  />
                )}
                
                {(nested.block_type === 'sql-task' || nested.type === 'sql-task') && (
                  <SqlTaskBlockEditor
                    content={nested.content || {}}
                    onUpdate={(newContent) => updateNestedBlock(index, { content: newContent })}
                  />
                )}

                {(nested.block_type === 'image' || nested.type === 'image') && (
                  <input
                    type="text"
                    value={nested.media_url || nested.content?.url || ''}
                    onChange={(e) => updateNestedBlock(index, { media_url: e.target.value, content: { ...nested.content, url: e.target.value } })}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-white text-sm"
                    placeholder={t('imageUrl')}
                  />
                )}
              </div>
            ))
          )}
          
          {/* Add nested block buttons */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-700">
            <button onClick={() => addNestedBlock('text')} className="px-2 py-1 text-xs bg-slate-700 hover:bg-slate-600 text-white rounded">+ {t('textBlock')}</button>
            <button onClick={() => addNestedBlock('code')} className="px-2 py-1 text-xs bg-slate-700 hover:bg-slate-600 text-white rounded">+ {t('codeBlock')}</button>
            <button onClick={() => addNestedBlock('sql-task')} className="px-2 py-1 text-xs bg-slate-700 hover:bg-slate-600 text-white rounded">+ {t('sqlTaskBlock')}</button>
            <button onClick={() => addNestedBlock('image')} className="px-2 py-1 text-xs bg-slate-700 hover:bg-slate-600 text-white rounded">+ {t('imageBlock')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
