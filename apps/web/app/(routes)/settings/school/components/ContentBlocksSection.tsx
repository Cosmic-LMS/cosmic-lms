'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import {
  Blocks,
  Code,
  CheckSquare,
  FileText,
  Maximize2,
  Database,
  ListChecks,
  ArrowUpDown,
  Link2,
  TextCursorInput,
  AlertTriangle
} from 'lucide-react';
import { FeatureFlag } from '@/app/types';
import {
  FEATURE_FLAG_KEYS,
  getContentBlocksUsage,
  ContentBlocksUsage
} from '@/app/api/settings';
import { FeatureFlagToggle } from './FeatureFlagToggle';

interface ContentBlocksSectionProps {
  flags: FeatureFlag[];
  onToggle: (key: string, enabled: boolean) => Promise<void>;
  isSaving: boolean;
}

// Map block types to their usage keys
const BLOCK_TYPE_USAGE_KEYS: Record<string, string> = {
  [FEATURE_FLAG_KEYS.CONTENT_BLOCK_CODE]: 'code',
  [FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST]: 'test',
  [FEATURE_FLAG_KEYS.CONTENT_BLOCK_TASK]: 'task',
  [FEATURE_FLAG_KEYS.CONTENT_BLOCK_MODAL]: 'modal',
  [FEATURE_FLAG_KEYS.CONTENT_BLOCK_SQL_TASK]: 'sql-task',
};

// Map test types to their usage keys
const TEST_TYPE_USAGE_KEYS: Record<string, string> = {
  [FEATURE_FLAG_KEYS.TEST_TYPE_MULTIPLE_CHOICE]: 'multiple-choice',
  [FEATURE_FLAG_KEYS.TEST_TYPE_ORDERING]: 'ordering',
  [FEATURE_FLAG_KEYS.TEST_TYPE_MATCHING]: 'matching',
  [FEATURE_FLAG_KEYS.TEST_TYPE_FILL_IN_BLANKS]: 'fill-in-blanks',
};

export function ContentBlocksSection({
  flags,
  onToggle,
  isSaving
}: ContentBlocksSectionProps) {
  const tSettings = useTranslations('settings');
  const [usage, setUsage] = useState<ContentBlocksUsage | null>(null);
  const [usageLoading, setUsageLoading] = useState(true);

  // Load usage statistics
  useEffect(() => {
    const loadUsage = async () => {
      try {
        const data = await getContentBlocksUsage();
        setUsage(data);
      } catch (error) {
        console.error('Failed to load content blocks usage:', error);
      } finally {
        setUsageLoading(false);
      }
    };
    loadUsage();
  }, []);

  const getFlag = useCallback((key: string) => flags.find((f) => f.key === key), [flags]);

  // Get usage count for a flag key
  const getUsageCount = useCallback((flagKey: string): number => {
    if (!usage) return 0;

    // Check if it's a block type
    const blockUsageKey = BLOCK_TYPE_USAGE_KEYS[flagKey];
    if (blockUsageKey) {
      return usage.blocks[blockUsageKey] || 0;
    }

    // Check if it's a test type
    const testUsageKey = TEST_TYPE_USAGE_KEYS[flagKey];
    if (testUsageKey) {
      return usage.testTypes[testUsageKey] || 0;
    }

    return 0;
  }, [usage]);

  // Handle toggle with cascade logic for test block/types
  const handleToggle = async (key: string, enabled: boolean) => {
    // If disabling test block, also disable all test types
    if (key === FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST && !enabled) {
      const testTypeKeys = Object.keys(TEST_TYPE_USAGE_KEYS);
      for (const testTypeKey of testTypeKeys) {
        const testFlag = getFlag(testTypeKey);
        if (testFlag?.enabled) {
          await onToggle(testTypeKey, false);
        }
      }
    }

    // If enabling a test type, also enable test block
    if (Object.keys(TEST_TYPE_USAGE_KEYS).includes(key) && enabled) {
      const testBlockFlag = getFlag(FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST);
      if (testBlockFlag && !testBlockFlag.enabled) {
        await onToggle(FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST, true);
      }
    }

    await onToggle(key, enabled);
  };

  // Check if test block is enabled
  const isTestBlockEnabled = getFlag(FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST)?.enabled ?? true;

  // Block type configurations
  const blockTypes = [
    {
      key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_CODE,
      icon: <Code className="w-5 h-5" />,
      titleKey: 'school.contentBlocks.code',
      descriptionKey: 'school.contentBlocks.codeDescription'
    },
    {
      key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST,
      icon: <CheckSquare className="w-5 h-5" />,
      titleKey: 'school.contentBlocks.test',
      descriptionKey: 'school.contentBlocks.testDescription'
    },
    {
      key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_TASK,
      icon: <FileText className="w-5 h-5" />,
      titleKey: 'school.contentBlocks.task',
      descriptionKey: 'school.contentBlocks.taskDescription'
    },
    {
      key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_MODAL,
      icon: <Maximize2 className="w-5 h-5" />,
      titleKey: 'school.contentBlocks.modal',
      descriptionKey: 'school.contentBlocks.modalDescription'
    },
    {
      key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_SQL_TASK,
      icon: <Database className="w-5 h-5" />,
      titleKey: 'school.contentBlocks.sqlTask',
      descriptionKey: 'school.contentBlocks.sqlTaskDescription'
    },
  ];

  // Test type configurations
  const testTypes = [
    {
      key: FEATURE_FLAG_KEYS.TEST_TYPE_MULTIPLE_CHOICE,
      icon: <ListChecks className="w-5 h-5" />,
      titleKey: 'school.contentBlocks.testTypes.multipleChoice',
      descriptionKey: 'school.contentBlocks.testTypes.multipleChoiceDescription'
    },
    {
      key: FEATURE_FLAG_KEYS.TEST_TYPE_ORDERING,
      icon: <ArrowUpDown className="w-5 h-5" />,
      titleKey: 'school.contentBlocks.testTypes.ordering',
      descriptionKey: 'school.contentBlocks.testTypes.orderingDescription'
    },
    {
      key: FEATURE_FLAG_KEYS.TEST_TYPE_MATCHING,
      icon: <Link2 className="w-5 h-5" />,
      titleKey: 'school.contentBlocks.testTypes.matching',
      descriptionKey: 'school.contentBlocks.testTypes.matchingDescription'
    },
    {
      key: FEATURE_FLAG_KEYS.TEST_TYPE_FILL_IN_BLANKS,
      icon: <TextCursorInput className="w-5 h-5" />,
      titleKey: 'school.contentBlocks.testTypes.fillInBlanks',
      descriptionKey: 'school.contentBlocks.testTypes.fillInBlanksDescription'
    },
  ];

  // Render usage warning
  const renderUsageWarning = (flagKey: string, enabled: boolean) => {
    if (enabled || usageLoading) return null;
    const count = getUsageCount(flagKey);
    if (count === 0) return null;

    return (
      <div className="mt-2 px-3 py-2 bg-amber-950/30 border border-amber-500/20 rounded-lg flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
        <p className="text-sm text-amber-300">
          {tSettings('school.contentBlocks.usageWarning', { count })}
        </p>
      </div>
    );
  };

  return (
    <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-6">
      <div className="mb-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <span className="text-purple-400"><Blocks className="w-5 h-5" /></span>
          {tSettings('school.contentBlocks.title')}
        </h2>
        <p className="text-slate-400 text-sm mt-1">
          {tSettings('school.contentBlocks.description')}
        </p>
      </div>

      <div className="space-y-3">
        {blockTypes.map((config) => {
          const flag = getFlag(config.key);
          if (!flag) return null;

          const isTestBlock = config.key === FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST;

          return (
            <div key={config.key}>
              <FeatureFlagToggle
                flag={flag}
                icon={config.icon}
                title={tSettings(config.titleKey)}
                description={tSettings(config.descriptionKey)}
                onToggle={handleToggle}
                isSaving={isSaving}
              />
              {renderUsageWarning(config.key, flag.enabled)}

              {/* Nested test types under Test block */}
              {isTestBlock && (
                <div className={`mt-3 ml-4 pl-4 border-l-2 ${isTestBlockEnabled ? 'border-slate-700' : 'border-slate-800'} space-y-2`}>
                  {!isTestBlockEnabled && (
                    <div className="px-4 py-2 bg-amber-950/30 border border-amber-500/20 rounded-lg">
                      <p className="text-sm text-amber-300">
                        {tSettings('school.contentBlocks.testTypesDisabledHint')}
                      </p>
                    </div>
                  )}
                  {testTypes.map((testConfig) => {
                    const testFlag = getFlag(testConfig.key);
                    if (!testFlag) return null;

                    return (
                      <div key={testConfig.key}>
                        <FeatureFlagToggle
                          flag={testFlag}
                          icon={testConfig.icon}
                          title={tSettings(testConfig.titleKey)}
                          description={tSettings(testConfig.descriptionKey)}
                          onToggle={handleToggle}
                          isSaving={isSaving}
                          disabled={!isTestBlockEnabled}
                        />
                        {isTestBlockEnabled && renderUsageWarning(testConfig.key, testFlag.enabled)}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
