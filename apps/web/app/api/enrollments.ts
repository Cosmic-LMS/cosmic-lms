import { authFetch } from '@/lib/auth-fetch'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

// Types
export interface StudentSearchResult {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  status: string;
  enrollmentsCount: number;
}

export interface StudentEnrollment {
  id: string;
  courseId: number;
  courseTitle: string;
  status: 'active' | 'completed' | 'canceled';
  startedAt: string | null;
  progress: number;
}

export interface EnrollmentCreateResult {
  created: number;
  skipped: number;
  enrollments: any[];
}

async function fetchApi(url: string, options: RequestInit = {}) {
  const response = await authFetch(`${API_URL}${url}`, options)

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Request failed' }))
    throw new Error(error.message || error.error || 'Request failed')
  }

  return response.json()
}

// Search students by email or name
export async function searchStudents(query: string): Promise<StudentSearchResult[]> {
  const response = await fetchApi(`/curriculum/students/search?q=${encodeURIComponent(query)}`)
  return response.students || []
}

// Get enrollments for a specific student
export async function getStudentEnrollments(studentId: string): Promise<StudentEnrollment[]> {
  const response = await fetchApi(`/curriculum/enrollments/student/${studentId}`)
  return response.enrollments || []
}

// Create enrollments (batch)
export async function createEnrollments(
  studentId: string,
  courseIds: number[]
): Promise<EnrollmentCreateResult> {
  return await fetchApi('/curriculum/enrollments', {
    method: 'POST',
    body: JSON.stringify({ studentId, courseIds })
  })
}

// Delete enrollment
export async function deleteEnrollment(enrollmentId: string): Promise<void> {
  await fetchApi(`/curriculum/enrollments/${enrollmentId}`, {
    method: 'DELETE'
  })
}
