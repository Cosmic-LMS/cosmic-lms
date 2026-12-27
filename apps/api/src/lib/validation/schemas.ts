import { z } from 'zod';

// ============ AUTH SCHEMAS ============

export const emailSchema = z
  .string()
  .email('Invalid email format')
  .min(1, 'Email is required')
  .max(255, 'Email is too long')
  .transform((val) => val.trim().toLowerCase());

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password is too long')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/, 'Password must contain at least one special character (!@#$%^&* etc.)');

export const nameSchema = z
  .string()
  .max(100, 'Name is too long')
  .transform((val) => val.trim())
  .optional()
  .nullable();

// Validate an IANA timezone name by letting Intl try to resolve it.
const isValidTimezone = (tz: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const timezoneSchema = z
  .string()
  .max(64, 'Timezone name is too long')
  .refine(isValidTimezone, 'Invalid IANA timezone name');

export const StaffRegisterSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: nameSchema,
  lastName: nameSchema,
  timezone: timezoneSchema.optional(),
});

export const StudentRegisterSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: nameSchema,
  lastName: nameSchema,
  timezone: timezoneSchema.optional(),
});

export const LoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
  type: z.enum(['staff', 'student']).default('student'),
  // Sent by the sign-in page: when no learner account matches, try a staff one.
  staffFallback: z.boolean().optional(),
  locale: z.enum(['en', 'ru']).optional(),
});

export const ForgotPasswordSchema = z.object({
  email: emailSchema,
  type: z.enum(['staff', 'student']).default('student'),
});

export const ResetPasswordSchema = z.object({
  token: z.string().min(1, 'Token is required'),
  password: passwordSchema,
  type: z.enum(['staff', 'student']).default('student'),
});

// Change/set password for the currently authenticated user.
// currentPassword is optional: OAuth accounts have no password yet, so setting
// one for the first time must not require it. The route enforces it when a
// password already exists.
export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: passwordSchema,
});

export const VerifyEmailSchema = z.object({
  token: z.string().min(1, 'Token is required'),
  type: z.enum(['staff', 'student']).optional(),
});

export const ResendVerificationSchema = z.object({
  email: emailSchema,
  type: z.enum(['staff', 'student']).default('student'),
  tenantSlug: z.string().optional(), // For Cloud Edition
});

export const UpdateRolesSchema = z.object({
  roles: z.array(z.enum(['student', 'teacher', 'admin'])).min(1, 'At least one role is required'),
});

// Note: Multi-tenant schemas (Cloud Edition) are now in cloud/api/lib/validation/schemas.ts

// ============ ASSIGNMENT SCHEMAS ============

export const SubmitAssignmentSchema = z.object({
  projectId: z.number().int().positive('Invalid project ID'),
  content: z.string().min(1, 'Content is required').max(50000, 'Content is too long'),
  aiFeedback: z.string().max(100000).optional(),
});

// Criteria status for assignment review
const CriteriaStatusSchema = z.enum(['Success', 'Fail', 'Blocked']);

// Single criterion in review (with status)
// Using .nullish() to allow both null (from DB) and undefined
const ReviewCriteriaItemSchema = z.object({
  id: z.string(),
  text: z.string().nullish(),
  successText: z.string().nullish(),
  failText: z.string().nullish(),
  status: CriteriaStatusSchema.nullish(),
});

// Category with criteria for review
const ReviewCriteriaCategorySchema = z.object({
  category: z.string(),
  criteria: z.array(ReviewCriteriaItemSchema),
});

export const ReviewAssignmentSchema = z.object({
  score: z.number().min(0, 'Score must be at least 0').max(100, 'Score cannot exceed 100'),
  comment: z.string().max(5000, 'Comment is too long').optional(),
  criterias: z.array(ReviewCriteriaCategorySchema).optional(),
  preserveAttempt: z.boolean().optional(), // If true, don't count this attempt (e.g., when all criterias are blocked due to no access)
});

// An unsent review. Every field is optional — a draft may be saved at any
// stage of grading, including with no score picked yet.
export const SaveReviewDraftSchema = z.object({
  score: z.number().min(0, 'Score must be at least 0').max(100, 'Score cannot exceed 100').optional(),
  comment: z.string().max(5000, 'Comment is too long').optional(),
  criterias: z.array(ReviewCriteriaCategorySchema).optional(),
});

export const ReworkAssignmentSchema = z.object({
  content: z.string().min(1, 'Content is required').max(50000, 'Content is too long'),
  aiFeedback: z.string().max(100000).optional(),
});

// Editing an already-submitted work while it is still waiting for a reviewer
export const EditSubmissionSchema = z.object({
  content: z.string().min(1, 'Content is required').max(50000, 'Content is too long'),
});

// ============ QUERY PARAM SCHEMAS ============

export const AssignmentStatusSchema = z.enum([
  'waiting',
  'on_review',
  'rework',
  'passed',
  'failed',
]);

export const PaginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

// ============ SETTINGS SCHEMAS ============

export const UpdateProfileSchema = z.object({
  // null clears the field — the settings form sends it for an emptied input
  firstName: z.string().max(100, 'firstName must be max 100 characters').nullable().optional(),
  lastName: z.string().max(100, 'lastName must be max 100 characters').nullable().optional(),
  avatarUrl: z.string().max(500, 'avatarUrl must be max 500 characters').nullable().optional(),
  timezone: timezoneSchema.optional(),
});

export const UpdateBrandingSchema = z.object({
  slug: z.string()
    .min(3, 'School ID must be at least 3 characters')
    .max(50, 'School ID must be max 50 characters')
    .regex(/^[a-z0-9-]+$/, 'School ID can only contain lowercase letters, numbers, and hyphens')
    .optional(),
  schoolName: z.string().max(100, 'schoolName must be max 100 characters').optional(),
  schoolTagline: z.string().max(255, 'schoolTagline must be max 255 characters').optional(),
  schoolIcon: z.string().url('schoolIcon must be a valid URL').max(500, 'schoolIcon must be max 500 characters').nullable().optional(),
  schoolLogo: z.string().url('schoolLogo must be a valid URL').max(500, 'schoolLogo must be max 500 characters').nullable().optional(),
  schoolLogoLight: z.string().url('schoolLogoLight must be a valid URL').max(500, 'schoolLogoLight must be max 500 characters').nullable().optional(),
  timezone: timezoneSchema.optional(),
});

export const TestEmailSchema = z.object({
  testEmail: emailSchema,
});

export const UpdateFeatureFlagSchema = z.object({
  enabled: z.boolean().optional(),
  description: z.string().optional(),
});

export const BulkUpdateFeatureFlagsSchema = z.object({
  flags: z.array(z.object({
    key: z.string(),
    enabled: z.boolean().optional(),
    description: z.string().optional(),
  })),
});

// ============ ANALYTICS SCHEMAS ============

export const UpdateAnalyticsSchema = z.object({
  googleAnalyticsId: z.string().regex(/^G-[A-Z0-9]+$/).nullable().optional(),
  yandexMetrikaId: z.string().regex(/^\d+$/).nullable().optional(),
});

// ============ CHAT WIDGET SCHEMAS ============

export const UpdateChatWidgetSchema = z.object({
  code: z.string().max(5000, 'Chat widget code must be max 5000 characters').nullable(),
});

// ============ TYPE EXPORTS ============

export type StaffRegisterInput = z.infer<typeof StaffRegisterSchema>;
export type StudentRegisterInput = z.infer<typeof StudentRegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;
export type VerifyEmailInput = z.infer<typeof VerifyEmailSchema>;
export type ResendVerificationInput = z.infer<typeof ResendVerificationSchema>;
export type UpdateRolesInput = z.infer<typeof UpdateRolesSchema>;
export type SubmitAssignmentInput = z.infer<typeof SubmitAssignmentSchema>;
export type ReviewAssignmentInput = z.infer<typeof ReviewAssignmentSchema>;
export type SaveReviewDraftInput = z.infer<typeof SaveReviewDraftSchema>;
export type ReworkAssignmentInput = z.infer<typeof ReworkAssignmentSchema>;
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
export type UpdateBrandingInput = z.infer<typeof UpdateBrandingSchema>;
export type TestEmailInput = z.infer<typeof TestEmailSchema>;
export type UpdateFeatureFlagInput = z.infer<typeof UpdateFeatureFlagSchema>;
export type BulkUpdateFeatureFlagsInput = z.infer<typeof BulkUpdateFeatureFlagsSchema>;
export type UpdateAnalyticsInput = z.infer<typeof UpdateAnalyticsSchema>;
export type UpdateChatWidgetInput = z.infer<typeof UpdateChatWidgetSchema>;
