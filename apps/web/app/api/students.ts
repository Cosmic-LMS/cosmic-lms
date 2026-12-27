import { authFetch } from '@/lib/auth-fetch'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

// Types
export type StudentStatus = 'active' | 'slowing' | 'inactive'

export interface StudentListItem {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  status: StudentStatus
  createdAt: string
  enrollmentsCount: number
  completedCoursesCount: number
  lastActivityAt: string | null
}

export interface StudentsResponse {
  students: StudentListItem[]
  pagination: {
    total: number
    page: number
    limit: number
    totalPages: number
  }
}

export interface StudentQueryParams {
  page?: number
  limit?: number
  search?: string
  status?: StudentStatus
  courseId?: number
  sortBy?: 'createdAt' | 'name' | 'lastActivity'
  sortOrder?: 'asc' | 'desc'
}

export interface StudentEnrollmentDetail {
  id: string
  courseId: number
  courseTitle: string
  status: 'active' | 'completed'
  startedAt: string | null
  completedAt: string | null
  progress: number
  completedLessonsCount: number
  totalLessonsCount: number
}

export interface ActivityItem {
  date: string | null
  lessonId: number
  lessonTitle: string
  action: 'completed' | 'accessed'
}

export type AssignmentStatus = 'waiting' | 'on_review' | 'rework' | 'passed' | 'failed'

export interface StudentAssignment {
  id: string
  status: AssignmentStatus
  score: number | null
  submittedAt: string
  reviewedAt: string | null
  reviewerComment: string | null
  projectTitle: string
  projectPassThreshold: number
  courseTitle: string
  courseId: number
  reviewerName: string | null
  attemptsCount: number
}

export interface StudentStats {
  totalEnrollments: number
  activeEnrollments: number
  completedCourses: number
  totalLessonsCompleted: number
  averageProgress: number
  lastActivityAt: string | null
}

export interface StudentDetails {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
  status: StudentStatus
  createdAt: string
  avatarUrl: string | null
  enrollments: StudentEnrollmentDetail[]
  assignments: StudentAssignment[]
  recentActivity: ActivityItem[]
  stats: StudentStats
}

export interface BatchResult {
  success: boolean
  created?: number
  skipped?: number
  canceled?: number
  total?: number
}

async function fetchApi(url: string, options: RequestInit = {}) {
  const response = await authFetch(`${API_URL}${url}`, options)

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Request failed' }))
    throw new Error(error.message || error.error || 'Request failed')
  }

  return response.json()
}

// Get list of students with pagination and filters
export async function getStudents(params: StudentQueryParams = {}): Promise<StudentsResponse> {
  const searchParams = new URLSearchParams()

  if (params.page) searchParams.set('page', params.page.toString())
  if (params.limit) searchParams.set('limit', params.limit.toString())
  if (params.search) searchParams.set('search', params.search)
  if (params.status) searchParams.set('status', params.status)
  if (params.courseId) searchParams.set('courseId', params.courseId.toString())
  if (params.sortBy) searchParams.set('sortBy', params.sortBy)
  if (params.sortOrder) searchParams.set('sortOrder', params.sortOrder)

  const query = searchParams.toString()
  const url = `/curriculum/students${query ? `?${query}` : ''}`

  return await fetchApi(url)
}

// Get detailed student info
export async function getStudentById(studentId: string): Promise<{ student: StudentDetails }> {
  return await fetchApi(`/curriculum/students/${studentId}`)
}

// Batch enroll students to courses
export async function batchEnroll(studentIds: string[], courseIds: number[]): Promise<BatchResult> {
  return await fetchApi('/curriculum/students/batch/enroll', {
    method: 'POST',
    body: JSON.stringify({ studentIds, courseIds })
  })
}

// Batch unenroll students from courses
export async function batchUnenroll(studentIds: string[], courseIds: number[]): Promise<BatchResult> {
  return await fetchApi('/curriculum/students/batch/unenroll', {
    method: 'POST',
    body: JSON.stringify({ studentIds, courseIds })
  })
}
