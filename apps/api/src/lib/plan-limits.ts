/**
 * Plan limits — edition-neutral hook point.
 *
 * The core knows nothing about plans or billing. Routes that consume a limited
 * resource ask `checkStorageUpload()` before doing the work; with no
 * enforcer registered (Community Edition, self-hosted) every check passes.
 * The Cloud Edition registers an enforcer at boot (cloud/api → registerPlanLimits)
 * that resolves the tenant's tier and current usage.
 */

import type { Context } from 'hono'

/** Which plan limit blocked the request (mirrors the cloud tier fields). */
export type PlanLimitName = 'storage' | 'bandwidth' | 'presigned_upload'

export interface StorageUploadCheck {
  tenantId: string
  /** Bytes about to be stored; 0 when unknown (e.g. resumable video upload). */
  bytes: number
  /** direct = the API receives the bytes; presigned = client uploads straight to the bucket. */
  via: 'direct' | 'presigned' | 'video'
}

export type PlanLimitDecision =
  | { allowed: true }
  | {
      allowed: false
      limit: PlanLimitName
      message: string
      tier?: string
      usedBytes?: number
      limitBytes?: number
    }

export interface PlanLimitsEnforcer {
  checkStorageUpload(input: StorageUploadCheck): Promise<PlanLimitDecision>
}

export const PLAN_LIMIT_ERROR_CODE = 'PLAN_LIMIT_REACHED'

let enforcer: PlanLimitsEnforcer | null = null

/** Register (or clear with null) the enforcer. Called once by the cloud module. */
export function registerPlanLimits(next: PlanLimitsEnforcer | null): void {
  enforcer = next
}

export function hasPlanLimits(): boolean {
  return enforcer !== null
}

/**
 * Ask the registered enforcer whether an upload fits the tenant's plan.
 * Fails open: an enforcer error is logged and the upload proceeds, so a usage
 * lookup outage does not take uploads down for every school.
 */
export async function checkStorageUpload(input: StorageUploadCheck): Promise<PlanLimitDecision> {
  if (!enforcer) return { allowed: true }
  try {
    return await enforcer.checkStorageUpload(input)
  } catch (error) {
    console.error('[PlanLimits] Enforcer failed, allowing request:', error)
    return { allowed: true }
  }
}

/**
 * JSON error for a blocked request: 402 for a quota, 403 for a feature the
 * plan/edition does not offer. The web maps `code` + `limit` to a localized message.
 */
export function planLimitResponse(c: Context, decision: Extract<PlanLimitDecision, { allowed: false }>) {
  const status = decision.limit === 'presigned_upload' ? 403 : 402
  return c.json(
    {
      error: decision.message,
      code: PLAN_LIMIT_ERROR_CODE,
      limit: decision.limit,
      tier: decision.tier,
      usedBytes: decision.usedBytes,
      limitBytes: decision.limitBytes,
    },
    status
  )
}
