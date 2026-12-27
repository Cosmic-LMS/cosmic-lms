import { authFetch } from '@/lib/auth-fetch'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export type LessonReaction = 'fire' | 'ok' | 'boring' | 'hard' | 'broken'
export type FeedbackTarget = 'lesson' | 'section' | 'course'

export interface Feedback {
  id: string
  targetType: FeedbackTarget
  targetId: number
  reaction: LessonReaction | null
  nps: number | null
  tags: string[]
  comment: string | null
  createdAt: string
  updatedAt: string
}

export async function submitLessonFeedback(input: {
  lessonId: number
  reaction: LessonReaction
  comment?: string | null
}): Promise<Feedback> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/lesson`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) throw new Error(`Failed to save reaction (${res.status})`)
  const data = await res.json()
  return data.feedback as Feedback
}

export async function getLessonFeedback(lessonId: number): Promise<Feedback | null> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/lesson/${lessonId}`, {
    method: 'GET',
    cache: 'no-store',
  })
  if (!res.ok) return null
  const data = await res.json()
  return (data.feedback as Feedback | null) ?? null
}

export async function submitModuleFeedback(input: {
  sectionId: number
  nps: number
  tags?: string[]
  comment?: string | null
}): Promise<Feedback> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/module`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) throw new Error(`Failed to send module feedback (${res.status})`)
  const data = await res.json()
  return data.feedback as Feedback
}

export async function getModuleFeedback(sectionId: number): Promise<Feedback | null> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/module/${sectionId}`, {
    method: 'GET',
    cache: 'no-store',
  })
  if (!res.ok) return null
  const data = await res.json()
  return (data.feedback as Feedback | null) ?? null
}

export async function submitCourseFeedback(input: {
  courseId: number
  nps: number
  tags?: string[]
  comment?: string | null
}): Promise<Feedback> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/course`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) throw new Error(`Failed to send course feedback (${res.status})`)
  const data = await res.json()
  return data.feedback as Feedback
}

export async function getCourseFeedback(courseId: number): Promise<Feedback | null> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/course/${courseId}`, {
    method: 'GET',
    cache: 'no-store',
  })
  if (!res.ok) return null
  const data = await res.json()
  return (data.feedback as Feedback | null) ?? null
}

// =================== ADMIN ===================

export interface LessonAggregate {
  lessonId: number
  lessonTitle: string | null
  sectionTitle: string | null
  courseTitle: string | null
  total: number
  counts: Record<LessonReaction, number>
  negativeRatio: number
  isHotSpot: boolean
  recentComments: Array<{ comment: string; reaction: string; createdAt: string }>
}

export interface ModuleAggregate {
  sectionId: number
  sectionTitle: string | null
  courseTitle: string | null
  total: number
  avgNps: number | null
  tagCounts: Record<string, number>
  recentComments: Array<{ comment: string; nps: number | null; createdAt: string }>
}

export interface CourseAggregate {
  courseId: number
  courseTitle: string | null
  total: number
  avgNps: number | null
  recentComments: Array<{ comment: string; nps: number | null; createdAt: string }>
}

export async function getAdminLessonFeedback(): Promise<LessonAggregate[]> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/admin/lessons`, {
    method: 'GET',
    cache: 'no-store',
  })
  if (!res.ok) throw new Error('Failed to load lesson feedback aggregation')
  const data = await res.json()
  return (data.items as LessonAggregate[]) ?? []
}

export async function getAdminModuleFeedback(): Promise<ModuleAggregate[]> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/admin/modules`, {
    method: 'GET',
    cache: 'no-store',
  })
  if (!res.ok) throw new Error('Failed to load module feedback aggregation')
  const data = await res.json()
  return (data.items as ModuleAggregate[]) ?? []
}

export async function getAdminCourseFeedback(): Promise<CourseAggregate[]> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/admin/courses`, {
    method: 'GET',
    cache: 'no-store',
  })
  if (!res.ok) throw new Error('Failed to load course feedback aggregation')
  const data = await res.json()
  return (data.items as CourseAggregate[]) ?? []
}

// =================== ADMIN INBOX ===================

export type ReviewActionStatus =
  | 'reviewed'
  | 'action_needed'
  | 'resolved'
  | 'wont_fix'

export type FeedbackReviewStatus = 'new' | ReviewActionStatus

export interface ReviewState {
  status: ReviewActionStatus
  note?: string | null
  at: string
  by?: string
  byEmail?: string
}

export interface InboxItem {
  id: string
  targetType: FeedbackTarget
  targetId: number
  lessonTitle: string | null
  sectionTitle: string | null
  courseTitle: string | null
  reaction: LessonReaction | null
  nps: number | null
  tags: string[]
  comment: string | null
  review: ReviewState | null
  student: { id: string; email: string; name: string | null }
  createdAt: string
  updatedAt: string
  updatedAfterReview: boolean
}

export interface InboxFilters {
  status?: FeedbackReviewStatus | 'all'
  targetType?: FeedbackTarget | 'all'
  withCommentOnly?: boolean
  from?: string
  cursor?: string | null
  limit?: number
}

export interface InboxPage {
  items: InboxItem[]
  nextCursor: string | null
}

export async function getAdminFeedbackInbox(filters: InboxFilters = {}): Promise<InboxPage> {
  const params = new URLSearchParams()
  if (filters.status && filters.status !== 'all') params.set('status', filters.status)
  if (filters.targetType && filters.targetType !== 'all') params.set('targetType', filters.targetType)
  if (filters.withCommentOnly) params.set('withCommentOnly', 'true')
  if (filters.from) params.set('from', filters.from)
  if (filters.cursor) params.set('cursor', filters.cursor)
  if (filters.limit) params.set('limit', String(filters.limit))
  const qs = params.toString()
  const url = `${API_URL}/curriculum/feedback/admin/inbox${qs ? `?${qs}` : ''}`
  const res = await authFetch(url, { method: 'GET', cache: 'no-store' })
  if (!res.ok) throw new Error(`Failed to load inbox (${res.status})`)
  const data = await res.json()
  return {
    items: (data.items as InboxItem[]) ?? [],
    nextCursor: (data.nextCursor as string | null) ?? null,
  }
}

export interface UpdateFeedbackReviewInput {
  // 'new' clears the review back to unreviewed; null/undefined keeps the prior status (note-only update).
  status?: FeedbackReviewStatus
  note?: string | null
}

export async function updateFeedbackReview(
  id: string,
  input: UpdateFeedbackReviewInput,
): Promise<{ id: string; review: ReviewState | null }> {
  const res = await authFetch(`${API_URL}/curriculum/feedback/admin/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) throw new Error(`Failed to update review (${res.status})`)
  const data = await res.json()
  return data.feedback as { id: string; review: ReviewState | null }
}
