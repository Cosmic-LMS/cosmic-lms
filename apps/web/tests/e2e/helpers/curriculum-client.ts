// Curriculum API client for E2E tests - creates test courses, lessons, enrollments
// Uses /editor/ endpoints which require admin/teacher role

import { createApiClient } from './api-client.js'

export interface TestProfession {
  id: number
  title: string
  slug: string
}

export interface TestCourse {
  id: number
  title: string
  slug: string
}

export interface TestSection {
  id: number
  courseId: number
  title: string
}

export interface TestLesson {
  id: number
  sectionId: number
  title: string
  type: 'lesson' | 'task'
}

export interface TestContentBlock {
  id: string
  lessonId: number
  type: string
  content: any
  position: number
}

export interface TestEnrollment {
  id: string
  studentId: string
  courseId: number
}

export const createCurriculumClient = (adminToken: string) => {
  const { makeRequest } = createApiClient()

  const authHeaders = {
    Authorization: `Bearer ${adminToken}`,
    'Content-Type': 'application/json',
  }

  // Get or create a test profession (required for courses)
  const getOrCreateProfession = async (): Promise<TestProfession> => {
    // First try to get existing professions
    const listResponse = await makeRequest('/editor/professions', {
      method: 'GET',
      headers: authHeaders,
    })

    if (listResponse.ok) {
      const data = await listResponse.json()
      if (data.professions && data.professions.length > 0) {
        return data.professions[0]
      }
    }

    // Create a new profession if none exist
    const slug = `test-profession-${Date.now()}`
    const response = await makeRequest('/editor/professions', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'E2E Test Profession',
        slug,
        description: 'Profession for E2E tests',
        position: 999,
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to create profession: ${error.error || response.statusText}`)
    }

    const data = await response.json()
    return data.profession
  }

  // Create a test course
  const createCourse = async (title: string, professionId?: number): Promise<TestCourse> => {
    const slug = `test-course-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    
    // Get profession if not provided
    let profId = professionId
    if (!profId) {
      const profession = await getOrCreateProfession()
      profId = profession.id
    }
    
    const response = await makeRequest('/editor/courses', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title,
        slug,
        professionId: profId,
        description: 'Test course for E2E tests',
        isActive: true,
        position: 999,
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to create course: ${error.error || response.statusText}`)
    }

    const data = await response.json()
    return data.course
  }

  // Create a test section
  const createSection = async (courseId: number, title: string): Promise<TestSection> => {
    const response = await makeRequest('/editor/sections', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        courseId,
        title,
        position: 1,
        isActive: true,
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to create section: ${error.error || response.statusText}`)
    }

    const data = await response.json()
    return data.section
  }

  // Create a test lesson
  const createLesson = async (sectionId: number, title: string, type: 'lesson' | 'task' = 'lesson'): Promise<TestLesson> => {
    const response = await makeRequest('/editor/lessons', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        sectionId,
        title,
        type,
        position: 1,
        isActive: true,
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to create lesson: ${error.error || response.statusText}`)
    }

    const data = await response.json()
    return data.lesson
  }

  // Create a content block for a lesson
  const createContentBlock = async (
    lessonId: number,
    type: string,
    content: any,
    position: number = 1
  ): Promise<TestContentBlock> => {
    const response = await makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        type,
        content: typeof content === 'string' ? content : JSON.stringify(content),
        position,
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to create content block: ${error.error || response.statusText}`)
    }

    const data = await response.json()
    return data.contentBlock
  }

  // Create enrollment for a student
  const createEnrollment = async (studentId: string, courseId: number): Promise<TestEnrollment> => {
    const response = await makeRequest('/editor/enrollments', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        studentId,
        courseId,
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to create enrollment: ${error.error || response.statusText}`)
    }

    const data = await response.json()
    return data.enrollment
  }

  // Delete a lesson (must delete before section)
  const deleteLesson = async (lessonId: number): Promise<void> => {
    const response = await makeRequest(`/editor/lessons/${lessonId}`, {
      method: 'DELETE',
      headers: authHeaders,
    })

    if (!response.ok && response.status !== 404) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to delete lesson: ${error.error || response.statusText}`)
    }
  }

  // Delete a section (must delete lessons first)
  const deleteSection = async (sectionId: number): Promise<void> => {
    const response = await makeRequest(`/editor/sections/${sectionId}`, {
      method: 'DELETE',
      headers: authHeaders,
    })

    if (!response.ok && response.status !== 404) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to delete section: ${error.error || response.statusText}`)
    }
  }

  // Delete a course (must delete sections first)
  const deleteCourse = async (courseId: number): Promise<void> => {
    const response = await makeRequest(`/editor/courses/${courseId}`, {
      method: 'DELETE',
      headers: authHeaders,
    })

    if (!response.ok && response.status !== 404) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to delete course: ${error.error || response.statusText}`)
    }
  }

  // Delete enrollment
  const deleteEnrollment = async (studentId: string, courseId: number): Promise<void> => {
    const response = await makeRequest(`/editor/enrollments/${studentId}/${courseId}`, {
      method: 'DELETE',
      headers: authHeaders,
    })

    if (!response.ok && response.status !== 404) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to delete enrollment: ${error.error || response.statusText}`)
    }
  }

  // Cleanup a test course with all its dependencies
  const cleanupTestCourse = async (courseId: number, sectionId?: number, lessonId?: number): Promise<void> => {
    try {
      // Delete in reverse order: lesson -> section -> course
      if (lessonId) {
        await deleteLesson(lessonId).catch(() => {})
      }
      if (sectionId) {
        await deleteSection(sectionId).catch(() => {})
      }
      await deleteCourse(courseId).catch(() => {})
    } catch (e) {
      console.warn('Cleanup failed:', e)
    }
  }

  // Create a complete test course with section and lesson
  const createTestCourseWithContent = async (options: {
    courseTitle?: string
    lessonTitle?: string
    withTestBlock?: boolean
    testBlockContent?: any
    withButtonBlocks?: boolean  // Add button blocks for sequential reveal testing
    lessonCount?: number  // Create multiple lessons for navigation testing
  } = {}) => {
    const {
      courseTitle = 'E2E Test Course',
      lessonTitle = 'E2E Test Lesson',
      withTestBlock = false,
      testBlockContent,
      withButtonBlocks = false,
      lessonCount = 1,
    } = options

    const course = await createCourse(courseTitle)
    const section = await createSection(course.id, 'Test Section')
    
    // Create multiple lessons if requested
    const lessons: TestLesson[] = []
    for (let i = 0; i < lessonCount; i++) {
      const title = lessonCount > 1 ? `${lessonTitle} ${i + 1}` : lessonTitle
      const lesson = await createLesson(section.id, title)
      lessons.push(lesson)
    }
    
    const lesson = lessons[0]! // Primary lesson for backward compatibility

    // Try to add content blocks if the endpoint is available
    try {
      if (withButtonBlocks) {
        // Create content with button blocks for sequential reveal testing
        // Block 1: Text (visible immediately)
        await createContentBlock(lesson.id, 'text', {
          text: '<p>This is the first content block. Click the button below to reveal more content.</p>',
        }, 1)
        
        // Block 2: Button (reveals next content)
        await createContentBlock(lesson.id, 'button', {
          text: 'Continue to next section',
        }, 2)
        
        // Block 3: Text (hidden until button clicked)
        await createContentBlock(lesson.id, 'text', {
          text: '<p>This is the second content block that was hidden. Click the next button to see more.</p>',
        }, 3)
        
        // Block 4: Button (reveals final content)
        await createContentBlock(lesson.id, 'button', {
          text: 'Show final content',
        }, 4)
        
        // Block 5: Text (final content)
        await createContentBlock(lesson.id, 'text', {
          text: '<p>This is the final content block. All content is now visible!</p>',
        }, 5)
      } else {
        // Add text content block
        await createContentBlock(lesson.id, 'text', {
          text: '<p>This is test content for E2E testing.</p>',
        }, 1)

        // Add test block if requested
        if (withTestBlock) {
          const defaultTestContent = testBlockContent || {
            question: 'What is 2 + 2?',
            questionType: 'multiple-choice',
            options: [
              { id: 'opt1', text: 'Three', isCorrect: false },
              { id: 'opt2', text: 'Four', isCorrect: true },
              { id: 'opt3', text: 'Five', isCorrect: false },
            ],
            multipleAnswers: false,
          }
          await createContentBlock(lesson.id, 'test', defaultTestContent, 2)
        }
      }
      
      // Add simple content to additional lessons
      for (let i = 1; i < lessons.length; i++) {
        await createContentBlock(lessons[i]!.id, 'text', {
          text: `<p>Content for lesson ${i + 1}.</p>`,
        }, 1)
      }
    } catch (e) {
      // Content block endpoint may not be available yet
      console.warn('Could not create content blocks:', e)
    }

    return { course, section, lesson, lessons }
  }
  
  // Cleanup multiple lessons
  const cleanupTestCourseWithLessons = async (
    courseId: number, 
    sectionId?: number, 
    lessonIds?: number[]
  ): Promise<void> => {
    try {
      // Delete all lessons
      if (lessonIds) {
        for (const lessonId of lessonIds) {
          await deleteLesson(lessonId).catch(() => {})
        }
      }
      if (sectionId) {
        await deleteSection(sectionId).catch(() => {})
      }
      await deleteCourse(courseId).catch(() => {})
    } catch (e) {
      console.warn('Cleanup failed:', e)
    }
  }

  return {
    getOrCreateProfession,
    createCourse,
    createSection,
    createLesson,
    createContentBlock,
    createEnrollment,
    deleteLesson,
    deleteSection,
    deleteCourse,
    deleteEnrollment,
    cleanupTestCourse,
    cleanupTestCourseWithLessons,
    createTestCourseWithContent,
  }
}
