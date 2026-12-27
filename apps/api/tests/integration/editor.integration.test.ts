import { loadEnvFileForIntegration, checkDatabaseEnvironment, verifyDatabaseConnection, createTestApp, startTestServer, cleanupTestData } from './setup'
import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { prisma } from '../../src/lib/prisma.js'
import authRoutes from '../../src/routes/auth'
import editorRoutes from '../../src/routes/editor.js'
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
        { path: '/editor', handler: editorRoutes }
    ])

    const result = startTestServer(app, 5005) 
    baseUrl = result.baseUrl
    server = result.server

    authClient = createAuthClient(baseUrl)
})

afterAll(async () => {
    if (server) {
        server.stop()
    }
})

describe('Editor Content Blocks API Integration Tests', () => {
    let authToken: string
    let userId: string
    let tenantId: string
    let professionId: number
    let courseId: number
    let sectionId: number
    let lessonId: number
    let contentBlockId: string

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Register admin user and get token
        const userData = createTestUserData({ label: 'editor-admin' })
        
        // Clean up any existing test data
        await prisma.contentBlock.deleteMany({ where: { lesson: { section: { course: { slug: 'editor-test-course' } } } } })
        await prisma.lesson.deleteMany({ where: { section: { course: { slug: 'editor-test-course' } } } })
        await prisma.section.deleteMany({ where: { course: { slug: 'editor-test-course' } } })
        await prisma.course.deleteMany({ where: { slug: 'editor-test-course' } })
        await prisma.profession.deleteMany({ where: { slug: 'editor-test-profession' } })

        await authClient.registerUser(userData)
        const loginRes = await authClient.loginUser({ email: userData.email, password: userData.password, type: 'staff' })
        const loginData = await loginRes.json() as AuthResponse
        authToken = loginData.token!
        userId = loginData.user!.id

        // Update staff record with admin role
        await prisma.staff.update({
            where: { id: userId },
            data: { roles: ['admin', 'teacher'] }
        })

        // Re-login to get token with updated roles
        const reLoginRes = await authClient.loginUser({ email: userData.email, password: userData.password, type: 'staff' })
        const reLoginData = await reLoginRes.json() as AuthResponse
        authToken = reLoginData.token!

        // Create test data hierarchy
        const professionIdVal = Math.floor(Math.random() * 100000) + 400000
        const profession = await prisma.profession.create({
            data: {
                id: professionIdVal,
                tenantId,
                title: 'Editor Test Profession',
                slug: 'editor-test-profession',
                description: 'Test',
                position: 1,
            },
        })
        professionId = profession.id

        const courseIdVal = Math.floor(Math.random() * 100000) + 400000
        const course = await prisma.course.create({
            data: {
                id: courseIdVal,
                tenantId,
                title: 'Editor Test Course',
                slug: 'editor-test-course',
                description: 'Test',
                professionId: profession.id,
                isActive: true,
                position: 1,
            },
        })
        courseId = course.id

        const sectionIdVal = Math.floor(Math.random() * 100000) + 400000
        const section = await prisma.section.create({
            data: {
                id: sectionIdVal,
                courseId: course.id,
                title: 'Editor Test Section',
                position: 1,
                isActive: true,
            },
        })
        sectionId = section.id

        const lessonIdVal = Math.floor(Math.random() * 100000) + 400000
        const lesson = await prisma.lesson.create({
            data: {
                id: lessonIdVal,
                sectionId: section.id,
                title: 'Editor Test Lesson',
                type: 'lesson',
                position: 1,
                isActive: true,
            },
        })
        lessonId = lesson.id

        console.log(`✅ Editor test data created: professionId=${professionId}, courseId=${courseId}, sectionId=${sectionId}, lessonId=${lessonId}`)
    })

    afterAll(async () => {
        // Clean up
        if (contentBlockId) {
            await prisma.contentBlock.deleteMany({ where: { lessonId } })
        }
        if (lessonId) {
            await prisma.lesson.deleteMany({ where: { id: lessonId } })
        }
        if (sectionId) {
            await prisma.section.deleteMany({ where: { id: sectionId } })
        }
        if (courseId) {
            await prisma.course.deleteMany({ where: { id: courseId } })
        }
        if (professionId) {
            await prisma.profession.deleteMany({ where: { id: professionId } })
        }
        if (userId) {
            await prisma.staff.deleteMany({ where: { id: userId } })
        }
    })

    describe('GET /editor/lessons/:lessonId/content-blocks', () => {
        it('should return empty array for lesson without content blocks', async () => {
            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.contentBlocks).toBeInstanceOf(Array)
            expect(data.contentBlocks.length).toBe(0)
        })

        it('should return 404 for non-existent lesson', async () => {
            const response = await authClient.makeRequest('/editor/lessons/999999/content-blocks', {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(404)
        })

        it('should return 403 without auth token', async () => {
            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'GET',
            })

            expect(response.status).toBe(401)
        })
    })

    describe('POST /editor/lessons/:lessonId/content-blocks', () => {
        it('should create a text content block', async () => {
            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    type: 'text',
                    content: { text: 'Hello World' },
                    position: 0
                })
            })

            expect(response.status).toBe(201)
            const data = await response.json()
            expect(data.contentBlock).toBeDefined()
            expect(data.contentBlock.type).toBe('text')
            expect(data.contentBlock.content.text).toBe('Hello World')
            expect(data.contentBlock.position).toBe(0)
            contentBlockId = data.contentBlock.id
        })

        it('should create a code content block', async () => {
            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    type: 'code',
                    content: { code: 'console.log("test")', language: 'javascript' },
                    position: 1
                })
            })

            expect(response.status).toBe(201)
            const data = await response.json()
            expect(data.contentBlock.type).toBe('code')
            expect(data.contentBlock.content.language).toBe('javascript')
        })

        it('should create a test content block', async () => {
            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    type: 'test',
                    content: {
                        question: 'What is 2+2?',
                        questionType: 'multiple-choice',
                        options: [
                            { id: '1', text: '3', isCorrect: false },
                            { id: '2', text: '4', isCorrect: true },
                        ]
                    },
                    position: 2
                })
            })

            expect(response.status).toBe(201)
            const data = await response.json()
            expect(data.contentBlock.type).toBe('test')
            expect(data.contentBlock.content.question).toBe('What is 2+2?')
        })

        it('should return 400 without type', async () => {
            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    content: { text: 'No type' },
                    position: 0
                })
            })

            expect(response.status).toBe(400)
        })
    })

    describe('PATCH /editor/content-blocks/:id', () => {
        it('should update content block content', async () => {
            const response = await authClient.makeRequest(`/editor/content-blocks/${contentBlockId}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    content: { text: 'Updated content' }
                })
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.contentBlock.content.text).toBe('Updated content')
        })

        it('should update content block position', async () => {
            const response = await authClient.makeRequest(`/editor/content-blocks/${contentBlockId}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    position: 5
                })
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.contentBlock.position).toBe(5)
        })

        it('should update content block mediaUrl', async () => {
            const response = await authClient.makeRequest(`/editor/content-blocks/${contentBlockId}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    mediaUrl: 'https://example.com/image.png'
                })
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.contentBlock.mediaUrl).toBe('https://example.com/image.png')
        })

        it('should return 404 for non-existent content block', async () => {
            // Use a valid UUID format that doesn't exist
            const nonExistentUuid = '00000000-0000-0000-0000-000000000000'
            const response = await authClient.makeRequest(`/editor/content-blocks/${nonExistentUuid}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    content: { text: 'Test' }
                })
            })

            expect(response.status).toBe(404)
        })
    })

    describe('PUT /editor/lessons/:lessonId/content-blocks (batch update)', () => {
        it('should batch update existing blocks', async () => {
            // First get current blocks
            const getResponse = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })
            const { contentBlocks } = await getResponse.json()

            // Update all blocks with new positions
            const updatedBlocks = contentBlocks.map((block: any, index: number) => ({
                ...block,
                position: index * 10,
                content: { ...block.content, updated: true }
            }))

            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ blocks: updatedBlocks })
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.contentBlocks).toBeInstanceOf(Array)
            expect(data.contentBlocks.length).toBe(updatedBlocks.length)
        })

        it('should create new blocks with temp IDs', async () => {
            const newBlocks = [
                {
                    id: 'temp-1',
                    type: 'text',
                    content: { text: 'New block 1' },
                    position: 100
                },
                {
                    id: 'temp-2',
                    type: 'image',
                    content: { alt: 'Test image' },
                    mediaUrl: 'https://example.com/new-image.png',
                    position: 101
                }
            ]

            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ blocks: newBlocks })
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.contentBlocks).toBeInstanceOf(Array)
            expect(data.contentBlocks.length).toBe(2)
            // New blocks should have real IDs (not temp-)
            data.contentBlocks.forEach((block: any) => {
                expect(block.id).not.toContain('temp-')
            })
        })

        it('should handle mixed update and create', async () => {
            // Get existing blocks
            const getResponse = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'GET',
                headers: { Authorization: `Bearer ${authToken}` },
            })
            const { contentBlocks } = await getResponse.json()

            // Mix existing and new blocks
            const mixedBlocks = [
                ...contentBlocks.slice(0, 1).map((b: any) => ({ ...b, position: 0 })),
                {
                    id: 'temp-new',
                    type: 'button',
                    content: { text: 'Click me' },
                    position: 1
                }
            ]

            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ blocks: mixedBlocks })
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.contentBlocks.length).toBe(2)
        })

        it('should return 400 without blocks array', async () => {
            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ notBlocks: [] })
            })

            expect(response.status).toBe(400)
        })

        it('should return 404 for non-existent lesson', async () => {
            const response = await authClient.makeRequest('/editor/lessons/999999/content-blocks', {
                method: 'PUT',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ blocks: [] })
            })

            expect(response.status).toBe(404)
        })
    })

    describe('DELETE /editor/content-blocks/:id', () => {
        let blockToDelete: string

        beforeAll(async () => {
            // Create a block to delete
            const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${authToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    type: 'text',
                    content: { text: 'To be deleted' },
                    position: 999
                })
            })
            const data = await response.json()
            blockToDelete = data.contentBlock.id
        })

        it('should delete content block', async () => {
            const response = await authClient.makeRequest(`/editor/content-blocks/${blockToDelete}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(200)
            const data = await response.json()
            expect(data.success).toBe(true)
        })

        it('should return 404 for already deleted block', async () => {
            const response = await authClient.makeRequest(`/editor/content-blocks/${blockToDelete}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${authToken}` },
            })

            expect(response.status).toBe(404)
        })
    })
})

describe('Editor Access Control Tests', () => {
    let studentToken: string
    let studentId: string
    let lessonId: number
    let tenantId: string
    let professionId: number
    let courseId: number
    let sectionId: number

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Clean up any existing test data
        await prisma.lesson.deleteMany({ where: { section: { course: { slug: 'access-control-test-course' } } } })
        await prisma.section.deleteMany({ where: { course: { slug: 'access-control-test-course' } } })
        await prisma.course.deleteMany({ where: { slug: 'access-control-test-course' } })
        await prisma.profession.deleteMany({ where: { slug: 'access-control-test-profession' } })

        // Register student (no admin/teacher role)
        const studentData = createTestUserData({ label: 'editor-student' })
        await authClient.registerUser(studentData)
        const loginRes = await authClient.loginUser({ email: studentData.email, password: studentData.password, type: 'staff' })
        const loginData = await loginRes.json() as AuthResponse
        studentToken = loginData.token!
        studentId = loginData.user!.id

        // Remove admin/teacher roles (keep only student)
        await prisma.staff.update({
            where: { id: studentId },
            data: { roles: [] }
        })

        // Re-login to get token without roles
        const reLoginRes = await authClient.loginUser({ email: studentData.email, password: studentData.password, type: 'staff' })
        const reLoginData = await reLoginRes.json() as AuthResponse
        studentToken = reLoginData.token!

        // Create test data hierarchy for access control tests
        const professionIdVal = Math.floor(Math.random() * 100000) + 500000
        const profession = await prisma.profession.create({
            data: {
                id: professionIdVal,
                tenantId,
                title: 'Access Control Test Profession',
                slug: 'access-control-test-profession',
                description: 'Test',
                position: 1,
            },
        })
        professionId = profession.id

        const courseIdVal = Math.floor(Math.random() * 100000) + 500000
        const course = await prisma.course.create({
            data: {
                id: courseIdVal,
                tenantId,
                title: 'Access Control Test Course',
                slug: 'access-control-test-course',
                description: 'Test',
                professionId: profession.id,
                isActive: true,
                position: 1,
            },
        })
        courseId = course.id

        const sectionIdVal = Math.floor(Math.random() * 100000) + 500000
        const section = await prisma.section.create({
            data: {
                id: sectionIdVal,
                courseId: course.id,
                title: 'Access Control Test Section',
                position: 1,
                isActive: true,
            },
        })
        sectionId = section.id

        const lessonIdVal = Math.floor(Math.random() * 100000) + 500000
        const lesson = await prisma.lesson.create({
            data: {
                id: lessonIdVal,
                sectionId: section.id,
                title: 'Access Control Test Lesson',
                type: 'lesson',
                position: 1,
                isActive: true,
            },
        })
        lessonId = lesson.id

        console.log(`✅ Access control test data created: lessonId=${lessonId}`)
    })

    afterAll(async () => {
        if (lessonId) {
            await prisma.lesson.deleteMany({ where: { id: lessonId } })
        }
        if (sectionId) {
            await prisma.section.deleteMany({ where: { id: sectionId } })
        }
        if (courseId) {
            await prisma.course.deleteMany({ where: { id: courseId } })
        }
        if (professionId) {
            await prisma.profession.deleteMany({ where: { id: professionId } })
        }
        if (studentId) {
            await prisma.staff.deleteMany({ where: { id: studentId } })
        }
    })

    it('should return 403 for user without admin/teacher role', async () => {
        const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
            method: 'GET',
            headers: { Authorization: `Bearer ${studentToken}` },
        })

        expect(response.status).toBe(403)
    })

    it('should return 403 for POST without admin/teacher role', async () => {
        const response = await authClient.makeRequest(`/editor/lessons/${lessonId}/content-blocks`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${studentToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                type: 'text',
                content: { text: 'Unauthorized' },
                position: 0
            })
        })

        expect(response.status).toBe(403)
    })
})
