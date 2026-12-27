import { loadEnvFileForIntegration, checkDatabaseEnvironment, verifyDatabaseConnection, createTestApp, startTestServer, cleanupTestData } from './setup'
import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { prisma } from '../../src/lib/prisma.js'
import authRoutes from '../../src/routes/auth'
import curriculumRoutes from '../../src/routes/curriculum/index.js'
import { createAuthClient, type AuthResponse } from './helpers/index.js'
import { createTestUserData } from './helpers/test-factory.js'
import { v4 as uuidv4 } from 'uuid'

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

    const result = startTestServer(app, 5010) // Use different port
    baseUrl = result.baseUrl
    server = result.server

    authClient = createAuthClient(baseUrl)
})

afterAll(async () => {
    if (server) {
        server.stop()
    }
})

describe('Students API Integration Tests', () => {
    let adminToken: string
    let adminId: string
    let tenantId: string
    let testStudentId: string
    let testCourseId: number
    let testProfessionId: number

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Create admin user
        const adminData = createTestUserData({ label: 'students-admin' })
        await prisma.staff.deleteMany({ where: { email: adminData.email } })

        await authClient.registerUser(adminData)
        let loginRes = await authClient.loginUser({ email: adminData.email, password: adminData.password, type: 'staff' })
        let loginData = await loginRes.json() as AuthResponse
        adminId = loginData.user!.id

        // Update staff with admin role and re-login to get token with roles
        await prisma.staff.update({
            where: { id: adminId },
            data: { roles: ['admin', 'teacher'] }
        })
        loginRes = await authClient.loginUser({ email: adminData.email, password: adminData.password, type: 'staff' })
        loginData = await loginRes.json() as AuthResponse
        adminToken = loginData.token!

        // Create test student with proper UUID
        const studentIdVal = uuidv4()
        const student = await prisma.student.create({
            data: {
                id: studentIdVal,
                tenantId,
                email: `test-student-${Date.now()}@example.com`,
                firstName: 'Test',
                lastName: 'Student',
                status: 'active',
            }
        })
        testStudentId = student.id

        // Create test profession and course
        testProfessionId = Math.floor(Math.random() * 100000) + 500000
        await prisma.profession.create({
            data: {
                id: testProfessionId,
                tenantId,
                title: 'Test Students Profession',
                slug: `test-students-profession-${Date.now()}`,
                description: 'Test',
                position: 1,
            }
        })

        testCourseId = Math.floor(Math.random() * 100000) + 500000
        await prisma.course.create({
            data: {
                id: testCourseId,
                tenantId,
                title: 'Test Students Course',
                slug: `test-students-course-${Date.now()}`,
                description: 'Test',
                professionId: testProfessionId,
                isActive: true,
                position: 1,
            }
        })
    })

    afterAll(async () => {
        // Cleanup
        if (testStudentId) {
            await prisma.enrollment.deleteMany({ where: { studentId: testStudentId } })
            await prisma.userProgress.deleteMany({ where: { studentId: testStudentId } })
            await prisma.student.deleteMany({ where: { id: testStudentId } })
        }
        if (adminId) {
            await prisma.staff.deleteMany({ where: { id: adminId } })
        }
        if (testCourseId) {
            await prisma.course.deleteMany({ where: { id: testCourseId } })
        }
        if (testProfessionId) {
            await prisma.profession.deleteMany({ where: { id: testProfessionId } })
        }
    })

    describe('GET /curriculum/students', () => {
        it('returns list of students for admin', async () => {
            const response = await authClient.makeRequest('/curriculum/students', {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.students).toBeInstanceOf(Array)
            expect(data.pagination).toBeDefined()
            expect(data.pagination.total).toBeGreaterThanOrEqual(1)
        })

        it('supports pagination parameters', async () => {
            const response = await authClient.makeRequest('/curriculum/students?page=1&limit=5', {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.pagination.page).toBe(1)
            expect(data.pagination.limit).toBe(5)
        })

        it('supports search filter', async () => {
            const response = await authClient.makeRequest(`/curriculum/students?search=Test`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.students).toBeInstanceOf(Array)
        })

        it('returns 403 for unauthenticated request', async () => {
            const response = await authClient.makeRequest('/curriculum/students', {
                method: 'GET',
            })

            expect(response.status).toBe(401)
        })
    })

    describe('GET /curriculum/students/:studentId', () => {
        it('returns student details for admin', async () => {
            const response = await authClient.makeRequest(`/curriculum/students/${testStudentId}`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.student).toBeDefined()
            expect(data.student.id).toBe(testStudentId)
            expect(data.student.email).toBeDefined()
            expect(data.student.stats).toBeDefined()
        })

        it('returns 404 for non-existent student', async () => {
            const nonExistentUuid = '00000000-0000-0000-0000-000000000000'
            const response = await authClient.makeRequest(`/curriculum/students/${nonExistentUuid}`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(404)
        })
    })

    describe('POST /curriculum/students/batch/enroll', () => {
        it('enrolls students to courses successfully', async () => {
            const response = await authClient.makeRequest('/curriculum/students/batch/enroll', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    studentIds: [testStudentId],
                    courseIds: [testCourseId],
                }),
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.success).toBe(true)
            expect(data.created).toBeGreaterThanOrEqual(0)
            expect(data.total).toBe(1)
        })

        it('skips already enrolled students', async () => {
            // Try to enroll again
            const response = await authClient.makeRequest('/curriculum/students/batch/enroll', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    studentIds: [testStudentId],
                    courseIds: [testCourseId],
                }),
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.success).toBe(true)
            expect(data.skipped).toBe(1)
        })

        it('validates request body with zod', async () => {
            const response = await authClient.makeRequest('/curriculum/students/batch/enroll', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    studentIds: 'not-an-array',
                    courseIds: [],
                }),
            })

            expect(response.status).toBe(400)
            const data = await response.json()
            expect(data.error).toBeDefined()
        })

        it('returns 400 for empty arrays', async () => {
            const response = await authClient.makeRequest('/curriculum/students/batch/enroll', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    studentIds: [],
                    courseIds: [testCourseId],
                }),
            })

            expect(response.status).toBe(400)
        })
    })

    describe('POST /curriculum/students/batch/unenroll', () => {
        it('unenrolls students from courses successfully', async () => {
            // First ensure student is enrolled
            await prisma.enrollment.upsert({
                where: {
                    studentId_courseId: {
                        studentId: testStudentId,
                        courseId: testCourseId,
                    }
                },
                update: { status: 'active' },
                create: {
                    studentId: testStudentId,
                    courseId: testCourseId,
                    status: 'active',
                }
            })

            const response = await authClient.makeRequest('/curriculum/students/batch/unenroll', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    studentIds: [testStudentId],
                    courseIds: [testCourseId],
                }),
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.success).toBe(true)
            expect(data.canceled).toBeGreaterThanOrEqual(0)
        })

        it('validates request body with zod', async () => {
            const response = await authClient.makeRequest('/curriculum/students/batch/unenroll', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    studentIds: ['invalid-uuid'],
                    courseIds: [testCourseId],
                }),
            })

            expect(response.status).toBe(400)
        })
    })

    describe('GET /curriculum/students/search', () => {
        it('searches students by name', async () => {
            const response = await authClient.makeRequest('/curriculum/students/search?q=Test', {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.students).toBeInstanceOf(Array)
        })

        it('returns empty for short query', async () => {
            const response = await authClient.makeRequest('/curriculum/students/search?q=T', {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.students).toEqual([])
        })
    })
})

describe('Analytics API Integration Tests', () => {
    let adminToken: string
    let adminId: string
    let tenantId: string

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Create admin user
        const adminData = createTestUserData({ label: 'analytics-admin' })
        await prisma.staff.deleteMany({ where: { email: adminData.email } })

        await authClient.registerUser(adminData)
        let loginRes = await authClient.loginUser({ email: adminData.email, password: adminData.password, type: 'staff' })
        let loginData = await loginRes.json() as AuthResponse
        adminId = loginData.user!.id

        // Update staff with admin role and re-login to get token with roles
        await prisma.staff.update({
            where: { id: adminId },
            data: { roles: ['admin', 'teacher'] }
        })
        loginRes = await authClient.loginUser({ email: adminData.email, password: adminData.password, type: 'staff' })
        loginData = await loginRes.json() as AuthResponse
        adminToken = loginData.token!
    })

    afterAll(async () => {
        if (adminId) {
            await prisma.staff.deleteMany({ where: { id: adminId } })
        }
    })

    describe('GET /curriculum/analytics/school', () => {
        it('returns school analytics for admin', async () => {
            const response = await authClient.makeRequest('/curriculum/analytics/school', {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.overview).toBeDefined()
            expect(data.overview.totalStudents).toBeDefined()
            expect(data.overview.activeStudents).toBeDefined()
            expect(data.trends).toBeDefined()
            expect(data.courseStats).toBeInstanceOf(Array)
        })

        it('returns 403 for non-admin', async () => {
            // Create regular user
            const userData = createTestUserData({ label: 'analytics-regular' })
            await authClient.registerUser(userData)
            const loginRes = await authClient.loginUser({ email: userData.email, password: userData.password, type: 'staff' })
            const loginData = await loginRes.json() as AuthResponse

            const response = await authClient.makeRequest('/curriculum/analytics/school', {
                method: 'GET',
                headers: { Authorization: `Bearer ${loginData.token}` },
            })

            expect(response.status).toBe(403)

            // Cleanup
            await prisma.staff.deleteMany({ where: { email: userData.email } })
        })
    })

    describe('GET /curriculum/analytics/students', () => {
        it('returns student segmentation for admin', async () => {
            const response = await authClient.makeRequest('/curriculum/analytics/students', {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.segments).toBeDefined()
            expect(data.segments.active).toBeDefined()
            expect(data.segments.atRisk).toBeDefined()
            expect(data.segments.inactive).toBeDefined()
            expect(data.topPerformers).toBeInstanceOf(Array)
            expect(data.needsAttention).toBeInstanceOf(Array)
        })
    })
})
