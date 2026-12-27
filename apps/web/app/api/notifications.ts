import { authFetch } from '@/lib/auth-fetch'

export interface Notification {
  id: string
  type: string
  titleKey: string
  messageKey: string
  data: Record<string, unknown> | null
  link: string | null
  icon: string | null
  isRead: boolean
  createdAt: string
}

export interface NotificationsResponse {
  notifications: Notification[]
  unreadCount: number
  telegramPromo: boolean
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export async function getNotifications(): Promise<NotificationsResponse> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/notifications`, {
      method: 'GET',
      cache: 'no-store',
    })

    if (!response.ok) {
      throw new Error('Failed to fetch notifications')
    }

    return await response.json()
  } catch (error) {
    console.error('Error fetching notifications:', error)
    return { notifications: [], unreadCount: 0, telegramPromo: false }
  }
}

export async function markAsRead(id: string): Promise<void> {
  try {
    await authFetch(`${API_URL}/curriculum/notifications/${id}/read`, {
      method: 'POST',
    })
  } catch (error) {
    console.error('Error marking notification as read:', error)
  }
}

export async function markAllAsRead(): Promise<void> {
  try {
    await authFetch(`${API_URL}/curriculum/notifications/read-all`, {
      method: 'POST',
    })
  } catch (error) {
    console.error('Error marking all notifications as read:', error)
  }
}

