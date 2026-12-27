import { loadEnvFileForIntegration, checkDatabaseEnvironment, verifyDatabaseConnection, createTestApp, startTestServer, cleanupTestData } from './setup'
import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { prisma } from '../../src/lib/prisma.js'
import authRoutes from '../../src/routes/auth'
import curriculumRoutes from '../../src/routes/curriculum/index.js'
import { createAuthClient, type AuthResponse } from './helpers/index.js'
import { createTestUserData } from './helpers/test-factory.js'

// Load environment and verify requirements
loadEnvFileForIntegration()

let baseUrl: string
let server: any
let authClient: ReturnType<typeof createAuthClient>

beforeAll(async () => {
    if (!checkDatabaseEnvironment()) {
        console.log('⏭️  Skipping integration tests - TEST_DATABASE_URL not configured')
        process.exit(0)
    }

    await verifyDatabaseConnection(prisma)
    await cleanupTestData(prisma)

    const app = createTestApp([
        { path: '/auth', handler: authRoutes },
        { path: '/curriculum', handler: curriculumRoutes }
    ])

    const result = startTestServer(app, 5004) // Use different port
    baseUrl = result.baseUrl
    server = result.server

    authClient = createAuthClient(baseUrl)
})

afterAll(async () => {
    if (server) {
        server.stop()
    }
})

describe('Progress Calculation Integration Tests', () => {
    let authToken: string
    let userId: string
    let courseId: number
    let sectionId: number
    let lessonIds: number[] = []
    let tenantId: string

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Register user
        const userData = createTestUserData({ label: 'progress-student' })
        await authClient.registerUser(userData)
        const loginRes = await authClient.loginUser({ email: userData.email, password: userData.password })
        const loginData = await loginRes.json() as AuthResponse
        authToken = loginData.token!
        userId = loginData.user!.id

        // Create student record
        const existingStudent = await prisma.student.findUnique({ where: { id: userId } })
        if (!existingStudent) {
            await prisma.student.create({
                data: {
                    id: userId,
                    tenantId,
                    email: userData.email,
                    firstName: userData.firstName,
                    lastName: userData.lastName,
                    status: 'active',
                }
            })
        }

        // Setup Course Structure: 1 Course -> 1 Section -> 4 Lessons
        const profession = await prisma.profession.create({
            data: {
                tenantId,
                title: 'Progress Test Profession',
                slug: 'progress-test-profession-' + Date.now(),
                position: 1,
            },
        })

        const course = await prisma.course.create({
            data: {
                tenantId,
                title: 'Progress Test Course',
                slug: 'progress-test-course-' + Date.now(),
                professionId: profession.id,
                isActive: true,
                position: 1,
            },
        })
        courseId = course.id

        const section = await prisma.section.create({
            data: {
                courseId: course.id,
                title: 'Section 1',
                position: 1,
                isActive: true,
            },
        })
        sectionId = section.id

        // Create 4 lessons
        for (let i = 1; i <= 4; i++) {
            const lesson = await prisma.lesson.create({
                data: {
                    sectionId: section.id,
                    title: `Lesson ${i}`,
                    type: 'lesson',
                    position: i,
                    isActive: true,
                },
            })
            lessonIds.push(lesson.id)
        }

        // Enroll student
        await prisma.enrollment.create({
            data: {
                studentId: userId,
                courseId: course.id,
            },
        })
    })

    afterAll(async () => {
        // Cleanup
        if (userId) {
            await prisma.userProgress.deleteMany({ where: { studentId: userId } })
            await prisma.enrollment.deleteMany({ where: { studentId: userId } })
            await prisma.student.deleteMany({ where: { id: userId } })
            await prisma.staff.deleteMany({ where: { id: userId } })
        }
        if (courseId) {
            await prisma.lesson.deleteMany({ where: { section: { courseId } } })
            await prisma.section.deleteMany({ where: { courseId } })
            await prisma.course.deleteMany({ where: { id: courseId } })
        }
    })

    it('Initial State: Progress should be 0% and resumeLessonId should be first lesson', async () => {
        const response = await authClient.makeRequest(`/curriculum/enrollments/${userId}`, {
            method: 'GET',
            headers: { Authorization: `Bearer ${authToken}` },
        })

        expect(response.status).toBe(200)
        const data = await response.json()
        const enrollment = data.enrollments.find((e: any) => e.courseId === courseId)

        expect(enrollment).toBeDefined()
        expect(enrollment.progress).toBe(0)
        expect(enrollment.resumeLessonId).toBe(lessonIds[0])
    })

    it('Partial Progress: Complete 1/4 lessons -> 25% progress, resume second lesson', async () => {
        // Complete first lesson
        await authClient.makeRequest(`/curriculum/lessons/${lessonIds[0]}/progress`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status: 'completed' })
        })

        const response = await authClient.makeRequest(`/curriculum/enrollments/${userId}`, {
            method: 'GET',
            headers: { Authorization: `Bearer ${authToken}` },
        })

        const data = await response.json()
        const enrollment = data.enrollments.find((e: any) => e.courseId === courseId)

        expect(enrollment.progress).toBe(25)
        expect(enrollment.resumeLessonId).toBe(lessonIds[1])
    })

    it('Half Progress: Complete 2/4 lessons -> 50% progress, resume third lesson', async () => {
        // Complete second lesson
        await authClient.makeRequest(`/curriculum/lessons/${lessonIds[1]}/progress`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status: 'completed' })
        })

        const response = await authClient.makeRequest(`/curriculum/enrollments/${userId}`, {
            method: 'GET',
            headers: { Authorization: `Bearer ${authToken}` },
        })

        const data = await response.json()
        const enrollment = data.enrollments.find((e: any) => e.courseId === courseId)

        expect(enrollment.progress).toBe(50)
        expect(enrollment.resumeLessonId).toBe(lessonIds[2])
    })

    it('Full Completion: Complete all lessons -> 100% progress', async () => {
        // Complete remaining lessons
        await authClient.makeRequest(`/curriculum/lessons/${lessonIds[2]}/progress`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status: 'completed' })
        })
        await authClient.makeRequest(`/curriculum/lessons/${lessonIds[3]}/progress`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${authToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status: 'completed' })
        })

        const response = await authClient.makeRequest(`/curriculum/enrollments/${userId}`, {
            method: 'GET',
            headers: { Authorization: `Bearer ${authToken}` },
        })

        const data = await response.json()
        const enrollment = data.enrollments.find((e: any) => e.courseId === courseId)

        expect(enrollment.progress).toBe(100)
        // When all completed, resumeLessonId might default to first or stay at last? 
        // Logic says: if !resumeLessonId && length > 0 -> first lesson.
        // Since all are completed, find returns undefined, so it defaults to first.
        expect(enrollment.resumeLessonId).toBe(lessonIds[0])
    })
})
