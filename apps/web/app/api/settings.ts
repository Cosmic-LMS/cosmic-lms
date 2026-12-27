import { FeatureFlag } from '@/app/types';
import { authFetch } from '@/lib/auth-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

// ============ BRANDING SETTINGS ============

export interface BrandingSettings {
  slug: string;
  schoolName: string;
  schoolTagline: string;
  schoolIcon: string | null;
  schoolLogo: string | null;
  schoolLogoLight?: string | null; // optional light-theme variant of schoolLogo
  publicRegistrationEnabled?: boolean; // default true
  googleOauthEnabled?: boolean; // default false
  timezone?: string | null; // school default IANA timezone for notifications
  announcement?: SchoolAnnouncement | null; // time-boxed dashboard banner
}

export interface SchoolAnnouncement {
  id: string;
  title: string;
  text?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  startsAt: string;
  endsAt: string;
}

export async function getFeatureFlags(): Promise<FeatureFlag[]> {
  const response = await authFetch(`${API_URL}/settings/feature-flags`, {
      });

  if (!response.ok) {
    if (response.status === 401) {
      // Not authenticated - return empty array for default behavior
      return [];
    }
    throw new Error('Failed to fetch feature flags');
  }

  const data = await response.json();
  return data.flags;
}

export async function getFeatureFlag(key: string): Promise<FeatureFlag | null> {
  const response = await authFetch(`${API_URL}/settings/feature-flags/${key}`, {
      });

  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    throw new Error('Failed to fetch feature flag');
  }

  const data = await response.json();
  return data.flag;
}

export async function updateFeatureFlag(
  key: string,
  updates: { enabled?: boolean; description?: string }
): Promise<FeatureFlag> {
  const response = await authFetch(`${API_URL}/settings/feature-flags/${key}`, {
    method: 'PATCH',
        body: JSON.stringify(updates),
  });

  if (!response.ok) {
    throw new Error('Failed to update feature flag');
  }

  const data = await response.json();
  return data.flag;
}

export async function updateFeatureFlags(
  flags: Array<{ key: string; enabled?: boolean; description?: string }>
): Promise<FeatureFlag[]> {
  const response = await authFetch(`${API_URL}/settings/feature-flags`, {
    method: 'PATCH',
        body: JSON.stringify({ flags }),
  });

  if (!response.ok) {
    throw new Error('Failed to update feature flags');
  }

  const data = await response.json();
  return data.flags;
}

// ============ CONTENT BLOCKS USAGE ============

export interface ContentBlocksUsage {
  blocks: Record<string, number>;
  testTypes: Record<string, number>;
}

export async function getContentBlocksUsage(): Promise<ContentBlocksUsage> {
  const response = await authFetch(`${API_URL}/settings/content-blocks/usage`, {
      });

  if (!response.ok) {
    throw new Error('Failed to fetch content blocks usage');
  }

  const data = await response.json();
  return data;
}

/**
 * Feature Flag Keys organized by module
 *
 * CORE modules are always enabled and don't need flags
 * MODULE flags control optional features
 */
export const FEATURE_FLAG_KEYS = {
  // Homework module
  HOMEWORK: 'homework',

  // Content Blocks (extended - can be disabled)
  CONTENT_BLOCK_CODE: 'content_block_code',
  CONTENT_BLOCK_TEST: 'content_block_test',
  CONTENT_BLOCK_TASK: 'content_block_task',
  CONTENT_BLOCK_MODAL: 'content_block_modal',
  CONTENT_BLOCK_SQL_TASK: 'content_block_sql_task',
  CONTENT_BLOCK_HTML: 'content_block_html',

  // Test Types (sub-options of test block)
  TEST_TYPE_MULTIPLE_CHOICE: 'test_type_multiple_choice',
  TEST_TYPE_ORDERING: 'test_type_ordering',
  TEST_TYPE_MATCHING: 'test_type_matching',
  TEST_TYPE_FILL_IN_BLANKS: 'test_type_fill_in_blanks',

  // Certificates module
  CERTIFICATES: 'certificates',

  // Gamification
  GAMIFICATION_DRIVE: 'gamification_drive',
} as const;

export type FeatureFlagKey = typeof FEATURE_FLAG_KEYS[keyof typeof FEATURE_FLAG_KEYS];

/**
 * Default feature flags used when API doesn't return them
 * These match the backend DEFAULT_FEATURE_FLAGS
 */
export const DEFAULT_FEATURE_FLAGS: Array<{ key: string; enabled: boolean; description: string }> = [
  { key: FEATURE_FLAG_KEYS.HOMEWORK, enabled: true, description: 'Homework module' },
  { key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_CODE, enabled: true, description: 'Code blocks' },
  { key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST, enabled: true, description: 'Test blocks' },
  { key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_TASK, enabled: true, description: 'Task blocks' },
  { key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_MODAL, enabled: true, description: 'Modal blocks' },
  { key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_SQL_TASK, enabled: true, description: 'SQL task blocks' },
  { key: FEATURE_FLAG_KEYS.CONTENT_BLOCK_HTML, enabled: true, description: 'Custom HTML blocks' },
  { key: FEATURE_FLAG_KEYS.TEST_TYPE_MULTIPLE_CHOICE, enabled: true, description: 'Multiple choice tests' },
  { key: FEATURE_FLAG_KEYS.TEST_TYPE_ORDERING, enabled: true, description: 'Ordering tests' },
  { key: FEATURE_FLAG_KEYS.TEST_TYPE_MATCHING, enabled: true, description: 'Matching tests' },
  { key: FEATURE_FLAG_KEYS.TEST_TYPE_FILL_IN_BLANKS, enabled: true, description: 'Fill in blanks tests' },
  { key: FEATURE_FLAG_KEYS.CERTIFICATES, enabled: true, description: 'Certificate generation' },
  { key: FEATURE_FLAG_KEYS.GAMIFICATION_DRIVE, enabled: true, description: 'Drive momentum system' },
];

/**
 * Merge fetched flags with defaults to ensure all flags are present
 */
export function mergeWithDefaultFlags(fetchedFlags: FeatureFlag[]): FeatureFlag[] {
  const flagMap = new Map(fetchedFlags.map(f => [f.key, f]));

  return DEFAULT_FEATURE_FLAGS.map(defaultFlag => {
    const fetched = flagMap.get(defaultFlag.key);
    if (fetched) {
      return fetched;
    }
    // Return default with a generated id
    return {
      id: `default-${defaultFlag.key}`,
      key: defaultFlag.key,
      enabled: defaultFlag.enabled,
      description: defaultFlag.description,
      tenantId: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as FeatureFlag;
  });
}

// Module categories for UI grouping
export const MODULE_CATEGORIES = {
  CONTENT_BLOCKS: {
    name: 'Content Blocks',
    description: 'Extended content blocks for course editor',
    masterFlag: null, // No master flag - each block is independent
    requiresCloudEdition: false,
    subFlags: [
      FEATURE_FLAG_KEYS.CONTENT_BLOCK_CODE,
      FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST,
      FEATURE_FLAG_KEYS.CONTENT_BLOCK_TASK,
      FEATURE_FLAG_KEYS.CONTENT_BLOCK_MODAL,
      FEATURE_FLAG_KEYS.CONTENT_BLOCK_SQL_TASK,
      FEATURE_FLAG_KEYS.CONTENT_BLOCK_HTML,
    ],
  },
  TEST_TYPES: {
    name: 'Test Types',
    description: 'Available test question types',
    masterFlag: FEATURE_FLAG_KEYS.CONTENT_BLOCK_TEST,
    requiresCloudEdition: false,
    subFlags: [
      FEATURE_FLAG_KEYS.TEST_TYPE_MULTIPLE_CHOICE,
      FEATURE_FLAG_KEYS.TEST_TYPE_ORDERING,
      FEATURE_FLAG_KEYS.TEST_TYPE_MATCHING,
      FEATURE_FLAG_KEYS.TEST_TYPE_FILL_IN_BLANKS,
    ],
  },
} as const;

// ============ USER PROFILE SETTINGS ============

export interface ProfileSettings {
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  timezone?: string | null; // IANA timezone for notification dates
  hasPassword?: boolean; // false for OAuth-only accounts → UI offers "set password"
}

export async function getProfileSettings(): Promise<ProfileSettings> {
  const response = await authFetch(`${API_URL}/settings/profile`, {
      });

  if (!response.ok) {
    throw new Error('Failed to fetch profile settings');
  }

  const data = await response.json();
  return data.profile;
}

export interface FieldValidationError {
  /** zod issue code from the API, e.g. too_big or custom */
  code?: string;
  /** Length limit when code is too_big */
  max?: number;
}

/**
 * A rejected profile save. Carries per-field validation errors so the form can
 * say what is wrong where, instead of a single generic failure.
 */
export class ProfileSaveError extends Error {
  constructor(
    readonly status: number,
    readonly fields: Record<string, FieldValidationError>
  ) {
    super(`Profile save failed with ${status}`);
    this.name = 'ProfileSaveError';
  }
}

export async function updateProfileSettings(
  updates: Partial<ProfileSettings>
): Promise<ProfileSettings> {
  const response = await authFetch(`${API_URL}/settings/profile`, {
    method: 'PATCH',
        body: JSON.stringify(updates),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    const fields: Record<string, FieldValidationError> = {};
    for (const detail of Array.isArray(data.details) ? data.details : []) {
      if (detail?.field && !fields[detail.field]) {
        fields[detail.field] = { code: detail.code, max: detail.max };
      }
    }
    throw new ProfileSaveError(response.status, fields);
  }

  const data = await response.json();
  return data.profile;
}

export interface ChangePasswordResult {
  ok: boolean;
  /** Backend error code, e.g. CURRENT_PASSWORD_INVALID, for localized messages */
  code?: string;
  error?: string;
}

/**
 * Change or set the current user's password.
 * Omit currentPassword when the account has no password yet (OAuth signup).
 */
export async function changePassword(
  newPassword: string,
  currentPassword?: string
): Promise<ChangePasswordResult> {
  // Same-origin route: it stores the fresh token the API issues, since the
  // change revokes every token issued before it (including the current one).
  const response = await authFetch('/api/auth/password/change', {
    method: 'POST',
    body: JSON.stringify({
      newPassword,
      ...(currentPassword ? { currentPassword } : {}),
    }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    return { ok: false, code: data.code, error: data.error || 'Failed to change password' };
  }

  return { ok: true };
}

// ============ BRANDING API FUNCTIONS ============

/**
 * Get branding settings (public endpoint for login pages)
 */
export async function getBrandingSettings(): Promise<BrandingSettings> {
  const response = await authFetch(`${API_URL}/public/branding`, {
      });

  if (!response.ok) {
    throw new Error('Failed to fetch branding settings');
  }

  const data = await response.json();
  return data.branding;
}

/**
 * Get branding settings for current tenant (authenticated, for settings page)
 * Uses Next.js API route proxy to properly forward auth cookie
 */
export async function getMyBrandingSettings(): Promise<BrandingSettings> {
  const response = await fetch('/api/settings/branding', {
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error('Failed to fetch branding settings');
  }

  const data = await response.json();
  return data.branding;
}

export async function updateBrandingSettings(
  updates: Partial<BrandingSettings>
): Promise<BrandingSettings> {
  const response = await fetch('/api/settings/branding', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(updates),
  });

  if (!response.ok) {
    throw new Error('Failed to update branding settings');
  }

  const data = await response.json();
  return data.branding;
}

// ============ EMAIL SETTINGS ============

export interface SmtpSettings {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  from: string;
  password?: string; // Only for updates
}

export interface SmtpConfigResponse {
  configured: boolean;
  smtp?: Omit<SmtpSettings, 'password'>;
}

export async function getSmtpSettings(): Promise<SmtpConfigResponse> {
  const response = await authFetch(`${API_URL}/settings/smtp`, {
      });

  if (!response.ok) {
    throw new Error('Failed to fetch SMTP settings');
  }

  return await response.json();
}

export async function updateSmtpSettings(
  settings: SmtpSettings
): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/smtp`, {
    method: 'POST',
        body: JSON.stringify(settings),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to update SMTP settings';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

export async function deleteSmtpSettings(): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/smtp`, {
    method: 'DELETE',
      });

  if (!response.ok) {
    throw new Error('Failed to delete SMTP settings');
  }

  return await response.json();
}

export async function sendTestEmail(
  testEmail: string
): Promise<{ message: string; sentTo: string }> {
  const response = await authFetch(`${API_URL}/settings/email/test`, {
    method: 'POST',
        body: JSON.stringify({ testEmail }),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to send test email';
    try {
      const error = await response.json();
      // Include details if available for better error messages
      if (error.details) {
        errorMessage = `${error.error || errorMessage}\n${error.details}`;
      } else {
        errorMessage = error.error || error.message || errorMessage;
      }
    } catch {
      // If response is not JSON, use status text
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  try {
    return await response.json();
  } catch {
    throw new Error('Invalid response from server');
  }
}

// ============ BUNNY STREAM SETTINGS ============

export interface BunnySettings {
  libraryId: string;
  apiKey?: string; // Only for updates
  pullZone: string;
  /** Bunny signs encoding webhooks with this key; without it they are rejected. */
  readOnlyApiKey?: string;
}

export interface BunnyConfigResponse {
  configured: boolean;
  bunny?: Omit<BunnySettings, 'apiKey' | 'readOnlyApiKey'> & {
    /** True once a read-only key is stored, i.e. webhooks can be verified. */
    webhookReady?: boolean;
  };
}

export async function getBunnySettings(): Promise<BunnyConfigResponse> {
  const response = await authFetch(`${API_URL}/settings/bunny`, {
      });

  if (!response.ok) {
    throw new Error('Failed to fetch Bunny settings');
  }

  return await response.json();
}

export async function updateBunnySettings(
  settings: BunnySettings
): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/bunny`, {
    method: 'POST',
        body: JSON.stringify(settings),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to update Bunny settings';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

export async function deleteBunnySettings(): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/bunny`, {
    method: 'DELETE',
      });

  if (!response.ok) {
    throw new Error('Failed to delete Bunny settings');
  }

  return await response.json();
}

export async function testBunnyConnection(): Promise<{ success: boolean; message: string }> {
  const response = await authFetch(`${API_URL}/settings/bunny/test`, {
    method: 'POST',
      });

  if (!response.ok) {
    let errorMessage = 'Failed to test Bunny connection';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

// ============ CLOUD VIDEO CONFIG (Library-per-tenant) ============

export interface CloudVideoConfig {
  configured: boolean;
  canProvision?: boolean;
  libraryId?: string;
  pullZone?: string;
}

export interface CloudVideoProvisionResult {
  success: boolean;
  libraryId?: string;
  pullZone?: string;
  error?: string;
}

export async function getCloudVideoConfig(): Promise<CloudVideoConfig> {
  let response: Response;
  try {
    response = await authFetch(`${API_URL}/cloud/video/config`);
  } catch (error) {
    const message = `Network error fetching video config: ${error instanceof Error ? error.message : 'Unknown error'}`;
    console.error('[getCloudVideoConfig]', message);
    throw new Error(message);
  }

  if (!response.ok) {
    let errorDetail = '';
    try {
      const errorBody = await response.json();
      errorDetail = errorBody.error || errorBody.message || JSON.stringify(errorBody);
    } catch {
      errorDetail = response.statusText || 'No details';
    }
    const message = `Failed to fetch video config: ${response.status} ${errorDetail}`;
    console.error('[getCloudVideoConfig]', message);
    throw new Error(message);
  }

  return await response.json();
}

export async function provisionCloudVideoLibrary(): Promise<CloudVideoProvisionResult> {
  const response = await authFetch(`${API_URL}/cloud/video/provision`, {
    method: 'POST',
      });

  if (!response.ok) {
    let errorMessage = 'Failed to provision video library';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

// ============ TEAM / STAFF MANAGEMENT ============

export type UserRole = 'student' | 'teacher' | 'admin';

export interface StaffMember {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  roles: UserRole[];
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  avatarUrl: string | null;
  reviewCourseIds?: number[];
}

export async function getTeamMembers(): Promise<StaffMember[]> {
  const response = await authFetch(`${API_URL}/settings/team`, {
      });

  if (!response.ok) {
    throw new Error('Failed to fetch team members');
  }

  const data = await response.json();
  return data.staff;
}

export async function updateStaffRoles(
  staffId: string,
  roles: UserRole[]
): Promise<StaffMember> {
  const response = await authFetch(`${API_URL}/settings/team/${staffId}/roles`, {
    method: 'PATCH',
        body: JSON.stringify({ roles }),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to update roles';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data = await response.json();
  return data.staff;
}

export async function updateStaffStatus(
  staffId: string,
  isActive: boolean
): Promise<StaffMember> {
  const response = await authFetch(`${API_URL}/settings/team/${staffId}/status`, {
    method: 'PATCH',
        body: JSON.stringify({ isActive }),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to update status';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data = await response.json();
  return data.staff;
}

export async function deleteStaffMember(staffId: string): Promise<void> {
  const response = await authFetch(`${API_URL}/settings/team/${staffId}`, {
    method: 'DELETE',
      });

  if (!response.ok) {
    let errorMessage = 'Failed to delete staff member';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }
}

export interface StudentSearchResult {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
}

export async function searchStudentsForStaff(query: string): Promise<StudentSearchResult[]> {
  const response = await authFetch(`${API_URL}/settings/team/search-students?q=${encodeURIComponent(query)}`, {
      });

  if (!response.ok) {
    throw new Error('Failed to search students');
  }

  const data = await response.json();
  return data.students;
}

export async function createStaffFromStudent(
  studentId: string,
  roles: UserRole[]
): Promise<StaffMember> {
  const response = await authFetch(`${API_URL}/settings/team`, {
    method: 'POST',
        body: JSON.stringify({ studentId, roles }),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to add staff member';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  const data = await response.json();
  return data.staff;
}

export async function updateStaffReviewCourses(
  staffId: string,
  courseIds: number[]
): Promise<{ reviewCourseIds: number[] }> {
  const response = await authFetch(`${API_URL}/settings/team/${staffId}/review-courses`, {
    method: 'PUT',
    body: JSON.stringify({ courseIds }),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to update review courses';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

// ============ S3 STORAGE SETTINGS (Community Edition) ============

export interface StorageSettings {
  provider: string;
  endpoint: string;
  region?: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey?: string; // Only for updates
  publicUrl?: string;
  imageProcessing?: {
    maxWidth?: number;
    maxHeight?: number;
    quality?: number;
  };
}

export interface StorageConfigResponse {
  configured: boolean;
  storage?: Omit<StorageSettings, 'secretAccessKey'>;
}

export async function getStorageSettings(): Promise<StorageConfigResponse> {
  const response = await authFetch(`${API_URL}/settings/storage`, {
  });

  if (!response.ok) {
    throw new Error('Failed to fetch storage settings');
  }

  return await response.json();
}

export async function updateStorageSettings(
  settings: StorageSettings
): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/storage`, {
    method: 'POST',
    body: JSON.stringify(settings),
  });

  if (!response.ok) {
    let errorCode = 'Failed to update storage settings';
    let details = '';
    try {
      const error = await response.json();
      errorCode = error.error || errorCode;
      details = error.details || '';
    } catch {
      // ignore
    }
    const err = new Error(errorCode);
    (err as any).details = details;
    throw err;
  }

  return await response.json();
}

export async function deleteStorageSettings(): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/storage`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error('Failed to delete storage settings');
  }

  return await response.json();
}

export async function testStorageConnection(): Promise<{ success: boolean; message: string }> {
  const response = await authFetch(`${API_URL}/settings/storage/test`, {
    method: 'POST',
  });

  if (!response.ok) {
    let errorCode = 'STORAGE_TEST_FAILED';
    let details = '';
    try {
      const error = await response.json();
      errorCode = error.error || errorCode;
      details = error.details || '';
    } catch {
      // ignore
    }
    const err = new Error(errorCode);
    (err as any).details = details;
    throw err;
  }

  return await response.json();
}

// ============ ONBOARDING ============

export interface OnboardingProgressData {
  brandingCustomized: boolean;
  professionsCount: number;
  coursesCount: number;
  lessonsCount: number;
  studentsCount: number;
  isDismissed: boolean;
}

export async function getOnboardingProgress(): Promise<OnboardingProgressData | null> {
  try {
    const response = await authFetch(`${API_URL}/settings/onboarding`, {
      method: 'GET',
    });

    if (!response.ok) {
      // Return null for non-admins (403) or unauthorized (401)
      if (response.status === 403 || response.status === 401) {
        return null;
      }
      throw new Error('Failed to fetch onboarding progress');
    }

    const data = await response.json();
    return data.progress;
  } catch {
    return null;
  }
}

export async function dismissOnboarding(): Promise<void> {
  const response = await authFetch(`${API_URL}/settings/onboarding/dismiss`, {
    method: 'PATCH',
      });

  if (!response.ok) {
    throw new Error('Failed to dismiss onboarding');
  }
}

// ============ ANALYTICS SETTINGS ============

export interface AnalyticsSettings {
  googleAnalyticsId: string | null;
  yandexMetrikaId: string | null;
}

export async function getAnalyticsSettings(): Promise<AnalyticsSettings> {
  const response = await authFetch(`${API_URL}/settings/analytics`, {
  });

  if (!response.ok) {
    throw new Error('Failed to fetch analytics settings');
  }

  const data = await response.json();
  return data.analytics;
}

export async function updateAnalyticsSettings(
  settings: Partial<AnalyticsSettings>
): Promise<{ message: string; analytics: AnalyticsSettings }> {
  const response = await authFetch(`${API_URL}/settings/analytics`, {
    method: 'PATCH',
    body: JSON.stringify(settings),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to update analytics settings';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

export async function deleteAnalyticsSettings(): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/analytics`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error('Failed to delete analytics settings');
  }

  return await response.json();
}

// ============ CHAT WIDGET SETTINGS ============

export interface ChatWidgetSettings {
  code: string | null;
}

export interface SupportLinkItem {
  url: string;
  label: string;
}

export interface SupportLinks {
  name?: string;
  title?: string;
  avatarUrl?: string;
  telegram?: SupportLinkItem;
  vk?: SupportLinkItem;
}

export async function getChatWidgetSettings(): Promise<ChatWidgetSettings> {
  const response = await authFetch(`${API_URL}/settings/chat-widget`);

  if (!response.ok) {
    throw new Error('Failed to fetch chat widget settings');
  }

  const data = await response.json();
  return data.chatWidget;
}

export async function updateChatWidgetSettings(
  code: string | null
): Promise<{ message: string; chatWidget: ChatWidgetSettings }> {
  const response = await authFetch(`${API_URL}/settings/chat-widget`, {
    method: 'PATCH',
    body: JSON.stringify({ code }),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to update chat widget settings';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

export async function deleteChatWidgetSettings(): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/chat-widget`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error('Failed to delete chat widget settings');
  }

  return await response.json();
}

// ============ TELEGRAM SETTINGS ============

export interface TelegramConfigResponse {
  configured: boolean;
  botUsername: string | null;
}

export async function getTelegramSettings(): Promise<TelegramConfigResponse> {
  const response = await authFetch(`${API_URL}/settings/telegram`);

  if (!response.ok) {
    throw new Error('Failed to fetch Telegram settings');
  }

  return await response.json();
}

export async function updateTelegramSettings(
  botToken: string
): Promise<{ message: string; botUsername: string }> {
  const response = await authFetch(`${API_URL}/settings/telegram`, {
    method: 'POST',
    body: JSON.stringify({ botToken }),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to save Telegram settings';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

export async function deleteTelegramSettings(): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/telegram`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error('Failed to delete Telegram settings');
  }

  return await response.json();
}

export interface TelegramLinkStatus {
  botConfigured: boolean;
  connected: boolean;
  chatId: number | null;
}

export async function getTelegramLinkStatus(): Promise<TelegramLinkStatus> {
  const response = await authFetch(`${API_URL}/settings/telegram/link`);

  if (!response.ok) {
    throw new Error('Failed to fetch Telegram status');
  }

  return await response.json();
}

export async function generateTelegramLink(): Promise<{ deepLink: string; expiresAt: string }> {
  const response = await authFetch(`${API_URL}/settings/telegram/link`, {
    method: 'POST',
  });

  if (!response.ok) {
    let errorMessage = 'Failed to generate Telegram link';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

export async function disconnectTelegram(): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/telegram/link`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error('Failed to disconnect Telegram');
  }

  return await response.json();
}

export async function verifyTelegramLink(): Promise<{ connected: boolean; error?: string }> {
  const response = await authFetch(`${API_URL}/settings/telegram/verify`, {
    method: 'POST',
  });

  if (!response.ok) {
    throw new Error('Failed to verify Telegram link');
  }

  return await response.json();
}

// ============ SUPPORT BOT SETTINGS ============

export interface SupportBotConfigResponse extends TelegramConfigResponse {
  /** Telegram chat support requests are forwarded to */
  supportChatId: number | null;
  /** Current admin's own Telegram chat, if linked to the notification bot */
  ownChatId: number | null;
}

export async function getSupportBotSettings(): Promise<SupportBotConfigResponse> {
  const response = await authFetch(`${API_URL}/settings/telegram/support-bot`);
  if (!response.ok) throw new Error('Failed to fetch support bot settings');
  return await response.json();
}

/** Throws with the API error code (`invalid_chat_id`, `chat_unreachable`) on failure */
export async function updateSupportChat(
  supportChatId: string | null
): Promise<{ supportChatId: number | null }> {
  const response = await authFetch(`${API_URL}/settings/telegram/support-chat`, {
    method: 'PUT',
    body: JSON.stringify({ supportChatId }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Failed to save support chat');
  }
  return await response.json();
}

export async function updateSupportBotSettings(
  botToken: string
): Promise<{ message: string; botUsername: string; supportChatId: number | null }> {
  const response = await authFetch(`${API_URL}/settings/telegram/support-bot`, {
    method: 'POST',
    body: JSON.stringify({ botToken }),
  });
  if (!response.ok) {
    let errorMessage = 'Failed to save support bot settings';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }
  return await response.json();
}

export async function deleteSupportBotSettings(): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/telegram/support-bot`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Failed to delete support bot settings');
  return await response.json();
}

// ============ REGISTRATION SETTINGS ============

export async function updateRegistrationSettings(
  publicRegistrationEnabled: boolean
): Promise<{ publicRegistrationEnabled: boolean }> {
  const response = await authFetch(`${API_URL}/settings/registration`, {
    method: 'PATCH',
    body: JSON.stringify({ publicRegistrationEnabled }),
  });

  if (!response.ok) {
    throw new Error('Failed to update registration settings');
  }

  return await response.json();
}

// ============ OAUTH SETTINGS ============

export interface OAuthGoogleSettings {
  clientId: string;
  clientSecret?: string; // optional when updating existing config
  enabled: boolean;
}

export interface OAuthGoogleConfigResponse {
  configured: boolean;
  redirectUri?: string;
  google?: {
    clientId: string;
    enabled: boolean;
  };
}

export async function getOAuthGoogleSettings(): Promise<OAuthGoogleConfigResponse> {
  const response = await authFetch(`${API_URL}/settings/oauth/google`);

  if (!response.ok) {
    throw new Error('Failed to fetch OAuth settings');
  }

  return await response.json();
}

export async function updateOAuthGoogleSettings(
  settings: OAuthGoogleSettings
): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/oauth/google`, {
    method: 'POST',
    body: JSON.stringify(settings),
  });

  if (!response.ok) {
    let errorMessage = 'Failed to update OAuth settings';
    try {
      const error = await response.json();
      errorMessage = error.error || error.message || errorMessage;
    } catch {
      errorMessage = response.statusText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return await response.json();
}

export async function deleteOAuthGoogleSettings(): Promise<{ message: string }> {
  const response = await authFetch(`${API_URL}/settings/oauth/google`, {
    method: 'DELETE',
  });

  if (!response.ok) {
    throw new Error('Failed to delete OAuth settings');
  }

  return await response.json();
}
