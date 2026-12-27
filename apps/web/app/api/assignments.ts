import { authFetch, ApiError } from '@/lib/auth-fetch'
import { Assignment, Project, CriteriaCategory } from '@/app/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

async function fetchApi(url: string, options: RequestInit = {}) {
  const response = await authFetch(`${API_URL}${url}`, options)

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Request failed' }))
    const message = error.message || error.error || 'Request failed'
    throw new ApiError(response.status === 401 ? 'auth' : 'server', message, response.status)
  }

  return response.json()
}

// Projects API
export async function getProjectsByCourse(courseId: number): Promise<Project[]> {
  const response = await fetchApi(`/curriculum/projects/course/${courseId}`)
  return response.projects || []
}

export async function getProjectsByLesson(lessonId: number): Promise<{ projects: Project[], courseId: number, courseTitle: string }> {
  try {
    const response = await fetchApi(`/curriculum/projects/lesson/${lessonId}`)
    return {
      projects: response.projects || [],
      courseId: response.courseId,
      courseTitle: response.courseTitle
    }
  } catch (err) {
    console.error('Error fetching projects by lesson:', err)
    return { projects: [], courseId: 0, courseTitle: '' }
  }
}

export async function getProject(projectId: number): Promise<Project | null> {
  try {
    const response = await fetchApi(`/curriculum/projects/${projectId}`)
    return response.project || null
  } catch (err) {
    console.error('Error fetching project:', err)
    return null
  }
}

// Student Assignments API
export async function getStudentAssignments(): Promise<Assignment[]> {
  const response = await fetchApi('/curriculum/assignments/student')
  return response.assignments || []
}

export async function submitAssignment(projectId: number, content: string, aiFeedback?: string): Promise<Assignment> {
  const response = await fetchApi('/curriculum/assignments', {
    method: 'POST',
    body: JSON.stringify({ projectId, content, ...(aiFeedback && { aiFeedback }) })
  })
  return response.assignment
}

export async function submitRework(assignmentId: string, content: string, aiFeedback?: string): Promise<Assignment> {
  const response = await fetchApi(`/curriculum/assignments/${assignmentId}/rework`, {
    method: 'POST',
    body: JSON.stringify({ content, ...(aiFeedback && { aiFeedback }) })
  })
  return response.assignment
}

// Fix an already-submitted work while it is still waiting for a reviewer.
// Doesn't consume an attempt — rejected with 409 once a reviewer takes it.
export async function updateSubmission(assignmentId: string, content: string): Promise<Assignment> {
  const response = await fetchApi(`/curriculum/assignments/${assignmentId}/submission`, {
    method: 'PATCH',
    body: JSON.stringify({ content })
  })
  return response.assignment
}

// Reviewer Assignments API
export interface PaginationInfo {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface ReviewerAssignmentsResponse {
  assignments: Assignment[]
  pagination: PaginationInfo
}

export interface CourseOption {
  id: number
  title: string
}

export async function getReviewerCourses(): Promise<CourseOption[]> {
  const response = await fetchApi('/curriculum/assignments/reviewer/courses')
  return response.courses || []
}

export async function getReviewerAssignments(
  status?: string,
  page: number = 1,
  limit: number = 20,
  courseId?: number
): Promise<ReviewerAssignmentsResponse> {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (courseId) params.set('courseId', courseId.toString())
  params.set('page', page.toString())
  params.set('limit', limit.toString())

  const response = await fetchApi(`/curriculum/assignments/reviewer?${params.toString()}`)
  return {
    assignments: response.assignments || [],
    pagination: response.pagination || { page: 1, limit: 20, total: 0, totalPages: 0 }
  }
}

export async function getAssignmentDetails(assignmentId: string): Promise<Assignment | null> {
  const response = await fetchApi(`/curriculum/assignments/${assignmentId}`)
  return response.assignment || null
}

export async function takeAssignment(assignmentId: string): Promise<Assignment> {
  const response = await fetchApi(`/curriculum/assignments/${assignmentId}/take`, {
    method: 'POST',
    body: JSON.stringify({})
  })
  return response.assignment
}

export async function reviewAssignment(
  assignmentId: string,
  score: number,
  comment?: string,
  criterias?: CriteriaCategory[],
  preserveAttempt?: boolean
): Promise<Assignment> {
  const response = await fetchApi(`/curriculum/assignments/${assignmentId}/review`, {
    method: 'POST',
    body: JSON.stringify({ score, comment, criterias, preserveAttempt })
  })
  return response.assignment
}

// Save the review without sending it to the student. Server-side, so the draft
// follows the reviewer across machines and can be pre-filled by tooling.
export async function saveReviewDraft(
  assignmentId: string,
  score?: number,
  comment?: string,
  criterias?: CriteriaCategory[]
): Promise<void> {
  await fetchApi(`/curriculum/assignments/${assignmentId}/draft`, {
    method: 'PUT',
    body: JSON.stringify({ score, comment, criterias })
  })
}

export async function deleteReviewDraft(assignmentId: string): Promise<void> {
  await fetchApi(`/curriculum/assignments/${assignmentId}/draft`, {
    method: 'DELETE'
  })
}

export async function submitAiFeedback(assignmentId: string, feedback: string): Promise<void> {
  await fetchApi(`/curriculum/assignments/${assignmentId}/ai-feedback`, {
    method: 'POST',
    body: JSON.stringify({ feedback })
  })
}

export async function deleteAssignment(assignmentId: string): Promise<void> {
  await fetchApi(`/curriculum/assignments/${assignmentId}`, {
    method: 'DELETE'
  })
}

// Helper functions
// Status label keys for i18n - use with t('common.assignmentStatus.{status}')
export const STATUS_LABEL_KEYS: Record<string, string> = {
  waiting: 'waiting',
  on_review: 'on_review',
  rework: 'rework',
  passed: 'passed',
  failed: 'failed'
}

// Get status label with translation function
export function getStatusLabel(status: string, t?: (key: string) => string): string {
  if (t) {
    return t(`common.assignmentStatus.${status}`) || status
  }
  // Fallback for non-i18n contexts (e.g., server-side)
  const fallbackLabels: Record<string, string> = {
    waiting: 'Waiting for review',
    on_review: 'On review',
    rework: 'Needs rework',
    passed: 'Passed',
    failed: 'Failed'
  }
  return fallbackLabels[status] || status
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    waiting: 'text-amber-400 bg-amber-400/10 border-amber-400/30',
    on_review: 'text-blue-400 bg-blue-400/10 border-blue-400/30',
    rework: 'text-orange-400 bg-orange-400/10 border-orange-400/30',
    passed: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/30',
    failed: 'text-red-400 bg-red-400/10 border-red-400/30'
  }
  return colors[status] || 'text-slate-400 bg-slate-400/10 border-slate-400/30'
}
