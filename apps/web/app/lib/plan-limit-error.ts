/**
 * Plan limit errors from the API (`code: 'PLAN_LIMIT_REACHED'`, see
 * apps/api/src/lib/plan-limits.ts). Only the Cloud Edition returns them.
 */

export const PLAN_LIMIT_ERROR_CODE = 'PLAN_LIMIT_REACHED';

export type PlanLimit = 'storage' | 'bandwidth' | 'presigned_upload';

export class PlanLimitError extends Error {
  readonly code = PLAN_LIMIT_ERROR_CODE;
  constructor(
    message: string,
    readonly limit: PlanLimit | string | undefined
  ) {
    super(message);
    this.name = 'PlanLimitError';
  }
}

/** PlanLimitError for an API error body with the plan-limit code, else null. */
export function planLimitErrorFrom(body: unknown): PlanLimitError | null {
  if (!body || typeof body !== 'object') return null;
  const { code, limit, error } = body as { code?: unknown; limit?: unknown; error?: unknown };
  if (code !== PLAN_LIMIT_ERROR_CODE) return null;
  return new PlanLimitError(
    typeof error === 'string' ? error : 'Plan limit reached',
    typeof limit === 'string' ? limit : undefined
  );
}

type PlanLimitKey = 'planLimit.storage' | 'planLimit.bandwidth' | 'planLimit.generic';

/** Localized message (editor namespace) for a plan-limit error, null for any other error. */
export function planLimitMessage(err: unknown, t: (key: PlanLimitKey) => string): string | null {
  if (!(err instanceof PlanLimitError)) return null;
  if (err.limit === 'storage') return t('planLimit.storage');
  if (err.limit === 'bandwidth') return t('planLimit.bandwidth');
  return t('planLimit.generic');
}
