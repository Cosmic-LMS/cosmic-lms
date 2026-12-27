import { authFetch } from '@/lib/auth-fetch'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

// Types
export interface SchoolOverview {
  totalStudents: number
  activeStudents: number
  pausedStudents: number
  archivedStudents: number
  totalEnrollments: number
  activeEnrollments: number
  completedEnrollments: number
  averageCompletionRate: number
}

export interface SchoolTrends {
  newStudentsLast30Days: number
  enrollmentsLast30Days: number
  completionsLast30Days: number
}

export interface CourseStats {
  courseId: number
  courseTitle: string
  enrolledCount: number
  activeCount: number
  completedCount: number
  averageProgress: number
}

export interface SchoolOverviewData {
  overview: SchoolOverview
  trends: SchoolTrends
}

export interface SchoolCoursesData {
  courseStats: CourseStats[]
}

export interface StudentSegments {
  active: number
  atRisk: number
  inactive: number
  completed: number
}

export interface TopPerformer {
  studentId: string
  name: string
  email: string
  completedCourses: number
  avgProgress: number
}

export interface NeedsAttention {
  studentId: string
  name: string
  email: string
  lastActivity: string | null
  reason: string
  courseTitle: string
  progress: number
}

export interface StudentsAnalytics {
  segments: StudentSegments
  topPerformers: TopPerformer[]
  needsAttention: NeedsAttention[]
}

async function fetchApi(url: string, options: RequestInit = {}) {
  const response = await authFetch(`${API_URL}${url}`, options)

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Request failed' }))
    throw new Error(error.message || error.error || 'Request failed')
  }

  return response.json()
}

// Get school overview + trends (fast)
export async function getSchoolOverview(): Promise<SchoolOverviewData> {
  return await fetchApi('/curriculum/analytics/school/overview')
}

// Get course stats with progress (slow)
export async function getSchoolCourses(): Promise<SchoolCoursesData> {
  return await fetchApi('/curriculum/analytics/school/courses')
}

// Get student segmentation analytics
export async function getStudentsAnalytics(): Promise<StudentsAnalytics> {
  return await fetchApi('/curriculum/analytics/students')
}
