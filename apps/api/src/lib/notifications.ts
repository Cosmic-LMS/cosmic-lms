import { Prisma } from '@prisma/client'
import { prisma } from './prisma'

interface CreatePersonalNotificationParams {
  tenantId: string
  userEmail: string
  type: string
  titleKey: string
  messageKey: string
  data?: Record<string, unknown>
  link?: string
  icon?: string
}

/**
 * Create a personal notification for a specific user
 */
export async function createNotification(params: CreatePersonalNotificationParams) {
  return prisma.notification.create({
    data: {
      tenantId: params.tenantId,
      userEmail: params.userEmail,
      type: params.type,
      titleKey: params.titleKey,
      messageKey: params.messageKey,
      data: (params.data as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      link: params.link,
      icon: params.icon,
    },
  })
}

interface CreateBroadcastParams {
  tenantId: string
  type: string
  titleKey: string
  messageKey: string
  data?: Record<string, unknown>
  link?: string
  icon?: string
  audienceFilter?: string
  /** Omitted → expires after BROADCAST_DEFAULT_TTL_DAYS; `null` → never expires */
  expiresAt?: Date | null
}

const BROADCAST_DEFAULT_TTL_DAYS = 14

/**
 * Create a broadcast notification for all users (or filtered audience)
 */
export async function createBroadcast(params: CreateBroadcastParams) {
  return prisma.notification.create({
    data: {
      tenantId: params.tenantId,
      userEmail: null,
      type: params.type,
      titleKey: params.titleKey,
      messageKey: params.messageKey,
      data: (params.data as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      link: params.link,
      icon: params.icon,
      audienceFilter: params.audienceFilter,
      expiresAt:
        params.expiresAt === undefined
          ? new Date(Date.now() + BROADCAST_DEFAULT_TTL_DAYS * 24 * 60 * 60 * 1000)
          : params.expiresAt,
    },
  })
}

