// Test utilities for React component tests

import { render, RenderOptions, RenderResult } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactElement, ReactNode } from 'react'
import React, { createContext, useContext } from 'react'
import commonMessages from '../../../messages/en/common.json'
import authMessages from '../../../messages/en/auth.json'
import dashboardMessages from '../../../messages/en/dashboard.json'
import libraryMessages from '../../../messages/en/library.json'
import profileMessages from '../../../messages/en/profile.json'
import navigationMessages from '../../../messages/en/navigation.json'
import editorMessages from '../../../messages/en/editor.json'
import lessonMessages from '../../../messages/en/lesson.json'
import settingsMessages from '../../../messages/en/settings.json'
import assignmentsMessages from '../../../messages/en/assignments.json'
import projectsMessages from '../../../messages/en/projects.json'

// Initialize all mocks (must be called before tests run)
import { initializeMocks } from './mocks'
initializeMocks()

// Re-export mock components for use in tests
export * from './mocks'

const enMessages = {
  common: commonMessages,
  auth: authMessages,
  dashboard: dashboardMessages,
  library: libraryMessages,
  profile: profileMessages,
  navigation: navigationMessages,
  editor: editorMessages,
  lesson: lessonMessages,
  settings: settingsMessages,
  assignments: assignmentsMessages,
  projects: projectsMessages,
}

// Feature flags mock context
export const FEATURE_FLAG_KEYS = {
  HOMEWORK: 'homework',
} as const;

export type FeatureFlagKey = typeof FEATURE_FLAG_KEYS[keyof typeof FEATURE_FLAG_KEYS];

interface MockFeatureFlagsContextType {
  flags: Record<string, boolean>;
  isLoading: boolean;
  error: string | null;
  isEnabled: (key: FeatureFlagKey) => boolean;
  refresh: () => Promise<void>;
}

const MockFeatureFlagsContext = createContext<MockFeatureFlagsContextType | undefined>(undefined);

export const useFeatureFlags = () => {
  const context = useContext(MockFeatureFlagsContext);
  if (!context) {
    // Return default enabled state if no provider
    return {
      flags: {},
      isLoading: false,
      error: null,
      isEnabled: () => true,
      refresh: async () => {},
    };
  }
  return context;
};

interface MockFeatureFlagsProviderProps {
  children: ReactNode;
}

export const MockFeatureFlagsProvider = ({
  children,
}: MockFeatureFlagsProviderProps) => {
  const flags = {
    [FEATURE_FLAG_KEYS.HOMEWORK]: true,
  };

  const isEnabled = (key: FeatureFlagKey) => flags[key] ?? true;

  return (
    <MockFeatureFlagsContext.Provider
      value={{
        flags,
        isLoading: false,
        error: null,
        isEnabled,
        refresh: async () => {},
      }}
    >
      {children}
    </MockFeatureFlagsContext.Provider>
  );
};

/**
 * Default onChange handler for form inputs
 */
export const defaultOnChange = () => { }

/**
 * Default props for FormField component
 */
export const defaultFormFieldProps = {
  id: 'test-field',
  label: 'Test Label',
  value: '',
  onChange: defaultOnChange,
}

/**
 * Mock LanguageSwitcher component to avoid Next.js router dependencies
 */
const _MockLanguageSwitcher = () => {
  return (
    <button
      className="fixed top-4 right-4 z-50"
      aria-label="Switch language"
      data-testid="language-switcher"
    >
      EN
    </button>
  )
}

/**
 * Test wrapper with NextIntl provider
 */
const TestWrapper = ({ children }: { children: ReactNode }) => {
  return (
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <MockFeatureFlagsProvider>
        {children}
      </MockFeatureFlagsProvider>
    </NextIntlClientProvider>
  )
}

/**
 * Render component with NextIntl provider wrapper
 */
export const renderComponent = (
  component: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>
): RenderResult => {
  return render(component, {
    ...options,
    wrapper: TestWrapper,
  })
}
