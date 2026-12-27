'use client';

import React, { useState, useCallback, forwardRef, useImperativeHandle, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import {
  Type,
  Image,
  Code,
  CheckSquare,
  MousePointer,
  Video,
  FileText,
  Database,
  Maximize2,
  Plus,
  Link2,
  CodeXml,
} from 'lucide-react';
import { ContentBlock, FeatureFlag } from '@/app/types';
import { getFeatureFlags, FEATURE_FLAG_KEYS, mergeWithDefaultFlags } from '@/app/api/settings';
import { makeBlockShared, detachBlock, unshareBlock, getContentBlocks, SharedBlockInfo } from '@/app/api/editor';
import InlineBlock from './InlineBlock';
import SharedBlockPicker from './SharedBlockPicker';
import SharedBlockEditorModal from './SharedBlockEditorModal';

// Block type definition for categories
interface BlockTypeConfig {
  type: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint?: string;
}

interface BlockCategory {
  key: string;
  labelKey: string;
  blocks: BlockTypeConfig[];
}

// Insert block button component
interface InsertBlockButtonProps {
  position: number;
  categories: BlockCategory[];
  onInsert: (type: string, position: number) => void;
  onImportShared: (position: number) => void;
  t: (key: string) => string;
}

const InsertBlockButton: React.FC<InsertBlockButtonProps> = ({ position, categories, onInsert, onImportShared, t }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Auto-scroll to show the dropdown menu when opened
  useEffect(() => {
    if (isOpen && menuRef.current) {
      requestAnimationFrame(() => {
        menuRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }, [isOpen]);

  const handleSelect = (type: string) => {
    onInsert(type, position);
    setIsOpen(false);
  };

  return (
    <div
      className="relative group py-1"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => !isOpen && setIsHovered(false)}
    >
      {/* Hover line with plus button */}
      <div
        className={`flex items-center justify-center transition-opacity duration-200 ${
          isHovered || isOpen ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex-1 h-px bg-gradient-to-r from-transparent via-indigo-500/50 to-transparent" />
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={`mx-2 w-6 h-6 rounded-full flex items-center justify-center transition-all duration-200 ${
            isOpen
              ? 'bg-indigo-500 text-white scale-110'
              : 'bg-slate-700 text-slate-400 hover:bg-indigo-500 hover:text-white hover:scale-110'
          }`}
        >
          <Plus className="w-4 h-4" />
        </button>
        <div className="flex-1 h-px bg-gradient-to-r from-transparent via-indigo-500/50 to-transparent" />
      </div>

      {/* Dropdown menu */}
      {isOpen && (
        <div
          ref={menuRef}
          className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-50 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
        >
          <div className="p-2 max-h-80 overflow-y-auto">
            {/* Import shared block button */}
            <div className="mb-2">
              <button
                onClick={() => {
                  setIsOpen(false);
                  onImportShared(position);
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-indigo-300 hover:bg-indigo-500/10 rounded-lg transition-colors text-left border border-indigo-500/20 bg-indigo-500/5"
              >
                <Link2 className="w-4 h-4" />
                <span>{t('sharedBlocks.importShared')}</span>
              </button>
            </div>

            {categories.map((category) => (
              <div key={category.key} className="mb-2 last:mb-0">
                <p className="text-[10px] text-slate-500 uppercase tracking-wider px-2 py-1">
                  {t(category.labelKey)}
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {category.blocks.map(({ type, icon: Icon, label }) => (
                    <button
                      key={type}
                      onClick={() => handleSelect(type)}
                      className="flex items-center gap-2 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors text-left"
                    >
                      <Icon className="w-4 h-4 text-slate-400" />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// Base blocks are always available
const BASE_BLOCK_TYPES = ['text', 'image', 'video', 'button'];

// Map block types to feature flag keys
const BLOCK_TYPE_TO_FLAG: Record<string, string> = {
  'code': FEATURE_FLAG_KEYS.CONTENT_BLOCK_CODE,
  'test': FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST,
  'task': FEATURE_FLAG_KEYS.CONTENT_BLOCK_TASK,
  'modal': FEATURE_FLAG_KEYS.CONTENT_BLOCK_MODAL,
  'sql-task': FEATURE_FLAG_KEYS.CONTENT_BLOCK_SQL_TASK,
  'html': FEATURE_FLAG_KEYS.CONTENT_BLOCK_HTML,
};

interface ContentBlocksListProps {
  lessonId: number;
  initialBlocks: ContentBlock[];
  onBlocksChange: (blocks: ContentBlock[]) => void;
  professionId?: number;
}

export interface ContentBlocksListRef {
  getBlocks: () => ContentBlock[];
}

const ContentBlocksList = forwardRef<ContentBlocksListRef, ContentBlocksListProps>(
  ({ lessonId, initialBlocks, onBlocksChange, professionId }, ref) => {
    const t = useTranslations('editor');
    const [blocks, setBlocks] = useState<ContentBlock[]>(initialBlocks);
    const [tempIdCounter, setTempIdCounter] = useState(-1);
    const [enabledFlags, setEnabledFlags] = useState<Set<string>>(new Set());
    const [, setFlagsLoaded] = useState(false);

    // Shared blocks state
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickerInsertPosition, setPickerInsertPosition] = useState(0);
    const [editorModalOpen, setEditorModalOpen] = useState(false);
    const [editingSharedBlock, setEditingSharedBlock] = useState<ContentBlock | null>(null);

    // Load feature flags on mount
    useEffect(() => {
      const loadFlags = async () => {
        try {
          const fetchedFlags = await getFeatureFlags();
          // Merge with defaults to ensure all flags are present
          const flags = mergeWithDefaultFlags(fetchedFlags);
          const enabled = new Set<string>(
            flags
              .filter((f: FeatureFlag) => f.enabled)
              .map((f: FeatureFlag) => f.key)
          );
          setEnabledFlags(enabled);
        } catch (error) {
          console.error('Failed to load feature flags:', error);
          // On error, enable all blocks by default
          setEnabledFlags(new Set(Object.values(BLOCK_TYPE_TO_FLAG)));
        } finally {
          setFlagsLoaded(true);
        }
      };
      loadFlags();
    }, []);

    const sensors = useSensors(
      useSensor(PointerSensor, {
        activationConstraint: { distance: 8 },
      }),
      useSensor(KeyboardSensor, {
        coordinateGetter: sortableKeyboardCoordinates,
      })
    );

    useImperativeHandle(ref, () => ({
      getBlocks: () => blocks,
    }));

    // Синхронизация с родительским компонентом при изменении blocks
    // Используем ref чтобы избежать бесконечного цикла
    const prevBlocksRef = useRef<ContentBlock[]>(blocks);
    useEffect(() => {
      if (prevBlocksRef.current !== blocks) {
        prevBlocksRef.current = blocks;
        onBlocksChange(blocks);
      }
    }, [blocks, onBlocksChange]);

    const updateBlocksWithPositions = useCallback((newBlocks: ContentBlock[]) => {
      const blocksWithPositions = newBlocks.map((block, index) => ({
        ...block,
        position: index,
      }));
      setBlocks(blocksWithPositions);
      onBlocksChange(blocksWithPositions);
    }, [onBlocksChange]);

    const handleDragEnd = (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const oldIndex = blocks.findIndex((b) => b.id === active.id);
      const newIndex = blocks.findIndex((b) => b.id === over.id);

      if (oldIndex !== -1 && newIndex !== -1) {
        const newBlocks = arrayMove(blocks, oldIndex, newIndex);
        updateBlocksWithPositions(newBlocks);
      }
    };

    const createBlock = useCallback((type: string, insertAtPosition?: number, sharing?: ContentBlock['sharing'], sourceContent?: any, sourceMediaUrl?: string) => {
      const tempId = `temp-${tempIdCounter}`;
      setTempIdCounter((prev) => prev - 1);

      let defaultContent: any = {};

      switch (type) {
        case 'text':
          defaultContent = { text: '' };
          break;
        case 'image':
          defaultContent = { alt: '' };
          break;
        case 'code':
          defaultContent = { code: '', language: 'javascript' };
          break;
        case 'test':
          defaultContent = {
            question: '',
            questionType: 'multiple-choice',
            options: [
              { id: '1', text: '', isCorrect: false },
              { id: '2', text: '', isCorrect: false },
            ],
          };
          break;
        case 'button':
          defaultContent = { text: t('defaultButtonText') };
          break;
        case 'video':
          defaultContent = { url: '' };
          break;
        case 'task':
          defaultContent = {
            description: '',
            expectedAnswer: '',
          };
          break;
        case 'sql-task':
          defaultContent = {
            description: '',
            expectedQuery: '',
            database: '',
          };
          break;
        case 'modal':
          defaultContent = {
            triggerText: '',
            modalContent: '',
          };
          break;
        case 'html':
          defaultContent = { html: '' };
          break;
      }

      const newBlock: ContentBlock = {
        id: tempId,
        lessonId,
        type,
        content: sourceContent ?? defaultContent,
        mediaUrl: sourceMediaUrl,
        position: insertAtPosition ?? blocks.length,
        isActive: true,
        sharing: sharing || null,
      };

      // Insert at specific position or append to end
      if (insertAtPosition !== undefined) {
        const newBlocks = [
          ...blocks.slice(0, insertAtPosition),
          newBlock,
          ...blocks.slice(insertAtPosition),
        ];
        updateBlocksWithPositions(newBlocks);
      } else {
        updateBlocksWithPositions([...blocks, newBlock]);
      }
    }, [blocks, lessonId, tempIdCounter, updateBlocksWithPositions]);

    // Ref для отслеживания удаленных блоков (чтобы игнорировать их обновления)
    const deletedBlockIds = useRef<Set<string>>(new Set());

    const handleUpdateBlock = useCallback((blockId: string, data: Partial<ContentBlock>) => {
      // Игнорируем обновления для удаленных блоков
      if (deletedBlockIds.current.has(String(blockId))) return;

      setBlocks(currentBlocks => {
        // Проверяем, существует ли блок (может быть удален)
        const blockExists = currentBlocks.some((block) => String(block.id) === String(blockId));
        if (!blockExists) return currentBlocks;

        const newBlocks = currentBlocks.map((block, index) =>
          String(block.id) === String(blockId)
            ? { ...block, ...data, position: index }
            : { ...block, position: index }
        );
        return newBlocks;
      });
    }, []);

    const handleDeleteBlock = useCallback((blockId: string) => {
      if (!confirm(t('deleteBlockConfirm'))) return;

      // Помечаем блок как удаленный, чтобы игнорировать его обновления
      deletedBlockIds.current.add(String(blockId));

      setBlocks(currentBlocks => {
        const newBlocks = currentBlocks
          .filter((block) => String(block.id) !== String(blockId))
          .map((block, index) => ({ ...block, position: index }));
        return newBlocks;
      });
    }, [t]);

    // Shared blocks handlers
    const handleMakeShared = useCallback(async (blockId: string) => {
      const name = prompt(t('sharedBlocks.enterName'));
      if (!name?.trim()) return;

      try {
        const updated = await makeBlockShared(blockId, name.trim());
        setBlocks(currentBlocks =>
          currentBlocks.map(b =>
            String(b.id) === String(blockId) ? { ...b, sharing: updated.sharing } : b
          )
        );
      } catch (error) {
        console.error('Failed to make block shared:', error);
      }
    }, [t]);

    const handleDetach = useCallback(async (blockId: string) => {
      if (!confirm(t('sharedBlocks.confirmDetach'))) return;

      const block = blocks.find(b => String(b.id) === String(blockId));
      if (!block?.sharing?.sourceId) return;

      try {
        await detachBlock(block.sharing.sourceId, blockId);
        // Reload blocks to get the detached version with snapshotted content
        const freshBlocks = await getContentBlocks(lessonId);
        setBlocks(freshBlocks);
      } catch (error) {
        console.error('Failed to detach block:', error);
      }
    }, [blocks, lessonId, t]);

    const handleUnshare = useCallback(async (blockId: string) => {
      if (!confirm(t('sharedBlocks.confirmUnshare'))) return;

      try {
        await unshareBlock(blockId);
        const freshBlocks = await getContentBlocks(lessonId);
        setBlocks(freshBlocks);
      } catch (error) {
        console.error('Failed to unshare block:', error);
      }
    }, [lessonId, t]);

    const handleEditShared = useCallback((sourceId: string) => {
      // Find the source block data from current blocks (it may be in this lesson)
      // The modal will load the full block from the API
      const localBlock = blocks.find(b => String(b.id) === String(sourceId));
      if (localBlock) {
        setEditingSharedBlock(localBlock);
      } else {
        // Source is in another lesson - create a minimal block reference for the modal
        setEditingSharedBlock({
          id: sourceId,
          lessonId: 0,
          type: 'text',
          content: null,
          position: 0,
          isActive: true,
        });
      }
      setEditorModalOpen(true);
    }, [blocks]);

    const handleSharedBlockSaved = useCallback(async () => {
      // Reload blocks to get updated content from source
      try {
        const freshBlocks = await getContentBlocks(lessonId);
        setBlocks(freshBlocks);
      } catch (error) {
        console.error('Failed to reload blocks:', error);
      }
    }, [lessonId]);

    const handleImportShared = useCallback((position: number) => {
      setPickerInsertPosition(position);
      setPickerOpen(true);
    }, []);

    const handlePickerSelect = useCallback((sharedBlock: SharedBlockInfo) => {
      setPickerOpen(false);
      createBlock(
        sharedBlock.type,
        pickerInsertPosition,
        { sourceId: sharedBlock.id, sourceName: sharedBlock.sharing.name },
        sharedBlock.content,
        sharedBlock.mediaUrl,
      );
    }, [createBlock, pickerInsertPosition]);

    // Block types organized by category
    const blockCategories = [
      {
        key: 'content',
        labelKey: 'blockCategories.content',
        blocks: [
          { type: 'text', icon: Type, label: t('textBlock') },
          { type: 'image', icon: Image, label: t('imageBlock') },
          { type: 'video', icon: Video, label: t('videoBlock') },
          { type: 'code', icon: Code, label: t('codeBlock') },
          { type: 'html', icon: CodeXml, label: t('htmlBlock') },
        ],
      },
      {
        key: 'assessment',
        labelKey: 'blockCategories.assessment',
        blocks: [
          { type: 'test', icon: CheckSquare, label: t('testBlock') },
          { type: 'task', icon: FileText, label: t('taskBlock') },
          { type: 'sql-task', icon: Database, label: t('sqlTaskBlock') },
        ],
      },
      {
        key: 'interactive',
        labelKey: 'blockCategories.interactive',
        blocks: [
          { type: 'button', icon: MousePointer, label: t('buttonBlock') },
          { type: 'modal', icon: Maximize2, label: t('modalBlock') },
        ],
      },
    ];

    // Filter block types based on feature flags
    const filteredCategories = blockCategories.map(category => ({
      ...category,
      blocks: category.blocks.filter(({ type }) => {
        // Base blocks are always available
        if (BASE_BLOCK_TYPES.includes(type)) return true;
        // Extended blocks require feature flag to be enabled
        const flagKey = BLOCK_TYPE_TO_FLAG[type];
        return flagKey && enabledFlags.has(flagKey);
      }),
    })).filter(category => category.blocks.length > 0);

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 p-6 shadow-lg backdrop-blur-xl">
          <h2 className="text-lg font-semibold text-white mb-4">
            {t('contentBlocks')}
          </h2>

          {blocks.length === 0 ? (
            <div className="py-6">
              {/* Centered header */}
              <div className="text-center mb-6">
                <p className="text-slate-300 font-medium">{t('noContentBlocks')}</p>
                <p className="text-sm text-slate-500">{t('selectFirstBlock')}</p>
              </div>

              {/* Import shared block button */}
              <div className="flex justify-center mb-4">
                <button
                  onClick={() => handleImportShared(0)}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-indigo-300 bg-indigo-500/5 hover:bg-indigo-500/10 border border-indigo-500/20 hover:border-indigo-500/30 rounded-lg transition-colors"
                >
                  <Link2 className="w-4 h-4" />
                  <span>{t('sharedBlocks.importShared')}</span>
                </button>
              </div>

              {/* Block selection - full width with centered content */}
              <div className="space-y-4">
                {filteredCategories.map((category) => (
                  <div key={category.key} className="text-center">
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-2">
                      {t(category.labelKey)}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {category.blocks.map(({ type, icon: Icon, label }) => (
                        <button
                          key={type}
                          onClick={() => createBlock(type)}
                          className="flex items-center gap-2 px-4 py-2 text-sm text-slate-300 bg-slate-800/50 hover:bg-slate-700 border border-slate-700 hover:border-slate-600 rounded-lg transition-colors"
                          data-testid={`add-${type}-block`}
                        >
                          <Icon className="w-4 h-4 text-slate-400" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={blocks.map((b) => b.id)}
                strategy={verticalListSortingStrategy}
              >
                <div>
                  {/* Insert button before first block */}
                  <InsertBlockButton
                    position={0}
                    categories={filteredCategories}
                    onInsert={createBlock}
                    onImportShared={handleImportShared}
                    t={t}
                  />

                  {blocks.map((block, index) => (
                    <React.Fragment key={block.id}>
                      <InlineBlock
                        block={block}
                        onUpdate={(data: Partial<ContentBlock>) => handleUpdateBlock(block.id, data)}
                        onDelete={() => handleDeleteBlock(block.id)}
                        onMakeShared={handleMakeShared}
                        onDetach={handleDetach}
                        onEditShared={handleEditShared}
                        onUnshare={handleUnshare}
                        professionId={professionId}
                      />
                      {/* Insert button after each block */}
                      <InsertBlockButton
                        position={index + 1}
                        categories={filteredCategories}
                        onInsert={createBlock}
                        onImportShared={handleImportShared}
                        t={t}
                      />
                    </React.Fragment>
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

        </div>

        {/* Shared block picker modal */}
        <SharedBlockPicker
          isOpen={pickerOpen}
          onClose={() => setPickerOpen(false)}
          onSelect={handlePickerSelect}
        />

        {/* Shared block editor modal */}
        <SharedBlockEditorModal
          isOpen={editorModalOpen}
          onClose={() => { setEditorModalOpen(false); setEditingSharedBlock(null); }}
          block={editingSharedBlock}
          onSaved={handleSharedBlockSaved}
        />
      </div>
    );
  }
);

ContentBlocksList.displayName = 'ContentBlocksList';

export default ContentBlocksList;
