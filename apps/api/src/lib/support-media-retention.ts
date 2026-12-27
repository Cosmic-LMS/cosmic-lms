/**
 * Support chat attachments expire.
 *
 * Screenshots sent to support routinely contain tokens, personal data and
 * whatever else happened to be on screen, and the bucket serves them publicly
 * at a guessable key — so they are not kept forever. Past the retention window
 * the object is removed from S3 and the message keeps its text.
 *
 * `mediaUrl` is nulled while `mediaType` stays: that pair is what tells the chat
 * UI to render an "attachment expired" placeholder instead of a broken image,
 * and it needs no schema change.
 */

import { prisma } from './prisma'
import { getActiveStorageService, type ActiveStorageService } from './storage/active-storage'
import { onShutdown } from './shutdown'

const DEFAULT_RETENTION_DAYS = 30
const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000
/** Delay before the first sweep so it never competes with request warm-up */
const FIRST_SWEEP_DELAY_MS = 5 * 60 * 1000
/** Cap per sweep — a backlog drains over several days rather than one long stall */
const BATCH_SIZE = 500

export function getRetentionDays(): number {
  const raw = Number(process.env.SUPPORT_MEDIA_RETENTION_DAYS)
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_RETENTION_DAYS
}

/**
 * Delete support attachments older than the retention window.
 *
 * @returns how many files were removed
 */
export async function purgeExpiredSupportMedia(): Promise<number> {
  const cutoff = new Date(Date.now() - getRetentionDays() * 24 * 60 * 60 * 1000)

  const expired = await prisma.storageFile.findMany({
    where: { entityType: 'support_message', createdAt: { lt: cutoff } },
    select: { id: true, key: true, tenantId: true },
    orderBy: { createdAt: 'asc' },
    take: BATCH_SIZE,
  })

  if (expired.length === 0) return 0

  const services = new Map<string, ActiveStorageService>()
  let purged = 0

  for (const file of expired) {
    let storage = services.get(file.tenantId)
    if (!storage) {
      storage = await getActiveStorageService(file.tenantId)
      services.set(file.tenantId, storage)
    }

    // Delete before dropping the reference. A misconfigured provider then costs
    // nothing — without this order it would blank live attachments it never
    // managed to delete. The gap the other way (object gone, URL still stored)
    // is covered by the chat UI falling back to the placeholder on load error.
    const result = await storage.deleteFile(file.id)
    if (!result.success) {
      console.warn(`[SupportMediaRetention] Failed to delete ${file.key}: ${result.error}`)
      continue
    }

    await prisma.supportMessage.updateMany({
      where: { mediaUrl: { contains: file.key } },
      data: { mediaUrl: null },
    })
    purged++
  }

  console.log(
    `[SupportMediaRetention] Purged ${purged}/${expired.length} attachments older than ${getRetentionDays()}d`
  )
  return purged
}

/**
 * Start the daily sweep. Safe to call once at boot; stops on shutdown.
 */
export function startSupportMediaRetention(): void {
  const sweep = () => {
    void purgeExpiredSupportMedia().catch(err =>
      console.error('[SupportMediaRetention] Sweep failed:', err)
    )
  }

  const firstSweep = setTimeout(sweep, FIRST_SWEEP_DELAY_MS)
  const interval = setInterval(sweep, SWEEP_INTERVAL_MS)

  onShutdown('Support media retention', () => {
    clearTimeout(firstSweep)
    clearInterval(interval)
  })
}
