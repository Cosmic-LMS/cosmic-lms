import { authFetch } from '@/lib/auth-fetch'
import { Project, CriteriaCategory } from '@/app/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

async function fetchApi(url: string, options: RequestInit = {}) {
  const response = await authFetch(`${API_URL}${url}`, options)

  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Request failed' }))
    throw new Error(error.message || error.error || 'Request failed')
  }

  return response.json()
}

// Types
export interface CreateProjectDto {
  courseId: number
  title: string
  description?: string
  criterias?: CriteriaCategory[]
  passThreshold?: number
  position?: number
  isActive?: boolean
  aiCheckEnabled?: boolean
  aiPrompt?: string
  aiContext?: string
}

export interface UpdateProjectDto {
  title?: string
  description?: string
  criterias?: CriteriaCategory[]
  passThreshold?: number
  position?: number
  isActive?: boolean
  aiCheckEnabled?: boolean
  aiPrompt?: string
  aiContext?: string
}

// Projects API
export async function getProjects(courseId?: number): Promise<Project[]> {
  const url = courseId
    ? `/curriculum/projects/course/${courseId}`
    : '/curriculum/projects'
  const response = await fetchApi(url)
  return response.projects || []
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

export async function createProject(data: CreateProjectDto): Promise<Project> {
  const response = await fetchApi('/curriculum/projects', {
    method: 'POST',
    body: JSON.stringify(data)
  })
  return response.project
}

export async function updateProject(projectId: number, data: UpdateProjectDto): Promise<Project> {
  const response = await fetchApi(`/curriculum/projects/${projectId}`, {
    method: 'PATCH',
    body: JSON.stringify(data)
  })
  return response.project
}

export async function deleteProject(projectId: number): Promise<void> {
  await fetchApi(`/curriculum/projects/${projectId}`, {
    method: 'DELETE'
  })
}
