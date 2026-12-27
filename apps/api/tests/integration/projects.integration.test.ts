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

    const result = startTestServer(app, 5007) // Use different port to avoid conflicts
    baseUrl = result.baseUrl
    server = result.server

    authClient = createAuthClient(baseUrl)
})

afterAll(async () => {
    if (server) {
        server.stop()
    }
})

describe('Projects API Integration Tests', () => {
    let adminToken: string
    let adminUserId: string
    let teacherToken: string
    let teacherUserId: string
    let studentToken: string
    let studentUserId: string
    let tenantId: string
    let courseId: number
    let sectionId: number
    let lessonId: number
    let professionId: number
    let testProjectId: number

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Clean up any existing test data
        await prisma.project.deleteMany({ where: { title: { startsWith: 'Test Project' } } })
        await prisma.enrollment.deleteMany({ where: { student: { email: { startsWith: 'test' } } } })
        await prisma.lesson.deleteMany({ where: { title: 'Test Projects Lesson' } })
        await prisma.section.deleteMany({ where: { title: 'Test Projects Section' } })
        await prisma.course.deleteMany({ where: { slug: 'test-projects-course' } })
        await prisma.profession.deleteMany({ where: { slug: 'test-projects-profession' } })

        // Create profession
        const professionIdVal = Math.floor(Math.random() * 100000) + 200000
        const profession = await prisma.profession.create({
            data: {
                id: professionIdVal,
                tenantId,
                title: 'Test Projects Profession',
                slug: 'test-projects-profession',
                description: 'Profession for project tests',
                position: 1,
            },
        })
        professionId = profession.id

        // Create course
        const courseIdVal = Math.floor(Math.random() * 100000) + 200000
        const course = await prisma.course.create({
            data: {
                id: courseIdVal,
                tenantId,
                title: 'Test Projects Course',
                slug: 'test-projects-course',
                description: 'Course for project tests',
                professionId: profession.id,
                isActive: true,
                position: 1,
            },
        })
        courseId = course.id

        // Create section with unique ID
        const sectionIdVal = Math.floor(Math.random() * 100000) + 200000
        const section = await prisma.section.create({
            data: {
                id: sectionIdVal,
                title: 'Test Projects Section',
                position: 1,
                courseId: course.id,
            },
        })
        sectionId = section.id

        // Create lesson with unique ID
        const lessonIdVal = Math.floor(Math.random() * 100000) + 200000
        const lesson = await prisma.lesson.create({
            data: {
                id: lessonIdVal,
                title: 'Test Projects Lesson',
                position: 1,
                sectionId: section.id,
                type: 'lesson',
                isActive: true,
            },
        })
        lessonId = lesson.id

        // Create admin and teacher users. The API ignores roles at registration,
        // so set them in the DB and log in again to get a token with those roles.
        const registerStaffWithRoles = async (label: string, roles: ('admin' | 'teacher')[]) => {
            const data = createTestUserData({ label })
            const regRes = await authClient.registerUser(data)
            const regData = await regRes.json() as AuthResponse
            await prisma.staff.update({ where: { id: regData.user!.id }, data: { roles } })
            const loginRes = await authClient.loginUser({ email: data.email, password: data.password, type: 'staff' })
            const loginData = await loginRes.json() as AuthResponse
            return { token: loginData.token!, id: regData.user!.id }
        }
        const admin = await registerStaffWithRoles('projects-admin', ['admin'])
        adminToken = admin.token
        adminUserId = admin.id

        const teacher = await registerStaffWithRoles('projects-teacher', ['teacher'])
        teacherToken = teacher.token
        teacherUserId = teacher.id

        // Create student user
        const studentData = createTestUserData({ label: 'projects-student' })
        await authClient.registerUser(studentData)
        const studentLoginRes = await authClient.loginUser({ email: studentData.email, password: studentData.password })
        const studentLoginData = await studentLoginRes.json() as AuthResponse
        studentToken = studentLoginData.token!
        studentUserId = studentLoginData.user!.id

        // Create student record
        await prisma.student.upsert({
            where: { id: studentUserId },
            create: {
                id: studentUserId,
                tenantId,
                email: studentData.email,
                firstName: studentData.firstName,
                lastName: studentData.lastName,
                status: 'active',
            },
            update: {}
        })

        // Create enrollment for student
        await prisma.enrollment.create({
            data: {
                studentId: studentUserId,
                courseId: course.id,
            },
        })
    })

    afterAll(async () => {
        // Clean up in reverse order of dependencies
        if (courseId) {
            await prisma.project.deleteMany({ where: { courseId } })
            await prisma.enrollment.deleteMany({ where: { courseId } })
        }
        if (sectionId) {
            await prisma.lesson.deleteMany({ where: { sectionId } })
        }
        if (courseId) {
            await prisma.section.deleteMany({ where: { courseId } })
            await prisma.course.deleteMany({ where: { id: courseId } })
        }
        if (professionId) {
            await prisma.profession.deleteMany({ where: { id: professionId } })
        }

        // Clean up users (filter out undefined)
        const staffIds = [adminUserId, teacherUserId].filter(Boolean)
        if (staffIds.length > 0) {
            await prisma.staff.deleteMany({ where: { id: { in: staffIds } } })
        }
        if (studentUserId) {
            await prisma.student.deleteMany({ where: { id: studentUserId } })
        }
    })

    describe('GET /curriculum/projects', () => {
        it('should return 200 with projects array for admin', async () => {
            const response = await authClient.makeRequest('/curriculum/projects', {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.projects).toBeInstanceOf(Array)
        })

        it('should return 200 with projects array for teacher', async () => {
            const response = await authClient.makeRequest('/curriculum/projects', {
                method: 'GET',
                headers: { Authorization: `Bearer ${teacherToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.projects).toBeInstanceOf(Array)
        })

        it('should return 403 for student', async () => {
            const response = await authClient.makeRequest('/curriculum/projects', {
                method: 'GET',
                headers: { Authorization: `Bearer ${studentToken}` },
            })

            expect(response.status).toBe(403)
        })
    })

    describe('POST /curriculum/projects', () => {
        it('should return 201 with created project for admin', async () => {
            const newProject = {
                courseId,
                title: 'Test Project Admin Create',
                description: 'Created by admin',
                passThreshold: 80,
                position: 1,
                isActive: true,
            }

            const response = await authClient.makeRequest('/curriculum/projects', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(newProject)
            })

            expect(response.status).toBe(201)
            const data = await response.json()
            expect(data.project).toBeDefined()
            expect(data.project.title).toBe('Test Project Admin Create')
            expect(data.project.passThreshold).toBe(80)

            testProjectId = data.project.id
        })

        it('should return 201 with created project for teacher', async () => {
            const newProject = {
                courseId,
                title: 'Test Project Teacher Create',
                description: 'Created by teacher',
            }

            const response = await authClient.makeRequest('/curriculum/projects', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${teacherToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(newProject)
            })

            expect(response.status).toBe(201)
            const data = await response.json()
            expect(data.project.title).toBe('Test Project Teacher Create')
            // Should use defaults
            expect(data.project.passThreshold).toBe(70)
            expect(data.project.position).toBe(0)
            expect(data.project.isActive).toBe(true)
        })

        it('should return 403 for student', async () => {
            const newProject = {
                courseId,
                title: 'Student Project',
            }

            const response = await authClient.makeRequest('/curriculum/projects', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${studentToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(newProject)
            })

            expect(response.status).toBe(403)
        })

        it('should return 404 for non-existent courseId', async () => {
            const newProject = {
                courseId: 999999,
                title: 'Invalid Course Project',
            }

            const response = await authClient.makeRequest('/curriculum/projects', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(newProject)
            })

            expect(response.status).toBe(404)
        })

        it('should create project with criterias', async () => {
            const newProject = {
                courseId,
                title: 'Test Project With Criteria',
                criterias: [
                    {
                        category: 'Code Quality',
                        criteria: [
                            { id: 'c-1', text: 'Uses proper formatting', successText: 'Well formatted', failText: 'Needs formatting' }
                        ]
                    }
                ]
            }

            const response = await authClient.makeRequest('/curriculum/projects', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(newProject)
            })

            expect(response.status).toBe(201)
            const data = await response.json()
            expect(data.project.criterias).toBeDefined()
            expect(data.project.criterias[0].category).toBe('Code Quality')
        })
    })

    describe('GET /curriculum/projects/:projectId', () => {
        it('should return 200 with project details', async () => {
            const response = await authClient.makeRequest(`/curriculum/projects/${testProjectId}`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.project).toBeDefined()
            expect(data.project.id).toBe(testProjectId)
            expect(data.project.course).toBeDefined()
        })

        it('should return 404 for non-existent projectId', async () => {
            const response = await authClient.makeRequest('/curriculum/projects/999999', {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(404)
        })
    })

    describe('GET /curriculum/projects/course/:courseId', () => {
        it('should return 200 with projects for valid courseId', async () => {
            const response = await authClient.makeRequest(`/curriculum/projects/course/${courseId}`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.projects).toBeInstanceOf(Array)
        })

        it('should only return active projects', async () => {
            // Create an inactive project
            await prisma.project.create({
                data: {
                    courseId,
                    title: 'Test Project Inactive',
                    isActive: false,
                }
            })

            const response = await authClient.makeRequest(`/curriculum/projects/course/${courseId}`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()

            // Should not include inactive project
            const inactiveProject = data.projects.find((p: any) => p.title === 'Test Project Inactive')
            expect(inactiveProject).toBeUndefined()
        })

        it('should return 404 for non-existent courseId', async () => {
            const response = await authClient.makeRequest('/curriculum/projects/course/999999', {
                method: 'GET',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(404)
        })
    })

    describe('GET /curriculum/projects/lesson/:lessonId', () => {
        it('should return 200 with projects for lesson', async () => {
            const response = await authClient.makeRequest(`/curriculum/projects/lesson/${lessonId}`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${studentToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.projects).toBeInstanceOf(Array)
            expect(data.courseId).toBe(courseId)
            expect(data.courseTitle).toBe('Test Projects Course')
        })

        it('should return 404 for non-existent lessonId', async () => {
            const response = await authClient.makeRequest('/curriculum/projects/lesson/999999', {
                method: 'GET',
                headers: { Authorization: `Bearer ${studentToken}` },
            })

            expect(response.status).toBe(404)
        })
    })

    describe('PATCH /curriculum/projects/:projectId', () => {
        it('should return 200 with updated project for admin', async () => {
            const updates = {
                title: 'Updated Project Title',
                passThreshold: 90,
            }

            const response = await authClient.makeRequest(`/curriculum/projects/${testProjectId}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(updates)
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.project.title).toBe('Updated Project Title')
            expect(data.project.passThreshold).toBe(90)
        })

        it('should return 200 with updated project for teacher', async () => {
            const updates = {
                description: 'Updated by teacher',
            }

            const response = await authClient.makeRequest(`/curriculum/projects/${testProjectId}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${teacherToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(updates)
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.project.description).toBe('Updated by teacher')
        })

        it('should return 403 for student', async () => {
            const updates = { title: 'Student Update' }

            const response = await authClient.makeRequest(`/curriculum/projects/${testProjectId}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${studentToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(updates)
            })

            expect(response.status).toBe(403)
        })

        it('should return 404 for non-existent projectId', async () => {
            const response = await authClient.makeRequest('/curriculum/projects/999999', {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ title: 'Does not exist' })
            })

            expect(response.status).toBe(404)
        })

        it('should update criterias correctly', async () => {
            const updates = {
                criterias: [
                    {
                        category: 'Updated Category',
                        criteria: [
                            { id: 'c-new', text: 'New criteria', successText: 'Good', failText: 'Bad' }
                        ]
                    }
                ]
            }

            const response = await authClient.makeRequest(`/curriculum/projects/${testProjectId}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${adminToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(updates)
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.project.criterias[0].category).toBe('Updated Category')
        })
    })

    describe('DELETE /curriculum/projects/:projectId', () => {
        let deleteProjectId: number

        beforeAll(async () => {
            // Create a project specifically for deletion tests
            const project = await prisma.project.create({
                data: {
                    courseId,
                    title: 'Test Project For Deletion',
                }
            })
            deleteProjectId = project.id
        })

        it('should return 403 for teacher (admin only)', async () => {
            const response = await authClient.makeRequest(`/curriculum/projects/${deleteProjectId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${teacherToken}` },
            })

            expect(response.status).toBe(403)
        })

        it('should return 403 for student', async () => {
            const response = await authClient.makeRequest(`/curriculum/projects/${deleteProjectId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${studentToken}` },
            })

            expect(response.status).toBe(403)
        })

        it('should return 404 for non-existent projectId', async () => {
            const response = await authClient.makeRequest('/curriculum/projects/999999', {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(404)
        })

        it('should return 200 with success:true for admin', async () => {
            const response = await authClient.makeRequest(`/curriculum/projects/${deleteProjectId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${adminToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.success).toBe(true)
        })

        it('should actually remove project from database', async () => {
            const deletedProject = await prisma.project.findUnique({
                where: { id: deleteProjectId }
            })

            expect(deletedProject).toBeNull()
        })
    })
})
