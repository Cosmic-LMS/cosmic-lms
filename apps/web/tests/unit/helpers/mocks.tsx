/**
 * Mock components and modules for unit tests
 *
 * This file contains all mock implementations for external dependencies
 * used in unit tests. Centralizing mocks here keeps test-utils.tsx clean
 * and makes it easier to maintain mock implementations.
 */

import { mock } from 'bun:test'
import * as realSettingsApi from '@/app/api/settings'

// Snapshot of the real module taken before any mock.module() call. Bun's
// mock.module() is process-wide and never restored, so mocks must keep the real
// exports they do not override or they break unrelated test files.
const actualSettingsApi = { ...realSettingsApi }

// ============================================
// FEATURE FLAGS MOCK
// ============================================

export const mockFeatureFlagsModule = () => {
  mock.module('@/app/contexts/FeatureFlagsContext', () => ({
    useFeatureFlags: () => ({
      flags: {
        homework: true,
      },
      isLoading: false,
      error: null,
      isEnabled: () => true,
      refresh: async () => {},
    }),
    useFeatureFlag: () => true,
    FEATURE_FLAG_KEYS: {
      HOMEWORK: 'homework',
      CONTENT_BLOCK_CODE: 'content_block_code',
      CONTENT_BLOCK_TEST: 'content_block_test',
      CONTENT_BLOCK_TASK: 'content_block_task',
      CONTENT_BLOCK_MODAL: 'content_block_modal',
      CONTENT_BLOCK_SQL_TASK: 'content_block_sql_task',
      TEST_TYPE_MULTIPLE_CHOICE: 'test_type_multiple_choice',
      TEST_TYPE_ORDERING: 'test_type_ordering',
      TEST_TYPE_MATCHING: 'test_type_matching',
      TEST_TYPE_FILL_IN_BLANKS: 'test_type_fill_in_blanks',
    },
  }))
}

// ============================================
// SCHOOL SETTINGS MOCK
// ============================================

export const mockSchoolSettingsModule = () => {
  mock.module('@/app/contexts/SchoolSettingsContext', () => ({
    useSchoolSettings: () => ({
      branding: {
        schoolName: 'Test School',
        schoolTagline: 'Test Tagline',
      },
      isLoading: false,
      error: null,
      refresh: async () => {},
    }),
    DEFAULT_BRANDING: {
      slug: 'default',
      schoolName: 'CosmicLMS',
      schoolTagline: 'Education OS',
      schoolIcon: null,
      schoolLogo: null,
      publicRegistrationEnabled: true,
    },
  }))
}

// ============================================
// SETTINGS API MOCK
// ============================================

export const mockSettingsApiModule = () => {
  mock.module('@/app/api/settings', () => ({
    ...actualSettingsApi,
    getFeatureFlags: async () => [
      { key: 'content_block_code', enabled: true },
      { key: 'content_block_test', enabled: true },
      { key: 'content_block_task', enabled: true },
      { key: 'content_block_modal', enabled: true },
      { key: 'content_block_sql_task', enabled: true },
      { key: 'homework', enabled: true },
    ],
    getFeatureFlag: async () => ({ key: 'test', enabled: true }),
    updateFeatureFlag: async () => ({ key: 'test', enabled: true }),
    updateFeatureFlags: async () => [],
    FEATURE_FLAG_KEYS: {
      HOMEWORK: 'homework',
      CONTENT_BLOCK_CODE: 'content_block_code',
      CONTENT_BLOCK_TEST: 'content_block_test',
      CONTENT_BLOCK_TASK: 'content_block_task',
      CONTENT_BLOCK_MODAL: 'content_block_modal',
      CONTENT_BLOCK_SQL_TASK: 'content_block_sql_task',
      TEST_TYPE_MULTIPLE_CHOICE: 'test_type_multiple_choice',
      TEST_TYPE_ORDERING: 'test_type_ordering',
      TEST_TYPE_MATCHING: 'test_type_matching',
      TEST_TYPE_FILL_IN_BLANKS: 'test_type_fill_in_blanks',
    },
    getBrandingSettings: async () => ({
      slug: 'default',
      schoolName: 'Test School',
      schoolTagline: 'Test Tagline',
      schoolIcon: null,
      schoolLogo: null,
      publicRegistrationEnabled: true,
    }),
    getMyBrandingSettings: async () => ({
      slug: 'default',
      schoolName: 'Test School',
      schoolTagline: 'Test Tagline',
      schoolIcon: null,
      schoolLogo: null,
      publicRegistrationEnabled: true,
    }),
    getOnboardingProgress: async () => null,
    dismissOnboarding: async () => {},
    getContentBlocksUsage: async () => ({ totalBlocks: 0, blocksByType: {} }),
    mergeWithDefaultFlags: (flags: any[]) => flags,
    DEFAULT_FEATURE_FLAGS: [],
    MODULE_CATEGORIES: {},
    getProfileSettings: async () => ({ firstName: '', lastName: '', email: '' }),
    getAnalyticsSettings: async () => ({ googleAnalyticsId: null, yandexMetrikaId: null }),
    getChatWidgetSettings: async () => ({ code: null }),
    updateRegistrationSettings: async () => ({}),
  }))
}

// ============================================
// INITIALIZE ALL MOCKS
// ============================================

export const initializeMocks = () => {
  mockFeatureFlagsModule()
  mockSchoolSettingsModule()
  mockSettingsApiModule()
}
