import type { Context } from 'hono';
import { z } from 'zod';
import { getEmailTranslations, type EmailLocale, type EmailTranslations } from '../email/i18n';

export * from './schemas';

/**
 * Get locale from Accept-Language header
 */
function getLocale(c: Context): EmailLocale {
  const acceptLanguage = c.req.header('Accept-Language') || '';
  return acceptLanguage.toLowerCase().includes('ru') ? 'ru' : 'en';
}

/**
 * Map of English validation messages to translation keys
 */
const validationMessageMap: Record<string, keyof EmailTranslations['validation']> = {
  'Password must be at least 10 characters': 'passwordMinLength',
  'Password is too long': 'passwordMaxLength',
  'Password must contain at least one lowercase letter': 'passwordLowercase',
  'Password must contain at least one uppercase letter': 'passwordUppercase',
  'Password must contain at least one number': 'passwordNumber',
  'Password must contain at least one special character (!@#$%^&* etc.)': 'passwordSpecial',
  'Invalid email format': 'invalidEmail',
  'Email is required': 'emailRequired',
  'Email is too long': 'emailTooLong',
  'Comment is too long': 'commentTooLong',
  'Token is required': 'tokenRequired',
  'Token expired': 'tokenExpired',
  'Invalid or expired token': 'tokenInvalid',
};

/**
 * Translate validation message if translation exists
 */
function translateMessage(message: string, t: EmailTranslations): string {
  const key = validationMessageMap[message];
  if (key && t.validation[key]) {
    return t.validation[key];
  }
  return message;
}

/**
 * Validate request body against a Zod schema
 * Returns parsed data or sends error response
 */
export async function validateBody<T extends z.ZodSchema>(
  c: Context,
  schema: T
): Promise<{ success: true; data: z.infer<T> } | { success: false; response: Response }> {
  const locale = getLocale(c);
  const t = getEmailTranslations(locale);

  try {
    const body = await c.req.json();
    const result = schema.safeParse(body);

    if (!result.success) {
      // `code` (zod's issue code) and `max` let clients show their own localized
      // text per field instead of the English validation message.
      const errors = result.error.issues.map((err: z.ZodIssue) => ({
        field: err.path.join('.'),
        message: translateMessage(err.message, t),
        code: err.code,
        ...(err.code === 'too_big' && typeof err.maximum === 'number' && { max: err.maximum }),
      }));

      // Use the first error message as the main error for better UX
      const firstError = errors[0];
      const errorMessage = firstError
        ? `${firstError.field}: ${firstError.message}`
        : 'Validation failed';

      return {
        success: false,
        response: c.json(
          {
            error: errorMessage,
            details: errors,
          },
          400
        ),
      };
    }

    return { success: true, data: result.data };
  } catch (error) {
    return {
      success: false,
      response: c.json({ error: t.validation.invalidJson }, 400),
    };
  }
}

/**
 * Validate query parameters against a Zod schema
 */
export function validateQuery<T extends z.ZodSchema>(
  c: Context,
  schema: T
): { success: true; data: z.infer<T> } | { success: false; response: Response } {
  const locale = getLocale(c);
  const t = getEmailTranslations(locale);

  const query: Record<string, string> = {};

  // Extract all query params
  const url = new URL(c.req.url);
  url.searchParams.forEach((value, key) => {
    query[key] = value;
  });

  const result = schema.safeParse(query);

  if (!result.success) {
    const errors = result.error.issues.map((err: z.ZodIssue) => ({
      field: err.path.join('.'),
      message: translateMessage(err.message, t),
    }));

    return {
      success: false,
      response: c.json(
        {
          error: t.validation.invalidQueryParams,
          details: errors,
        },
        400
      ),
    };
  }

  return { success: true, data: result.data };
}

/**
 * Validate a single query param with optional enum validation
 */
export function validateQueryParam<T extends readonly string[]>(
  c: Context,
  param: string,
  allowedValues?: T
): string | null {
  const value = c.req.query(param);

  if (!value) return null;

  if (allowedValues && !allowedValues.includes(value)) {
    return null;
  }

  return value;
}
