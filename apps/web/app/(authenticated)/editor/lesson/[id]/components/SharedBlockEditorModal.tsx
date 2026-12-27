'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { X, Save, Loader2, Type, ChevronDown, Unlink } from 'lucide-react';
import { ContentBlock } from '@/app/types';
import { updateSharedBlock, unshareBlock, getSharedBlocks } from '@/app/api/editor';
import { Button } from '@/app/components/ui/Button';
import RichTextEditor from './RichTextEditor';
import { VideoPlayer } from '@/app/components/ui/VideoPlayer';
import ImageUploadInput from '@/app/components/ui/ImageUploadInput';
import {
  TestBlockEditor,
  ModalBlockEditor,
  TaskBlockEditor,
  blockTypeIcons,
  getBlockTypeLabel,
} from './editors';

interface SharedBlockEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  block: ContentBlock | null;
  onSaved: () => void;
}

export default function SharedBlockEditorModal({ isOpen, onClose, block, onSaved }: SharedBlockEditorModalProps) {
  const t = useTranslations('editor');
  const locale = useLocale();
  const [editBlock, setEditBlock] = useState<ContentBlock | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && block) {
      if (block.lessonId === 0) {
        // Block is from another lesson - fetch it from shared blocks list
        setLoading(true);
        getSharedBlocks().then(blocks => {
          const found = blocks.find(b => b.id === block.id);
          if (found) {
            setEditBlock({
              id: found.id,
              lessonId: 0,
              type: found.type,
              content: found.content,
              mediaUrl: found.mediaUrl,
              position: 0,
              isActive: true,
              sharing: found.sharing,
            });
          }
        }).catch(console.error).finally(() => setLoading(false));
      } else {
        setEditBlock({ ...block });
      }
    }
  }, [isOpen, block]);

  const handleUpdate = useCallback((data: Partial<ContentBlock>) => {
    setEditBlock((prev) => prev ? { ...prev, ...data } : prev);
  }, []);

  const updateContent = useCallback((updates: Record<string, any>) => {
    setEditBlock((prev) => {
      if (!prev) return prev;
      return { ...prev, content: { ...prev.content, ...updates } };
    });
  }, []);

  const handleSave = async () => {
    if (!editBlock || !block) return;
    setSaving(true);
    try {
      await updateSharedBlock(block.id, {
        content: editBlock.content,
        mediaUrl: editBlock.mediaUrl,
        type: editBlock.type,
      });
      onSaved();
      onClose();
    } catch (error) {
      console.error('Failed to save shared block:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleUnshare = async () => {
    if (!block) return;
    if (!confirm(t('sharedBlocks.confirmUnshare'))) return;
    try {
      await unshareBlock(block.id);
      onSaved();
      onClose();
    } catch (error) {
      console.error('Failed to unshare block:', error);
    }
  };

  if (!isOpen || (!editBlock && !loading)) return null;

  if (loading || !editBlock) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center">
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
        <div className="relative bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-12">
          <Loader2 className="w-8 h-8 text-slate-400 animate-spin mx-auto" />
        </div>
      </div>
    );
  }

  const Icon = blockTypeIcons[editBlock.type] || Type;

  const renderEditor = () => {
    switch (editBlock.type) {
      case 'text':
        return (
          <RichTextEditor
            initialContent={editBlock.content?.text || ''}
            onChange={(html) => updateContent({ text: html })}
            placeholder={t('enterText')}
          />
        );

      case 'image':
        return (
          <div className="space-y-3">
            <ImageUploadInput
              value={editBlock.mediaUrl || editBlock.content?.url || ''}
              onChange={(url) => handleUpdate({ mediaUrl: url })}
              entityType="content_block"
              entityId={editBlock.id}
              field="mediaUrl"
              placeholder={t('imageUrl')}
            />
            <input
              type="text"
              value={editBlock.content?.alt || ''}
              onChange={(e) => updateContent({ alt: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
              placeholder={t('altText')}
            />
          </div>
        );

      case 'code':
        return (
          <div className="space-y-3">
            <select
              value={editBlock.content?.language || 'javascript'}
              onChange={(e) => updateContent({ language: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
            >
              <option value="javascript">JavaScript</option>
              <option value="typescript">TypeScript</option>
              <option value="python">Python</option>
              <option value="sql">SQL</option>
              <option value="html">HTML</option>
              <option value="css">CSS</option>
              <option value="json">JSON</option>
              <option value="bash">Bash</option>
            </select>
            <textarea
              value={editBlock.content?.code || ''}
              onChange={(e) => updateContent({ code: e.target.value })}
              rows={6}
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-sm placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors resize-y"
              placeholder={t('enterCode')}
            />
          </div>
        );

      case 'test':
        return <TestBlockEditor block={editBlock} onUpdate={handleUpdate} />;

      case 'button':
        return (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 bg-slate-800/50 px-3 py-2 rounded-lg border border-slate-700/50">
              {t('buttonBlockHint')}
            </p>
            <input
              type="text"
              value={editBlock.content?.text || ''}
              onChange={(e) => updateContent({ text: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
              placeholder={t('enterButtonText')}
            />
          </div>
        );

      case 'video':
        return (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t('videoUrl')}</label>
              <input
                type="text"
                value={editBlock.content?.url || editBlock.mediaUrl || ''}
                onChange={(e) => {
                  handleUpdate({ mediaUrl: e.target.value });
                  updateContent({ url: e.target.value });
                }}
                className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
                placeholder="https://youtube.com/watch?v=... or https://vimeo.com/..."
              />
            </div>
            <details className="group">
              <summary className="cursor-pointer list-none text-slate-400 hover:text-white transition-colors inline-flex items-center text-xs py-1">
                <ChevronDown className="w-3 h-3 mr-1 transition-transform group-open:rotate-180" />
                {t('advancedSettings')}
              </summary>
              <div className="mt-2 space-y-3 pl-4 border-l border-slate-700">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t('videoPoster')}</label>
                  <input
                    type="text"
                    value={editBlock.content?.poster || ''}
                    onChange={(e) => updateContent({ poster: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
                    placeholder={t('videoPosterPlaceholder')}
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t('videoSubtitles')}</label>
                  <input
                    type="text"
                    value={editBlock.content?.subtitlesUrl || ''}
                    onChange={(e) => {
                      const url = e.target.value;
                      updateContent({
                        subtitlesUrl: url,
                        subtitles: url ? [{
                          src: url,
                          label: t('videoSubtitles'),
                          language: locale,
                          default: true
                        }] : undefined
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
                    placeholder={t('videoSubtitlesPlaceholder')}
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t('videoCaption')}</label>
                  <input
                    type="text"
                    value={editBlock.content?.caption || ''}
                    onChange={(e) => updateContent({ caption: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
                    placeholder={t('videoCaptionPlaceholder')}
                  />
                </div>
              </div>
            </details>
            {(editBlock.content?.url || editBlock.mediaUrl) && (
              <div className="rounded-lg overflow-hidden bg-slate-800">
                <VideoPlayer
                  src={editBlock.content?.url || editBlock.mediaUrl || ''}
                  poster={editBlock.content?.poster}
                  subtitles={editBlock.content?.subtitles}
                />
              </div>
            )}
          </div>
        );

      case 'task':
        return <TaskBlockEditor block={editBlock} onUpdate={handleUpdate} />;

      case 'sql-task':
        return (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t('taskDescription')}</label>
              <RichTextEditor
                initialContent={editBlock.content?.description || ''}
                onChange={(html) => updateContent({ description: html })}
                placeholder={t('enterTaskDescription')}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t('expectedQuery')}</label>
              <textarea
                value={editBlock.content?.expectedQuery || ''}
                onChange={(e) => updateContent({ expectedQuery: e.target.value })}
                rows={3}
                className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-sm placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors resize-y"
                placeholder="SELECT * FROM ..."
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t('database')}</label>
              <input
                type="text"
                value={editBlock.content?.database || ''}
                onChange={(e) => updateContent({ database: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
                placeholder={t('databaseName')}
              />
            </div>
          </div>
        );

      case 'modal':
        return <ModalBlockEditor block={editBlock} onUpdate={handleUpdate} />;

      default:
        return (
          <div className="text-slate-400 text-sm">
            {t('unsupportedBlockType')}: {editBlock.type}
          </div>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl mx-4 max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-slate-700/50">
              <Icon className="w-4 h-4 text-indigo-400" />
            </div>
            <h2 className="text-lg font-semibold text-white">{t('sharedBlocks.editorTitle')}</h2>
            {editBlock.sharing?.name && (
              <span className="text-sm text-slate-400">&mdash; {editBlock.sharing.name}</span>
            )}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Editor */}
        <div className="flex-1 overflow-y-auto p-5">
          {renderEditor()}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-5 py-4 border-t border-slate-700">
          <button
            onClick={handleUnshare}
            className="flex items-center gap-1.5 px-3 py-2 text-sm text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <Unlink className="w-4 h-4" />
            {t('sharedBlocks.unshare')}
          </button>
          <div className="flex-1" />
          <Button variant="secondary" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
                {t('saving')}
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                {t('save')}
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
