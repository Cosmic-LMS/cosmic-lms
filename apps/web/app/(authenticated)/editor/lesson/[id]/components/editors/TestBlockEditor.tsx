'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Trash2, Plus } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { ContentBlock, FeatureFlag } from '@/app/types';
import { getFeatureFlags, FEATURE_FLAG_KEYS } from '@/app/api/settings';

// Map test types to feature flag keys
const TEST_TYPE_TO_FLAG: Record<string, string> = {
  'multiple-choice': FEATURE_FLAG_KEYS.TEST_TYPE_MULTIPLE_CHOICE,
  'ordering': FEATURE_FLAG_KEYS.TEST_TYPE_ORDERING,
  'matching': FEATURE_FLAG_KEYS.TEST_TYPE_MATCHING,
  'fill-in-blanks': FEATURE_FLAG_KEYS.TEST_TYPE_FILL_IN_BLANKS,
};

interface TestBlockEditorProps {
  block: ContentBlock;
  onUpdate: (data: Partial<ContentBlock>) => void;
}

export default function TestBlockEditor({ block, onUpdate }: TestBlockEditorProps) {
  const t = useTranslations('editor');
  const [enabledTestTypes, setEnabledTestTypes] = useState<Set<string>>(new Set(Object.keys(TEST_TYPE_TO_FLAG)));
  const [, setFlagsLoaded] = useState(false);

  // Load feature flags on mount
  useEffect(() => {
    const loadFlags = async () => {
      try {
        const flags = await getFeatureFlags();
        const enabledFlagKeys = new Set(
          flags
            .filter((f: FeatureFlag) => f.enabled)
            .map((f: FeatureFlag) => f.key)
        );

        // Filter test types based on enabled flags
        const enabled = new Set<string>();
        for (const [testType, flagKey] of Object.entries(TEST_TYPE_TO_FLAG)) {
          if (enabledFlagKeys.has(flagKey)) {
            enabled.add(testType);
          }
        }

        // Ensure at least multiple-choice is available (fallback)
        if (enabled.size === 0) {
          enabled.add('multiple-choice');
        }

        setEnabledTestTypes(enabled);
      } catch (error) {
        console.error('Failed to load feature flags:', error);
        // On error, enable all test types
        setEnabledTestTypes(new Set(Object.keys(TEST_TYPE_TO_FLAG)));
      } finally {
        setFlagsLoaded(true);
      }
    };
    loadFlags();
  }, []);

  const testType = block.content?.questionType || 'multiple-choice';

  const updateContent = (updates: Record<string, any>) => {
    onUpdate({
      content: { ...block.content, ...updates },
    });
  };

  // Multiple Choice handlers
  const options = block.content?.options || [];
  const addOption = () => {
    updateContent({ options: [...options, { id: String(Date.now()), text: '', isCorrect: false }] });
  };
  const updateOption = (index: number, updates: Record<string, any>) => {
    const newOptions = [...options];
    newOptions[index] = { ...newOptions[index], ...updates };
    updateContent({ options: newOptions });
  };
  const removeOption = (index: number) => {
    if (options.length <= 2) return;
    updateContent({ options: options.filter((_: any, i: number) => i !== index) });
  };
  const toggleCorrect = (index: number) => {
    const isMultiple = block.content?.multipleAnswers;
    const newOptions = options.map((opt: any, i: number) => {
      if (isMultiple) {
        return i === index ? { ...opt, isCorrect: !opt.isCorrect } : opt;
      }
      return { ...opt, isCorrect: i === index };
    });
    updateContent({ options: newOptions });
  };

  // Ordering handlers
  const orderingItems = block.content?.items || [];
  const addOrderingItem = () => {
    updateContent({ items: [...orderingItems, { id: String(Date.now()), text: '', correctPosition: orderingItems.length }] });
  };
  const updateOrderingItem = (index: number, text: string) => {
    const newItems = [...orderingItems];
    newItems[index] = { ...newItems[index], text };
    updateContent({ items: newItems });
  };
  const removeOrderingItem = (index: number) => {
    if (orderingItems.length <= 2) return;
    const newItems = orderingItems.filter((_: any, i: number) => i !== index).map((item: any, i: number) => ({ ...item, correctPosition: i }));
    updateContent({ items: newItems });
  };
  const moveOrderingItem = (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= orderingItems.length) return;
    const newItems = [...orderingItems];
    [newItems[index], newItems[newIndex]] = [newItems[newIndex], newItems[index]];
    updateContent({ items: newItems.map((item: any, i: number) => ({ ...item, correctPosition: i })) });
  };

  // Matching handlers
  const matchingItems = block.content?.matchingItems || [];
  const addMatchingItem = () => {
    const id = String(Date.now());
    updateContent({ matchingItems: [...matchingItems, { id, leftText: '', rightText: '', correctMatchId: id }] });
  };
  const updateMatchingItem = (index: number, updates: Record<string, any>) => {
    const newItems = [...matchingItems];
    newItems[index] = { ...newItems[index], ...updates };
    updateContent({ matchingItems: newItems });
  };
  const removeMatchingItem = (index: number) => {
    if (matchingItems.length <= 2) return;
    updateContent({ matchingItems: matchingItems.filter((_: any, i: number) => i !== index) });
  };

  // Fill in blanks handlers
  const blankItems = block.content?.blankItems || [];
  const blankInputRefs = React.useRef<Record<number, HTMLInputElement | null>>({});
  const addBlankItem = () => {
    updateContent({ blankItems: [...blankItems, { id: String(Date.now()), questionText: '', answerText: '' }] });
  };
  const updateBlankItem = (index: number, updates: Record<string, any>) => {
    const newItems = [...blankItems];
    newItems[index] = { ...newItems[index], ...updates };
    updateContent({ blankItems: newItems });
  };
  const removeBlankItem = (index: number) => {
    if (blankItems.length <= 1) return;
    updateContent({ blankItems: blankItems.filter((_: any, i: number) => i !== index) });
  };
  const insertAnswerPlaceholder = (index: number) => {
    const input = blankInputRefs.current[index];
    const currentText = blankItems[index]?.questionText || '';
    const start = input?.selectionStart ?? currentText.length;
    const end = input?.selectionEnd ?? currentText.length;
    const newText = currentText.slice(0, start) + '{answer}' + currentText.slice(end);
    updateBlankItem(index, { questionText: newText });
    requestAnimationFrame(() => {
      if (input) {
        const newPos = start + '{answer}'.length;
        input.setSelectionRange(newPos, newPos);
        input.focus();
      }
    });
  };

  return (
    <div className="space-y-4">
      {/* Test Type Selection - only show if more than one type is enabled */}
      {enabledTestTypes.size > 1 && (
        <div>
          <label className="block text-xs text-slate-400 mb-1">{t('testType')}</label>
          <select
            value={testType}
            onChange={(e) => updateContent({ questionType: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors text-sm"
          >
            {enabledTestTypes.has('multiple-choice') && (
              <option value="multiple-choice">{t('multipleChoiceTest')}</option>
            )}
            {enabledTestTypes.has('ordering') && (
              <option value="ordering">{t('orderingTest')}</option>
            )}
            {enabledTestTypes.has('matching') && (
              <option value="matching">{t('matchingTest')}</option>
            )}
            {enabledTestTypes.has('fill-in-blanks') && (
              <option value="fill-in-blanks">{t('fillInBlanksTest')}</option>
            )}
          </select>
        </div>
      )}

      {/* Question */}
      <div>
        <label className="block text-xs text-slate-400 mb-1">{t('question')}</label>
        <textarea
          value={block.content?.question || ''}
          onChange={(e) => updateContent({ question: e.target.value })}
          rows={2}
          className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-colors resize-y text-sm"
          placeholder={t('enterQuestion')}
        />
      </div>

      {/* Multiple Choice Editor */}
      {testType === 'multiple-choice' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={block.content?.multipleAnswers || false}
              onChange={(e) => updateContent({ multipleAnswers: e.target.checked })}
              className="w-4 h-4 rounded bg-slate-800 border-slate-600"
            />
            <label className="text-xs text-slate-400">{t('allowMultipleAnswers')}</label>
          </div>
          <div className="space-y-2">
            {options.map((option: any, index: number) => (
              <div key={option.id || index} className="flex items-center gap-2">
                <button type="button" onClick={() => toggleCorrect(index)}
                  className={`w-5 h-5 ${block.content?.multipleAnswers ? 'rounded' : 'rounded-full'} border-2 flex items-center justify-center flex-shrink-0 ${option.isCorrect ? 'border-green-500 bg-green-500/20' : 'border-slate-600'}`}>
                  {option.isCorrect && <div className={`w-2.5 h-2.5 ${block.content?.multipleAnswers ? 'rounded-sm' : 'rounded-full'} bg-green-500`} />}
                </button>
                <input type="text" value={option.text || ''} onChange={(e) => updateOption(index, { text: e.target.value })}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" placeholder={`${t('option')} ${index + 1}`} />
                <button type="button" onClick={() => removeOption(index)} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-red-400">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={addOption} className="flex items-center gap-1 text-xs">
            <Plus className="w-3 h-3" />{t('addOption')}
          </Button>
        </div>
      )}

      {/* Ordering Editor */}
      {testType === 'ordering' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">{t('orderingHint')}</p>
          <div className="space-y-2">
            {orderingItems.map((item: any, index: number) => (
              <div key={item.id || index} className="flex items-center gap-2">
                <span className="w-6 h-6 rounded bg-slate-700 flex items-center justify-center text-xs text-slate-400">{index + 1}</span>
                <input type="text" value={item.text || ''} onChange={(e) => updateOrderingItem(index, e.target.value)}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" placeholder={`${t('item')} ${index + 1}`} />
                <button type="button" onClick={() => moveOrderingItem(index, 'up')} disabled={index === 0}
                  className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 disabled:opacity-30">↑</button>
                <button type="button" onClick={() => moveOrderingItem(index, 'down')} disabled={index === orderingItems.length - 1}
                  className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 disabled:opacity-30">↓</button>
                <button type="button" onClick={() => removeOrderingItem(index)} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-red-400">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={addOrderingItem} className="flex items-center gap-1 text-xs">
            <Plus className="w-3 h-3" />{t('addItem')}
          </Button>
        </div>
      )}

      {/* Matching Editor */}
      {testType === 'matching' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">{t('matchingHint')}</p>
          <div className="space-y-2">
            {matchingItems.map((item: any, index: number) => (
              <div key={item.id || index} className="flex items-center gap-2">
                <input type="text" value={item.leftText || ''} onChange={(e) => updateMatchingItem(index, { leftText: e.target.value })}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" placeholder={t('leftItem')} />
                <span className="text-slate-500">↔</span>
                <input type="text" value={item.rightText || ''} onChange={(e) => updateMatchingItem(index, { rightText: e.target.value })}
                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" placeholder={t('rightItem')} />
                <button type="button" onClick={() => removeMatchingItem(index)} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-red-400">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={addMatchingItem} className="flex items-center gap-1 text-xs">
            <Plus className="w-3 h-3" />{t('addPair')}
          </Button>
        </div>
      )}

      {/* Fill in Blanks Editor */}
      {testType === 'fill-in-blanks' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">{t('fillInBlanksHint')}</p>
          <div className="space-y-3">
            {blankItems.map((item: any, index: number) => (
              <div key={item.id || index} className="p-3 rounded-lg bg-slate-800/50 border border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">{t('blank')} {index + 1}</span>
                  <button type="button" onClick={() => removeBlankItem(index)} className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-red-400">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input type="text" ref={(el) => { blankInputRefs.current[index] = el; }} value={item.questionText || ''} onChange={(e) => updateBlankItem(index, { questionText: e.target.value })}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-white text-sm" placeholder={t('textWithBlank')} />
                  <button type="button" onClick={() => insertAnswerPlaceholder(index)}
                    className="px-2 py-1.5 rounded-lg bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 text-xs font-mono hover:bg-indigo-500/30 transition-colors whitespace-nowrap">
                    {'{answer}'}
                  </button>
                </div>
                <input type="text" value={item.answerText || ''} onChange={(e) => updateBlankItem(index, { answerText: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-white text-sm" placeholder={t('correctAnswer')} />
                <textarea
                  value={(item.alternativeAnswers || []).join('\n')}
                  onChange={(e) => {
                    const lines = e.target.value.split('\n');
                    const filtered = lines.length === 1 && lines[0] === '' ? [] : lines;
                    updateBlankItem(index, { alternativeAnswers: filtered });
                  }}
                  rows={2}
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--cosmic-bg-card)] border border-slate-700 text-white text-sm resize-y"
                  placeholder={t('alternativeAnswers')}
                />
                <label className="flex items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={item.isCaseSensitive || false}
                    onChange={(e) => updateBlankItem(index, { isCaseSensitive: e.target.checked })}
                    className="w-3.5 h-3.5 rounded bg-slate-800 border-slate-600"
                  />
                  {t('caseSensitive')}
                </label>
              </div>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={addBlankItem} className="flex items-center gap-1 text-xs">
            <Plus className="w-3 h-3" />{t('addBlank')}
          </Button>
        </div>
      )}

      {/* Explanations */}
      <div className="space-y-2 pt-2 border-t border-slate-700">
        <input type="text" value={block.content?.correctExplanation || ''} onChange={(e) => updateContent({ correctExplanation: e.target.value })}
          className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" placeholder={t('correctExplanation')} />
        <input type="text" value={block.content?.incorrectExplanation || ''} onChange={(e) => updateContent({ incorrectExplanation: e.target.value })}
          className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white text-sm" placeholder={t('incorrectExplanation')} />
      </div>
    </div>
  );
}
