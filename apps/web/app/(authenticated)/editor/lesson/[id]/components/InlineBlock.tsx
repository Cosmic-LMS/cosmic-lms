'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslations, useLocale } from 'next-intl';
import { GripVertical, Trash2, Type, ChevronDown, MoreVertical, Link2, Share2, Unlink, Pencil } from 'lucide-react';
import { ContentBlock } from '@/app/types';
import RichTextEditor from './RichTextEditor';
import { VideoPlayer } from '@/app/components/ui/VideoPlayer';
import { sanitizeCustomHtml, sanitizeHtml } from '@/app/utils/sanitize';
import {
  TestBlockEditor,
  ModalBlockEditor,
  TaskBlockEditor,
  blockTypeIcons,
  getBlockTypeLabel
} from './editors';
import ImageUploadInput from '@/app/components/ui/ImageUploadInput';

function HtmlBlockEditor({ content, updateContent, t }: {
  content: any;
  updateContent: (updates: Record<string, any>) => void;
  t: (key: string) => string;
}) {
  const [showPreview, setShowPreview] = useState(false);

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500 bg-slate-800/50 px-3 py-2 rounded-lg border border-slate-700/50">
        {t('htmlBlockHint')}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShowPreview(false)}
          className={`px-3 py-1 text-xs rounded-lg transition-colors ${
            !showPreview ? 'bg-indigo-500 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
          }`}
        >
          HTML
        </button>
        <button
          type="button"
          onClick={() => setShowPreview(true)}
          className={`px-3 py-1 text-xs rounded-lg transition-colors ${
            showPreview ? 'bg-indigo-500 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
          }`}
        >
          {t('preview')}
        </button>
      </div>
      {showPreview ? (
        <div
          className="w-full min-h-[120px] px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm"
          dangerouslySetInnerHTML={{ __html: sanitizeCustomHtml(content?.html || '') }}
        />
      ) : (
        <textarea
          value={content?.html || ''}
          onChange={(e) => updateContent({ html: e.target.value })}
          rows={8}
          className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-sm placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors resize-y"
          placeholder={t('enterHtml')}
        />
      )}
    </div>
  );
}

interface InlineBlockProps {
  block: ContentBlock;
  onUpdate: (data: Partial<ContentBlock>) => void;
  onDelete: () => void;
  onMakeShared?: (blockId: string) => void;
  onDetach?: (blockId: string) => void;
  onEditShared?: (sourceId: string) => void;
  onUnshare?: (blockId: string) => void;
  professionId?: number;
}

export default function InlineBlock({ block, onUpdate, onDelete, onMakeShared, onDetach, onEditShared, onUnshare, professionId }: InlineBlockProps) {
  const t = useTranslations('editor');
  const locale = useLocale();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isLinked = !!block.sharing?.sourceId;
  const isSource = !!block.sharing?.name && !block.sharing?.sourceId;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const Icon = blockTypeIcons[block.type] || Type;

  const updateContent = (updates: Record<string, any>) => {
    onUpdate({
      content: { ...block.content, ...updates },
    });
  };

  // Render inline editor based on block type
  const renderEditor = () => {
    switch (block.type) {
      case 'text':
        return (
          <RichTextEditor
            initialContent={block.content?.text || ''}
            onChange={(html) => updateContent({ text: html })}
            placeholder={t('enterText')}
            professionId={professionId}
          />
        );

      case 'image':
        return (
          <div className="space-y-3">
            <ImageUploadInput
              value={block.mediaUrl || block.content?.url || ''}
              onChange={(url) => onUpdate({ mediaUrl: url })}
              entityType="content_block"
              entityId={block.id}
              field="mediaUrl"
              placeholder={t('imageUrl')}
            />
            <input
              type="text"
              value={block.content?.alt || ''}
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
              value={block.content?.language || 'javascript'}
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
              value={block.content?.code || ''}
              onChange={(e) => updateContent({ code: e.target.value })}
              rows={6}
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-mono text-sm placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors resize-y"
              placeholder={t('enterCode')}
            />
          </div>
        );

      case 'test':
        return <TestBlockEditor block={block} onUpdate={onUpdate} />;

      case 'button':
        return (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 bg-slate-800/50 px-3 py-2 rounded-lg border border-slate-700/50">
              {t('buttonBlockHint')}
            </p>
            <input
              type="text"
              value={block.content?.text || ''}
              onChange={(e) => updateContent({ text: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
              placeholder={t('enterButtonText')}
            />
          </div>
        );

      case 'video':
        return (
          <div className="space-y-3">
            {/* Video URL */}
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t('videoUrl')}</label>
              <input
                type="text"
                value={block.content?.url || block.mediaUrl || ''}
                onChange={(e) => {
                  onUpdate({ mediaUrl: e.target.value });
                  updateContent({ url: e.target.value });
                }}
                className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
                placeholder="https://youtube.com/watch?v=... or https://vimeo.com/..."
              />
            </div>

            {/* Advanced Settings Spoiler */}
            <details className="group">
              <summary className="cursor-pointer list-none text-slate-400 hover:text-white transition-colors inline-flex items-center text-xs py-1">
                <ChevronDown className="w-3 h-3 mr-1 transition-transform group-open:rotate-180" />
                {t('advancedSettings')}
              </summary>
              <div className="mt-2 space-y-3 pl-4 border-l border-slate-700">
                {/* Poster/Thumbnail URL */}
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t('videoPoster')}</label>
                  <input
                    type="text"
                    value={block.content?.poster || ''}
                    onChange={(e) => updateContent({ poster: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
                    placeholder={t('videoPosterPlaceholder')}
                  />
                </div>

                {/* Subtitles URL */}
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t('videoSubtitles')}</label>
                  <input
                    type="text"
                    value={block.content?.subtitlesUrl || ''}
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

                {/* Caption */}
                <div>
                  <label className="block text-xs text-slate-400 mb-1">{t('videoCaption')}</label>
                  <input
                    type="text"
                    value={block.content?.caption || ''}
                    onChange={(e) => updateContent({ caption: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
                    placeholder={t('videoCaptionPlaceholder')}
                  />
                </div>
              </div>
            </details>

            {/* Video Preview */}
            {(block.content?.url || block.mediaUrl) && (
              <div className="rounded-lg overflow-hidden bg-slate-800">
                <VideoPlayer
                  src={block.content?.url || block.mediaUrl || ''}
                  poster={block.content?.poster}
                  subtitles={block.content?.subtitles}
                />
              </div>
            )}
          </div>
        );

      case 'task':
        return <TaskBlockEditor block={block} onUpdate={onUpdate} />;

      case 'sql-task':
        return (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t('taskDescription')}</label>
              <RichTextEditor
                initialContent={block.content?.description || ''}
                onChange={(html) => updateContent({ description: html })}
                placeholder={t('enterTaskDescription')}
                professionId={professionId}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">{t('expectedQuery')}</label>
              <textarea
                value={block.content?.expectedQuery || ''}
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
                value={block.content?.database || ''}
                onChange={(e) => updateContent({ database: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
                placeholder={t('databaseName')}
              />
            </div>
          </div>
        );

      case 'modal':
        return <ModalBlockEditor block={block} onUpdate={onUpdate} />;

      case 'html':
        return <HtmlBlockEditor content={block.content} updateContent={updateContent} t={t} />;

      default:
        return (
          <div className="text-slate-400 text-sm">
            {t('unsupportedBlockType')}: {block.type}
          </div>
        );
    }
  };

  // Render content preview for linked blocks (read-only)
  const renderLinkedPreview = () => {
    switch (block.type) {
      case 'text':
        return block.content?.text ? (
          <div className="prose prose-invert prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeHtml(block.content.text) }} />
        ) : (
          <p className="text-slate-500 text-sm italic">{t('emptyText')}</p>
        );
      case 'image':
        return (block.mediaUrl || block.content?.url) ? (
          <img src={block.mediaUrl || block.content?.url} alt={block.content?.alt || ''} className="max-h-48 rounded-lg" />
        ) : (
          <p className="text-slate-500 text-sm italic">{t('noImage')}</p>
        );
      case 'code':
        return (
          <pre className="bg-slate-800 rounded-lg p-3 text-sm text-slate-300 font-mono overflow-x-auto max-h-48">
            <code>{block.content?.code || ''}</code>
          </pre>
        );
      case 'video':
        return (block.content?.url || block.mediaUrl) ? (
          <div className="rounded-lg overflow-hidden bg-slate-800 max-h-48">
            <VideoPlayer src={block.content?.url || block.mediaUrl || ''} poster={block.content?.poster} subtitles={block.content?.subtitles} />
          </div>
        ) : null;
      case 'html':
        return block.content?.html ? (
          <div className="max-h-48 overflow-hidden" dangerouslySetInnerHTML={{ __html: sanitizeCustomHtml(block.content.html) }} />
        ) : (
          <p className="text-slate-500 text-sm italic">{t('emptyText')}</p>
        );
      default:
        return (
          <div className="text-sm text-slate-400">
            {getBlockTypeLabel(block.type, t)}
          </div>
        );
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-block-type={block.type}
      className={`rounded-xl border bg-slate-800/50 hover:border-slate-600 transition-all ${
        isLinked ? 'border-indigo-500/30' : isSource ? 'border-emerald-500/30' : 'border-slate-700'
      }`}
    >
      {/* Block Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-700/50">
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing p-1 rounded hover:bg-slate-700 text-slate-400"
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="p-1.5 rounded-lg bg-slate-700/50">
            <Icon className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <span className="text-sm font-medium text-slate-300">
            {getBlockTypeLabel(block.type, t)}
          </span>

          {/* Shared badge */}
          {isLinked && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-300">
              <Link2 className="w-3 h-3" />
              {block.sharing?.sourceName || t('sharedBlocks.linked')}
            </span>
          )}
          {isSource && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300">
              <Share2 className="w-3 h-3" />
              {block.sharing?.name}
            </span>
          )}
        </div>

        {/* Action menu */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(!menuOpen);
            }}
            className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
            data-testid="block-menu-toggle"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-1 z-50 w-52 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="py-1">
                {/* Make shared (only for regular blocks without sharing) */}
                {!block.sharing && !block.id.startsWith('temp-') && onMakeShared && (
                  <button
                    onClick={() => { setMenuOpen(false); onMakeShared(block.id); }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    <Share2 className="w-4 h-4 text-slate-400" />
                    {t('sharedBlocks.makeShared')}
                  </button>
                )}

                {/* Edit source (only for linked blocks) */}
                {isLinked && onEditShared && (
                  <button
                    onClick={() => { setMenuOpen(false); onEditShared(block.sharing!.sourceId!); }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    <Pencil className="w-4 h-4 text-slate-400" />
                    {t('sharedBlocks.editSource')}
                  </button>
                )}

                {/* Detach (only for linked blocks) */}
                {isLinked && onDetach && (
                  <button
                    onClick={() => { setMenuOpen(false); onDetach(block.id); }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    <Unlink className="w-4 h-4 text-slate-400" />
                    {t('sharedBlocks.detach')}
                  </button>
                )}

                {/* Unshare (only for source blocks) */}
                {isSource && onUnshare && (
                  <button
                    onClick={() => { setMenuOpen(false); onUnshare(block.id); }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    <Unlink className="w-4 h-4 text-slate-400" />
                    {t('sharedBlocks.unshare')}
                  </button>
                )}

                {/* Delete */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                    onDelete();
                  }}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-400 hover:bg-slate-800 hover:text-red-300 transition-colors"
                  data-testid="delete-block"
                >
                  <Trash2 className="w-4 h-4" />
                  {t('delete')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Block Content */}
      <div className="p-4">
        {isLinked ? (
          <div className="space-y-3">
            {/* Read-only preview */}
            <div className="opacity-80 pointer-events-none">
              {renderLinkedPreview()}
            </div>
            {/* Edit source link */}
            {onEditShared && block.sharing?.sourceId && (
              <button
                onClick={() => onEditShared(block.sharing!.sourceId!)}
                className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors"
              >
                {t('sharedBlocks.goToSource')}
              </button>
            )}
          </div>
        ) : (
          renderEditor()
        )}
      </div>
    </div>
  );
}
