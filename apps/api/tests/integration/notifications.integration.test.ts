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
        console.log('Skipping integration tests - TEST_DATABASE_URL not configured')
        process.exit(0)
    }

    await verifyDatabaseConnection(prisma)
    await cleanupTestData(prisma)

    const app = createTestApp([
        { path: '/auth', handler: authRoutes },
        { path: '/curriculum', handler: curriculumRoutes }
    ])

    const result = startTestServer(app, 5004)
    baseUrl = result.baseUrl
    server = result.server

    authClient = createAuthClient(baseUrl)
})

afterAll(async () => {
    if (server) {
        server.stop()
    }
})

describe('Notifications API Integration Tests', () => {
    let authToken: string
    let userId: string
    let tenantId: string
    let courseId: number
    let projectId: number
    let professionId: number

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Register user and get token
        const userData = createTestUserData({ label: 'notifications-student' })

        // Clean up any existing test data
        await prisma.assignment.deleteMany({ where: { student: { email: userData.email } } })
        await prisma.enrollment.deleteMany({ where: { student: { email: userData.email } } })
        await prisma.project.deleteMany({ where: { course: { slug: 'test-notifications-course' } } })
        await prisma.course.deleteMany({ where: { slug: 'test-notifications-course' } })
        await prisma.profession.deleteMany({ where: { slug: 'test-notifications-profession' } })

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

        // Create profession
        const professionIdVal = Math.floor(Math.random() * 100000) + 400000
        const profession = await prisma.profession.create({
            data: {
                id: professionIdVal,
                tenantId,
                title: 'Test Notifications Profession',
                slug: 'test-notifications-profession',
                description: 'Test Description',
                position: 1,
            },
        })
        professionId = profession.id

        // Create course
        const courseIdVal = Math.floor(Math.random() * 100000) + 400000
        const course = await prisma.course.create({
            data: {
                id: courseIdVal,
                tenantId,
                title: 'Test Notifications Course',
                slug: 'test-notifications-course',
                description: 'Test Description',
                professionId: profession.id,
                isActive: true,
                position: 1,
            },
        })
        courseId = course.id

        // Create project
        const projectIdVal = Math.floor(Math.random() * 100000) + 400000
        const project = await prisma.project.create({
            data: {
                id: projectIdVal,
                courseId: course.id,
                title: 'Test Project',
                description: 'Test project for notifications',
                passThreshold: 70,
                position: 1,
                isActive: true,
            },
        })
        projectId = project.id

        // Create enrollment
        await prisma.enrollment.create({
            data: {
                studentId: userId,
                courseId: course.id,
            },
        })
    })

    afterAll(async () => {
        // Clean up in reverse order of creation
        if (userId) {
            await prisma.assignment.deleteMany({ where: { studentId: userId } })
            await prisma.enrollment.deleteMany({ where: { studentId: userId } })
            await prisma.student.deleteMany({ where: { id: userId } })
            await prisma.staff.deleteMany({ where: { id: userId } })
        }

        if (projectId) {
            await prisma.project.deleteMany({ where: { id: projectId } })
        }

        if (courseId) {
            await prisma.course.deleteMany({ where: { id: courseId } })
        }

        if (professionId) {
            await prisma.profession.deleteMany({ where: { id: professionId } })
        }
    })

    // Helper to create assignment
    async function createAssignment(status: 'waiting' | 'on_review' | 'rework' | 'passed' | 'failed', options: {
        score?: number | null
        reviewedAt?: Date | null
    } = {}) {
        return prisma.assignment.create({
            data: {
                studentId: userId,
                projectId: projectId,
                content: 'https://example.com/work',
                status,
                score: options.score ?? (status === 'passed' ? 85 : status === 'failed' ? 50 : null),
                reviewedAt: options.reviewedAt ?? (status !== 'waiting' && status !== 'on_review' ? new Date() : null),
            }
        })
    }

    // Helper to clean up assignments between tests
    async function cleanupAssignments() {
        await prisma.assignment.deleteMany({ where: { studentId: userId } })
    }

    describe('Basic endpoint tests', () => {
        it('GET /curriculum/notifications returns 200 with empty notifications', async () => {
            await cleanupAssignments()

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.notifications).toBeInstanceOf(Array)
            expect(data.notifications.length).toBe(0)
            expect(data.unreadCount).toBe(0)
        })

        it('returns correct response structure', async () => {
            await cleanupAssignments()
            await createAssignment('rework')

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data).toHaveProperty('notifications')
            expect(data).toHaveProperty('unreadCount')
            expect(typeof data.unreadCount).toBe('number')
        })
    })

    describe('Notification generation tests', () => {
        it('returns notification when assignment status is rework', async () => {
            await cleanupAssignments()
            await createAssignment('rework')

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.notifications.length).toBe(1)
            expect(data.notifications[0].type).toBe('rework')
            expect(data.unreadCount).toBe(1)
        })

        it('returns notification when assignment status is passed with recent reviewedAt', async () => {
            await cleanupAssignments()
            await createAssignment('passed', { score: 85, reviewedAt: new Date() })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.notifications.length).toBe(1)
            expect(data.notifications[0].type).toBe('passed')
        })

        it('returns notification when assignment status is failed with recent reviewedAt', async () => {
            await cleanupAssignments()
            await createAssignment('failed', { score: 40, reviewedAt: new Date() })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.notifications.length).toBe(1)
            expect(data.notifications[0].type).toBe('failed')
        })

        it('does NOT return notification for waiting status', async () => {
            await cleanupAssignments()
            await createAssignment('waiting')

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.notifications.length).toBe(0)
        })

        it('does NOT return notification for on_review status', async () => {
            await cleanupAssignments()
            await createAssignment('on_review')

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.notifications.length).toBe(0)
        })
    })

    describe('Notification content tests', () => {
        it('notification has correct type field matching assignment status', async () => {
            await cleanupAssignments()
            await createAssignment('passed', { score: 90 })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications[0].type).toBe('passed')
        })

        it('notification includes projectTitle and courseTitle', async () => {
            await cleanupAssignments()
            await createAssignment('rework')

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications[0].projectTitle).toBe('Test Project')
            expect(data.notifications[0].courseTitle).toBe('Test Notifications Course')
        })

        it('notification includes score for passed/failed', async () => {
            await cleanupAssignments()
            await createAssignment('passed', { score: 95 })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications[0].score).toBe(95)
        })

        it('notification has correct id format', async () => {
            await cleanupAssignments()
            const assignment = await createAssignment('rework')

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications[0].id).toBe(`assignment-${assignment.id}`)
        })

        it('notification has link to /homework', async () => {
            await cleanupAssignments()
            await createAssignment('rework')

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications[0].link).toBe('/homework')
        })

        it('notification has correct titleKey and messageKey', async () => {
            await cleanupAssignments()
            await createAssignment('rework')

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications[0].titleKey).toBe('notifications.homework.reworkTitle')
            expect(data.notifications[0].messageKey).toBe('notifications.homework.reworkMessage')
        })
    })

    describe('Authentication tests', () => {
        it('returns 401 without auth token', async () => {
            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
            })

            expect(response.status).toBe(401)
        })
    })

    describe('Edge cases', () => {
        it('multiple assignments: returns all matching, ordered by reviewedAt desc', async () => {
            await cleanupAssignments()

            // Create assignments with different reviewedAt times
            const oldDate = new Date()
            oldDate.setDate(oldDate.getDate() - 2)

            const newDate = new Date()

            await createAssignment('rework', { reviewedAt: oldDate })
            await createAssignment('passed', { score: 80, reviewedAt: newDate })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications.length).toBe(2)
            expect(data.unreadCount).toBe(2)
            // Most recent should be first
            expect(data.notifications[0].type).toBe('passed')
            expect(data.notifications[1].type).toBe('rework')
        })

        it('boundary date: assignment exactly 7 days old is included', async () => {
            await cleanupAssignments()

            const sevenDaysAgo = new Date()
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
            sevenDaysAgo.setHours(sevenDaysAgo.getHours() + 1) // Just inside the 7-day window

            await createAssignment('passed', { score: 85, reviewedAt: sevenDaysAgo })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications.length).toBe(1)
        })

        it('boundary date: assignment 8 days old is NOT included', async () => {
            await cleanupAssignments()

            const eightDaysAgo = new Date()
            eightDaysAgo.setDate(eightDaysAgo.getDate() - 8)

            await createAssignment('passed', { score: 85, reviewedAt: eightDaysAgo })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications.length).toBe(0)
        })

        it('score edge values: 0, 100, null handled correctly', async () => {
            await cleanupAssignments()

            await createAssignment('passed', { score: 100 })
            await createAssignment('failed', { score: 0 })
            await createAssignment('rework', { score: null })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications.length).toBe(3)

            const scores = data.notifications.map((n: any) => n.score)
            expect(scores).toContain(100)
            expect(scores).toContain(0)
            expect(scores).toContain(null)
        })

        it('mixed statuses: returns only rework/passed/failed, ignores waiting/on_review', async () => {
            await cleanupAssignments()

            await createAssignment('waiting')
            await createAssignment('on_review')
            await createAssignment('rework')
            await createAssignment('passed', { score: 85 })
            await createAssignment('failed', { score: 40 })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications.length).toBe(3)

            const types = data.notifications.map((n: any) => n.type)
            expect(types).toContain('rework')
            expect(types).toContain('passed')
            expect(types).toContain('failed')
            expect(types).not.toContain('waiting')
            expect(types).not.toContain('on_review')
        })

        it('rework assignments appear regardless of reviewedAt date', async () => {
            await cleanupAssignments()

            // Rework from 30 days ago should still appear
            const thirtyDaysAgo = new Date()
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

            await createAssignment('rework', { reviewedAt: thirtyDaysAgo })

            const response = await authClient.makeRequest('/curriculum/notifications', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            const data = await response.json()
            expect(data.notifications.length).toBe(1)
            expect(data.notifications[0].type).toBe('rework')
        })
    })
})

describe('User isolation tests', () => {
    let userAToken: string
    let userAId: string
    let userBId: string
    let tenantId: string
    let courseId: number
    let projectId: number

    beforeAll(async () => {
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Create User A
        const userAData = createTestUserData({ label: 'isolation-user-a' })
        await prisma.assignment.deleteMany({ where: { student: { email: userAData.email } } })
        await prisma.enrollment.deleteMany({ where: { student: { email: userAData.email } } })

        await authClient.registerUser(userAData)
        const loginResA = await authClient.loginUser({ email: userAData.email, password: userAData.password })
        const loginDataA = await loginResA.json() as AuthResponse
        userAToken = loginDataA.token!
        userAId = loginDataA.user!.id

        // Create User B
        const userBData = createTestUserData({ label: 'isolation-user-b' })
        await prisma.assignment.deleteMany({ where: { student: { email: userBData.email } } })
        await prisma.enrollment.deleteMany({ where: { student: { email: userBData.email } } })

        await authClient.registerUser(userBData)
        const loginResB = await authClient.loginUser({ email: userBData.email, password: userBData.password })
        const loginDataB = await loginResB.json() as AuthResponse
        userBId = loginDataB.user!.id

        // Create student records for both
        for (const [id, data] of [[userAId, userAData], [userBId, userBData]] as const) {
            const existing = await prisma.student.findUnique({ where: { id } })
            if (!existing) {
                await prisma.student.create({
                    data: {
                        id,
                        tenantId,
                        email: data.email,
                        firstName: data.firstName,
                        lastName: data.lastName,
                        status: 'active',
                    }
                })
            }
        }

        // Create shared course/project for assignments
        await prisma.project.deleteMany({ where: { course: { slug: 'test-isolation-course' } } })
        await prisma.course.deleteMany({ where: { slug: 'test-isolation-course' } })
        await prisma.profession.deleteMany({ where: { slug: 'test-isolation-profession' } })

        const professionIdVal = Math.floor(Math.random() * 100000) + 500000
        const profession = await prisma.profession.create({
            data: {
                id: professionIdVal,
                tenantId,
                title: 'Test Isolation Profession',
                slug: 'test-isolation-profession',
                description: 'Test',
                position: 1,
            },
        })

        const courseIdVal = Math.floor(Math.random() * 100000) + 500000
        const course = await prisma.course.create({
            data: {
                id: courseIdVal,
                tenantId,
                title: 'Test Isolation Course',
                slug: 'test-isolation-course',
                description: 'Test',
                professionId: profession.id,
                isActive: true,
                position: 1,
            },
        })
        courseId = course.id

        const projectIdVal = Math.floor(Math.random() * 100000) + 500000
        const project = await prisma.project.create({
            data: {
                id: projectIdVal,
                courseId: course.id,
                title: 'Isolation Test Project',
                description: 'Test',
                passThreshold: 70,
                position: 1,
                isActive: true,
            },
        })
        projectId = project.id

        // Enroll both users
        await prisma.enrollment.createMany({
            data: [
                { studentId: userAId, courseId: course.id },
                { studentId: userBId, courseId: course.id },
            ]
        })

        // Create assignment ONLY for User B
        await prisma.assignment.create({
            data: {
                studentId: userBId,
                projectId: project.id,
                content: 'https://example.com/user-b-work',
                status: 'rework',
                reviewedAt: new Date(),
            }
        })
    })

    afterAll(async () => {
        await prisma.assignment.deleteMany({ where: { studentId: { in: [userAId, userBId] } } })
        await prisma.enrollment.deleteMany({ where: { studentId: { in: [userAId, userBId] } } })
        await prisma.student.deleteMany({ where: { id: { in: [userAId, userBId] } } })
        await prisma.staff.deleteMany({ where: { id: { in: [userAId, userBId] } } })
        await prisma.project.deleteMany({ where: { id: projectId } })
        await prisma.course.deleteMany({ where: { id: courseId } })
        await prisma.profession.deleteMany({ where: { slug: 'test-isolation-profession' } })
    })

    it('user cannot see other users notifications', async () => {
        // User A should NOT see User B's rework notification
        const response = await authClient.makeRequest('/curriculum/notifications', {
            method: 'GET',
            headers: { Authorization: `Bearer ${userAToken}` },
        })

        expect(response.status).toBe(200)
        const data = await response.json()
        expect(data.notifications.length).toBe(0)
        expect(data.unreadCount).toBe(0)
    })
})

describe('Notifications for non-student user', () => {
    let authToken: string
    let userId: string

    beforeAll(async () => {
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')

        // Register user but don't create student record
        const userData = createTestUserData({ label: 'notifications-non-student' })

        await authClient.registerUser(userData)
        const loginRes = await authClient.loginUser({ email: userData.email, password: userData.password })
        const loginData = await loginRes.json() as AuthResponse
        authToken = loginData.token!
        userId = loginData.user!.id
    })

    afterAll(async () => {
        if (userId) {
            await prisma.student.deleteMany({ where: { id: userId } })
            await prisma.staff.deleteMany({ where: { id: userId } })
        }
    })

    it('returns empty array for user who is not a student', async () => {
        const response = await authClient.makeRequest('/curriculum/notifications', {
            method: 'GET',
            headers: { Authorization: `Bearer ${authToken}` },
        })

        expect(response.status).toBe(200)
        const data = await response.json()
        expect(data.notifications).toBeInstanceOf(Array)
        expect(data.notifications.length).toBe(0)
        expect(data.unreadCount).toBe(0)
    })
})
