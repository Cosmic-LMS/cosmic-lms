import { authFetch } from '@/lib/auth-fetch'
import { CareerGraphData } from '@/app/components/career-graph/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export async function getCareerGraphData(professionId: number): Promise<CareerGraphData | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/data`, {
      method: 'GET',
      cache: 'no-store',
    })

    if (!response.ok) {
      throw new Error('Failed to fetch career graph data')
    }

    return await response.json()
  } catch (error) {
    console.error('Error fetching career graph data:', error)
    return null
  }
}

export async function generateCareerPath(professionId: number): Promise<{
  professionId: number
  createdRelationships: number
  createdNodes: number
  totalLessons: number
} | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/generate`, {
      method: 'POST',
    })

    if (!response.ok) {
      throw new Error('Failed to generate career path')
    }

    return await response.json()
  } catch (error) {
    console.error('Error generating career path:', error)
    return null
  }
}

export async function clearCareerPath(professionId: number): Promise<{
  professionId: number
  deletedNodes: number
  deletedRelationships: number
  message: string
} | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/clear`, {
      method: 'POST',
    })

    if (!response.ok) {
      throw new Error('Failed to clear career path')
    }

    return await response.json()
  } catch (error) {
    console.error('Error clearing career path:', error)
    return null
  }
}

export async function recalculatePositions(professionId: number): Promise<{
  professionId: number
  updatedNodes: number
  message: string
} | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/recalculate-positions`, {
      method: 'POST',
    })

    if (!response.ok) {
      throw new Error('Failed to recalculate positions')
    }

    return await response.json()
  } catch (error) {
    console.error('Error recalculating positions:', error)
    return null
  }
}

export async function syncLessonPositions(professionId: number): Promise<{ updated: number } | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/sync-lesson-positions`, {
      method: 'POST',
    })

    if (!response.ok) {
      throw new Error('Failed to sync lesson positions')
    }

    return await response.json()
  } catch (error) {
    console.error('Error syncing lesson positions:', error)
    return null
  }
}

export async function previewCareerPath(professionId: number): Promise<{
  professionId: number
  totalLessons: number
  lessons: Array<{
    lessonId: number
    lessonTitle: string
    courseTitle: string
    sectionTitle: string
    arithmeticPosition: number
  }>
} | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/preview`, {
      method: 'GET',
    })

    if (!response.ok) {
      throw new Error('Failed to preview career path')
    }

    return await response.json()
  } catch (error) {
    console.error('Error previewing career path:', error)
    return null
  }
}

// ============================================
// Editor API Functions
// ============================================

export type RelationshipType = 'next' | 'branch' | 'optional'

export async function createLessonRelationship(
  sourceLessonId: number,
  targetLessonId: number,
  relationshipType: RelationshipType = 'next'
): Promise<boolean> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/lesson-relationships`, {
      method: 'POST',
      body: JSON.stringify({ sourceLessonId, targetLessonId, relationshipType }),
    })
    return response.ok
  } catch (error) {
    console.error('Error creating lesson relationship:', error)
    return false
  }
}

export async function deleteLessonRelationship(
  sourceLessonId: number,
  targetLessonId: number,
  relationshipType: string
): Promise<boolean> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/lesson-relationships`, {
      method: 'DELETE',
      body: JSON.stringify({ sourceLessonId, targetLessonId, relationshipType }),
    })
    return response.ok
  } catch (error) {
    console.error('Error deleting lesson relationship:', error)
    return false
  }
}

export interface BatchRelationship {
  sourceLessonId: number
  targetLessonId: number
  relationshipType: string
}

export interface BatchResult {
  success: boolean
  created?: number
  deleted?: number
  errors?: string[]
}

export async function createLessonRelationshipsBatch(
  relationships: BatchRelationship[]
): Promise<BatchResult> {
  if (relationships.length === 0) {
    return { success: true, created: 0 }
  }
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/lesson-relationships/batch`, {
      method: 'POST',
      body: JSON.stringify({ relationships }),
    })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      return { success: false, errors: data.errors || [data.error || 'Failed to create relationships'] }
    }
    const data = await response.json()
    return { success: true, created: data.created, errors: data.errors }
  } catch (error) {
    console.error('Error creating lesson relationships batch:', error)
    return { success: false, errors: ['Network error'] }
  }
}

export async function deleteLessonRelationshipsBatch(
  relationships: BatchRelationship[]
): Promise<BatchResult> {
  if (relationships.length === 0) {
    return { success: true, deleted: 0 }
  }
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/lesson-relationships/batch`, {
      method: 'DELETE',
      body: JSON.stringify({ relationships }),
    })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      return { success: false, errors: [data.error || 'Failed to delete relationships'] }
    }
    const data = await response.json()
    return { success: true, deleted: data.deleted }
  } catch (error) {
    console.error('Error deleting lesson relationships batch:', error)
    return { success: false, errors: ['Network error'] }
  }
}

export async function updateNodePosition(
  nodeId: number,
  xPosition: number,
  yPosition: number
): Promise<boolean> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/nodes/${nodeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ xPosition, yPosition }),
    })
    return response.ok
  } catch (error) {
    console.error('Error updating node position:', error)
    return false
  }
}

export async function updateNodePositions(
  professionId: number,
  nodes: Array<{ id: number; xPosition: number; yPosition: number }>
): Promise<boolean> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/nodes`, {
      method: 'PATCH',
      body: JSON.stringify({ nodes }),
    })
    return response.ok
  } catch (error) {
    console.error('Error updating node positions:', error)
    return false
  }
}

export async function addNodeToGraph(
  professionId: number,
  lessonId: number,
  xPosition: number = 100,
  yPosition: number = 400
): Promise<{ node: { id: number; lessonId: number; xPosition: number; yPosition: number } } | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/nodes`, {
      method: 'POST',
      body: JSON.stringify({ lessonId, xPosition, yPosition }),
    })
    if (!response.ok) return null
    return await response.json()
  } catch (error) {
    console.error('Error adding node to graph:', error)
    return null
  }
}

export async function deleteNode(nodeId: number): Promise<boolean> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/nodes/${nodeId}`, {
      method: 'DELETE',
    })
    return response.ok
  } catch (error) {
    console.error('Error deleting node:', error)
    return false
  }
}

export interface AvailableLesson {
  id: number
  title: string
  inGraph: boolean
}

export interface AvailableSection {
  id: number
  title: string
  lessons: AvailableLesson[]
}

export interface AvailableCourse {
  id: number
  title: string
  sections: AvailableSection[]
}

export async function getAvailableLessons(professionId: number): Promise<{ courses: AvailableCourse[] } | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/available-lessons`, {
      method: 'GET',
    })
    if (!response.ok) return null
    return await response.json()
  } catch (error) {
    console.error('Error getting available lessons:', error)
    return null
  }
}

export async function createCourseRelationship(
  sourceCourseId: number,
  targetCourseId: number,
  relationshipType: string = 'module_next'
): Promise<boolean> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/course-relationships`, {
      method: 'POST',
      body: JSON.stringify({ sourceCourseId, targetCourseId, relationshipType }),
    })
    return response.ok
  } catch (error) {
    console.error('Error creating course relationship:', error)
    return false
  }
}

export async function deleteCourseRelationship(
  sourceCourseId: number,
  targetCourseId: number,
  relationshipType: string = 'module_next'
): Promise<boolean> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/course-relationships`, {
      method: 'DELETE',
      body: JSON.stringify({ sourceCourseId, targetCourseId, relationshipType }),
    })
    return response.ok
  } catch (error) {
    console.error('Error deleting course relationship:', error)
    return false
  }
}

export interface CourseRelationshipData {
  courses: Array<{ id: number; title: string; position: number }>
  relationships: Array<{
    sourceCourseId: number
    targetCourseId: number
    relationshipType: string
    sourceCourseName: string
    targetCourseName: string
  }>
}

export async function getCourseRelationships(professionId: number): Promise<CourseRelationshipData | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/career-graph/professions/${professionId}/course-relationships`, {
      method: 'GET',
    })
    if (!response.ok) return null
    return await response.json()
  } catch (error) {
    console.error('Error getting course relationships:', error)
    return null
  }
}
