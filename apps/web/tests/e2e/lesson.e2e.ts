import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { LessonPage } from './pages'
import { deleteTestUser, createAuthenticatedSession, createCurriculumClient } from './helpers'

// Test data that will be created and cleaned up
interface TestData {
  adminToken: string
  adminCredentials: { email: string; password: string }
  studentCredentials: { email: string; password: string }
  studentId: string
  courseId: number
  sectionId: number
  lessonId: number
}

// Helper to create admin session and get token
const setupAdminWithToken = async (page: Page, label: string) => {
  const { credentials, token } = await createAuthenticatedSession(page, {
    label,
    roles: ['admin', 'teacher', 'student'],
  })
  return { credentials, token }
}

// Helper to create student session
const setupStudentSession = async (page: Page, label: string) => {
  const { credentials, userId } = await createAuthenticatedSession(page, {
    label,
    roles: ['student'],
  })
  return { credentials, userId }
}

test.describe('Lesson View - Student Access with Enrollment', () => {
  const testData: Partial<TestData> = {}

  test.beforeAll(async ({ browser }) => {
    // Create admin to setup test data
    const adminPage = await browser.newPage()
    const { credentials: adminCreds, token: adminToken } = await setupAdminWithToken(adminPage, 'lesson-admin-setup')
    testData.adminToken = adminToken!
    testData.adminCredentials = adminCreds

    // Create test course with content
    const curriculumClient = createCurriculumClient(adminToken!)
    const { course, section, lesson } = await curriculumClient.createTestCourseWithContent({
      courseTitle: 'E2E Student Access Test Course',
      lessonTitle: 'E2E Test Lesson',
      withTestBlock: true,
    })
    testData.courseId = course.id
    testData.sectionId = section.id
    testData.lessonId = lesson.id

    await adminPage.close()
  })

  test.afterAll(async ({ browser }) => {
    // Cleanup test data
    if (testData.adminToken && testData.courseId) {
      const adminPage = await browser.newPage()
      const curriculumClient = createCurriculumClient(testData.adminToken)
      await curriculumClient.cleanupTestCourse(testData.courseId, testData.sectionId, testData.lessonId)
      await adminPage.close()
    }

    // Delete test users
    if (testData.adminCredentials) {
      await deleteTestUser(testData.adminCredentials.email)
    }
    if (testData.studentCredentials) {
      await deleteTestUser(testData.studentCredentials.email)
    }
  })

  test('enrolled student can access lesson', async ({ page }) => {
    // Create student and enroll them
    const { credentials: studentCreds, userId: studentId } = await setupStudentSession(page, 'enrolled-student')
    testData.studentCredentials = studentCreds
    testData.studentId = studentId!

    // Enroll student in course
    const curriculumClient = createCurriculumClient(testData.adminToken!)
    await curriculumClient.createEnrollment(studentId!, testData.courseId!)

    try {
      // Navigate to lesson
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()
      await lessonPage.waitForLoad()

      // Student should be able to view lesson
      await expect(page).toHaveURL(new RegExp(`/lesson/${testData.lessonId}`))

      // Content should be visible
      const title = lessonPage.getLessonTitle()
      await expect(title).toBeVisible({ timeout: 10000 })

      // Course structure sidebar should be visible
      const sidebar = lessonPage.getCourseStructure()
      await expect(sidebar).toBeVisible()
    } finally {
      // Cleanup enrollment
      await curriculumClient.deleteEnrollment(studentId!, testData.courseId!)
    }
  })

  test('unenrolled student gets access denied', async ({ page }) => {
    // Create student WITHOUT enrollment
    const { credentials: studentCreds } = await setupStudentSession(page, 'unenrolled-student')

    try {
      // Navigate to lesson
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()

      // Should show error or redirect
      // Wait for either error message or redirect
      await page.waitForSelector('.text-red-400, h1', { timeout: 10000 })

      // Check if access denied
      const errorText = await page.locator('.text-red-400').textContent().catch(() => '')
      const hasError = errorText?.includes('403') || errorText?.includes('denied') || errorText?.includes('enrolled') || errorText?.includes('запрещен')

      // Either we got an error, or we were redirected
      expect(hasError || !page.url().includes(`/lesson/${testData.lessonId}`)).toBe(true)
    } finally {
      await deleteTestUser(studentCreds.email)
    }
  })
})

test.describe('Lesson View - Staff Access without Enrollment', () => {
  const testData: Partial<TestData> = {}

  test.beforeAll(async ({ browser }) => {
    // Create admin to setup test data
    const adminPage = await browser.newPage()
    const { credentials: adminCreds, token: adminToken } = await setupAdminWithToken(adminPage, 'staff-lesson-admin')
    testData.adminToken = adminToken!
    testData.adminCredentials = adminCreds

    // Create test course with content
    const curriculumClient = createCurriculumClient(adminToken!)
    const { course, section, lesson } = await curriculumClient.createTestCourseWithContent({
      courseTitle: 'E2E Staff Access Test Course',
      lessonTitle: 'E2E Staff Test Lesson',
    })
    testData.courseId = course.id
    testData.sectionId = section.id
    testData.lessonId = lesson.id

    await adminPage.close()
  })

  test.afterAll(async ({ browser }) => {
    // Cleanup test data
    if (testData.adminToken && testData.courseId) {
      const adminPage = await browser.newPage()
      const curriculumClient = createCurriculumClient(testData.adminToken)
      await curriculumClient.cleanupTestCourse(testData.courseId, testData.sectionId, testData.lessonId)
      await adminPage.close()
    }

    if (testData.adminCredentials) {
      await deleteTestUser(testData.adminCredentials.email)
    }
  })

  test('admin can access lesson without enrollment', async ({ page }) => {
    const { credentials } = await createAuthenticatedSession(page, {
      label: 'admin-no-enroll',
      roles: ['admin', 'teacher', 'student'],
    })

    try {
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()
      await lessonPage.waitForLoad()

      // Admin should be able to view lesson
      await expect(page).toHaveURL(new RegExp(`/lesson/${testData.lessonId}`))

      // Should not show access denied
      const isDenied = await lessonPage.isAccessDenied()
      expect(isDenied).toBe(false)

      // Content should be visible
      const title = lessonPage.getLessonTitle()
      await expect(title).toBeVisible({ timeout: 10000 })
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('teacher can access lesson without enrollment', async ({ page }) => {
    const { credentials } = await createAuthenticatedSession(page, {
      label: 'teacher-no-enroll',
      roles: ['teacher', 'student'],
    })

    try {
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()
      await lessonPage.waitForLoad()

      // Teacher should be able to view lesson
      await expect(page).toHaveURL(new RegExp(`/lesson/${testData.lessonId}`))

      const title = lessonPage.getLessonTitle()
      await expect(title).toBeVisible({ timeout: 10000 })
    } finally {
      await deleteTestUser(credentials.email)
    }
  })
})

// Test Blocks tests - create lesson with test blocks from scratch
test.describe('Lesson View - Test Blocks', () => {
  const testData: Partial<TestData> = {}

  test.beforeAll(async ({ browser }) => {
    const adminPage = await browser.newPage()
    const { credentials: adminCreds, token: adminToken } = await setupAdminWithToken(adminPage, 'test-blocks-admin')
    testData.adminToken = adminToken!
    testData.adminCredentials = adminCreds

    // Create test course with test block content
    const curriculumClient = createCurriculumClient(adminToken!)
    const { course, section, lesson } = await curriculumClient.createTestCourseWithContent({
      courseTitle: 'E2E Test Blocks Course',
      lessonTitle: 'E2E Test Blocks Lesson',
      withTestBlock: true,
      testBlockContent: {
        question: 'What is 2 + 2?',
        questionType: 'multiple-choice',
        options: [
          { id: 'opt1', text: 'Three', isCorrect: false },
          { id: 'opt2', text: 'Four', isCorrect: true },
          { id: 'opt3', text: 'Five', isCorrect: false },
        ],
        multipleAnswers: false,
      },
    })
    testData.courseId = course.id
    testData.sectionId = section.id
    testData.lessonId = lesson.id

    await adminPage.close()
  })

  test.afterAll(async ({ browser }) => {
    if (testData.adminToken && testData.courseId) {
      const adminPage = await browser.newPage()
      const curriculumClient = createCurriculumClient(testData.adminToken)
      await curriculumClient.cleanupTestCourse(testData.courseId, testData.sectionId, testData.lessonId)
      await adminPage.close()
    }

    if (testData.adminCredentials) {
      await deleteTestUser(testData.adminCredentials.email)
    }
  })

  test('test block displays question and options', async ({ page }) => {
    const { credentials } = await createAuthenticatedSession(page, {
      label: 'test-block-view',
      roles: ['admin', 'teacher', 'student'],
    })

    try {
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()
      await lessonPage.waitForLoad()

      // Look for test question
      const questionText = page.locator('text=What is 2 + 2?')
      await expect(questionText).toBeVisible({ timeout: 10000 })

      // Look for options
      await expect(page.locator('text=Three')).toBeVisible()
      await expect(page.locator('text=Four')).toBeVisible()
      await expect(page.locator('text=Five')).toBeVisible()
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('can select test option', async ({ page }) => {
    const { credentials } = await createAuthenticatedSession(page, {
      label: 'test-block-select',
      roles: ['admin', 'teacher', 'student'],
    })

    try {
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()
      await lessonPage.waitForLoad()

      // Click on correct answer
      const fourOption = page.locator('text=Four').first()
      await fourOption.click()

      // Option should be selected (parent has indigo border)
      const optionContainer = fourOption.locator('xpath=ancestor::div[contains(@class, "cursor-pointer")]')
      await expect(optionContainer).toHaveClass(/border-indigo/)
    } finally {
      await deleteTestUser(credentials.email)
    }
  })
})

// Test sequential content reveal with button blocks
test.describe('Lesson View - Content Reveal', () => {
  interface ContentRevealTestData extends TestData {
    lessonIds: number[]
  }
  const testData: Partial<ContentRevealTestData> = {}

  test.beforeAll(async ({ browser }) => {
    const adminPage = await browser.newPage()
    const { credentials: adminCreds, token: adminToken } = await setupAdminWithToken(adminPage, 'content-reveal-admin')
    testData.adminToken = adminToken!
    testData.adminCredentials = adminCreds

    // Create course with button blocks for sequential reveal
    const curriculumClient = createCurriculumClient(adminToken!)
    const { course, section, lesson, lessons } = await curriculumClient.createTestCourseWithContent({
      courseTitle: 'E2E Content Reveal Course',
      lessonTitle: 'E2E Content Reveal Lesson',
      withButtonBlocks: true,
      lessonCount: 2, // Create 2 lessons for navigation test
    })
    testData.courseId = course.id
    testData.sectionId = section.id
    testData.lessonId = lesson.id
    testData.lessonIds = lessons.map(l => l.id)

    await adminPage.close()
  })

  test.afterAll(async ({ browser }) => {
    if (testData.adminToken && testData.courseId) {
      const adminPage = await browser.newPage()
      const curriculumClient = createCurriculumClient(testData.adminToken)
      await curriculumClient.cleanupTestCourseWithLessons(
        testData.courseId, 
        testData.sectionId, 
        testData.lessonIds
      )
      await adminPage.close()
    }

    if (testData.adminCredentials) {
      await deleteTestUser(testData.adminCredentials.email)
    }
  })

  test('clicking button reveals hidden content', async ({ page }) => {
    const { credentials } = await createAuthenticatedSession(page, {
      label: 'content-reveal-test',
      roles: ['admin', 'teacher', 'student'],
    })

    try {
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()
      await lessonPage.waitForLoad()

      // First content block should be visible
      await expect(page.locator('text=first content block')).toBeVisible({ timeout: 10000 })

      // Hidden content should NOT be visible yet
      const hiddenContentVisible = await lessonPage.isContentVisible('second content block that was hidden')
      expect(hiddenContentVisible).toBe(false)

      // Click the first button to reveal more content
      await lessonPage.clickButtonByText('Continue to next section')

      // Now the hidden content should be visible
      await lessonPage.waitForContentReveal('second content block that was hidden')
      await expect(page.locator('text=second content block that was hidden')).toBeVisible()
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('complete lesson button appears only after all interactive blocks clicked', async ({ page }) => {
    const { credentials } = await createAuthenticatedSession(page, {
      label: 'complete-button-test',
      roles: ['admin', 'teacher', 'student'],
    })

    try {
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()
      await lessonPage.waitForLoad()

      // Complete button should NOT be visible initially
      let completeVisible = await lessonPage.isCompleteLessonButtonVisible()
      expect(completeVisible).toBe(false)

      // Click first button and wait for it to be visible first
      const firstButton = page.locator('button:has-text("Continue to next section")')
      await firstButton.waitFor({ state: 'visible', timeout: 5000 })
      await firstButton.click()

      // Wait for second button to appear
      const secondButton = page.locator('button:has-text("Show final content")')
      await secondButton.waitFor({ state: 'visible', timeout: 5000 })

      // Complete button should still NOT be visible (more buttons to click)
      completeVisible = await lessonPage.isCompleteLessonButtonVisible()
      expect(completeVisible).toBe(false)

      // Click second button
      await secondButton.click()
      await page.waitForTimeout(500) // Wait for animation

      // Now complete button SHOULD be visible
      await expect(lessonPage.getCompleteLessonButton()).toBeVisible({ timeout: 5000 })
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('completing lesson marks it as completed', async ({ page }) => {
    const { credentials } = await createAuthenticatedSession(page, {
      label: 'complete-lesson-test',
      roles: ['admin', 'teacher', 'student'],
    })

    try {
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()
      await lessonPage.waitForLoad()

      // Click first button and wait for second to appear
      const firstButton = page.locator('button:has-text("Continue to next section")')
      await firstButton.waitFor({ state: 'visible', timeout: 5000 })
      await firstButton.click()
      
      // Wait for second button to appear after animation
      const secondButton = page.locator('button:has-text("Show final content")')
      await secondButton.waitFor({ state: 'visible', timeout: 5000 })
      await secondButton.click()
      
      // Wait for complete button to appear
      await page.waitForTimeout(500)

      // Click complete lesson button
      await lessonPage.completeLesson()

      // Should show completed indicator
      await expect(lessonPage.getLessonCompletedIndicator()).toBeVisible({ timeout: 5000 })

      // Next lesson button should appear
      await expect(lessonPage.getNextLessonButton()).toBeVisible({ timeout: 5000 })
    } finally {
      await deleteTestUser(credentials.email)
    }
  })

  test('clicking next lesson navigates to next lesson', async ({ page }) => {
    const { credentials } = await createAuthenticatedSession(page, {
      label: 'next-lesson-test',
      roles: ['admin', 'teacher', 'student'],
    })

    try {
      const lessonPage = new LessonPage(page, String(testData.lessonId))
      await lessonPage.goto()
      await lessonPage.waitForLoad()

      const firstLessonId = lessonPage.getCurrentLessonId()

      // Complete the lesson from scratch - click all buttons in sequence
      // This test needs to be independent of other tests' state
      
      // Step 1: Click first button if visible and not completed
      const firstButton = page.getByRole('button', { name: 'Continue to next section', exact: false })
      const firstButtonCount = await firstButton.count()
      if (firstButtonCount > 0) {
        // Check if it's not completed (no checkmark icon visible in emerald color)
        const isCompleted = await page.locator('button:has-text("Continue to next section") svg.text-emerald-400').count() > 0
        if (!isCompleted) {
          await firstButton.first().click()
          await page.waitForTimeout(600)
        }
      }

      // Step 2: Click second button
      const secondButton = page.getByRole('button', { name: 'Show final content', exact: false })
      await secondButton.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {})
      const secondButtonVisible = await secondButton.isVisible()
      if (secondButtonVisible) {
        await secondButton.click()
        await page.waitForTimeout(600)
      }

      // Step 3: Click complete lesson button
      const completeButton = lessonPage.getCompleteLessonButton()
      await completeButton.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {})
      const completeVisible = await completeButton.isVisible()
      if (completeVisible) {
        await completeButton.click()
        await page.waitForTimeout(600)
      }
      
      // Wait for next lesson button
      await expect(lessonPage.getNextLessonButton()).toBeVisible({ timeout: 5000 })

      // Click next lesson
      await lessonPage.goToNextLesson()

      // Wait for URL to change (any lesson change)
      await page.waitForTimeout(1000) // Give time for navigation
      await page.waitForURL(/\/lesson\/\d+|\/dashboard/, { timeout: 10000 })
      
      // Verify we navigated somewhere (either next lesson or dashboard)
      const currentUrl = page.url()
      const newLessonId = lessonPage.getCurrentLessonId()
      
      // Either we're on a different lesson, or we went to dashboard (if last lesson)
      const navigatedAway = newLessonId !== firstLessonId || currentUrl.includes('/dashboard')
      expect(navigatedAway).toBe(true)
    } finally {
      await deleteTestUser(credentials.email)
    }
  })
})

test.describe('Lesson Access Control', () => {
  const testData: Partial<TestData> = {}

  test.beforeAll(async ({ browser }) => {
    // Create admin and test lesson for access control tests
    const adminPage = await browser.newPage()
    const { credentials: adminCreds, token: adminToken } = await setupAdminWithToken(adminPage, 'access-control-admin')
    testData.adminToken = adminToken!
    testData.adminCredentials = adminCreds

    const curriculumClient = createCurriculumClient(adminToken!)
    const { course, section, lesson } = await curriculumClient.createTestCourseWithContent({
      courseTitle: 'E2E Access Control Course',
      lessonTitle: 'E2E Access Control Lesson',
    })
    testData.courseId = course.id
    testData.sectionId = section.id
    testData.lessonId = lesson.id

    await adminPage.close()
  })

  test.afterAll(async ({ browser }) => {
    if (testData.adminToken && testData.courseId) {
      const adminPage = await browser.newPage()
      const curriculumClient = createCurriculumClient(testData.adminToken)
      await curriculumClient.cleanupTestCourse(testData.courseId, testData.sectionId, testData.lessonId)
      await adminPage.close()
    }

    if (testData.adminCredentials) {
      await deleteTestUser(testData.adminCredentials.email)
    }
  })

  test('unauthenticated user is redirected to login', async ({ page }) => {
    // Try to access lesson without authentication
    await page.goto(`/lesson/${testData.lessonId}`)

    // Should redirect to login
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 })
  })
})
