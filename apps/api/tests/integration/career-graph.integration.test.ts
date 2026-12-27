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

    const result = startTestServer(app, 5010)
    baseUrl = result.baseUrl
    server = result.server

    authClient = createAuthClient(baseUrl)
})

afterAll(async () => {
    if (server) {
        server.stop()
    }
})

describe('Career Graph API - Lesson Relationships', () => {
    let adminToken: string
    let adminId: string
    let tenantId: string
    let professionId: number
    let courseId: number
    let sectionId: number
    let lesson1Id: number
    let lesson2Id: number
    let lesson3Id: number

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Create admin user
        const adminData = createTestUserData({ label: 'career-graph-admin' })
        const registerRes = await authClient.registerUser(adminData)
        const registerData = await registerRes.json() as AuthResponse
        adminId = registerData.user!.id

        // Set admin role BEFORE login so the JWT contains the roles
        await prisma.staff.update({
            where: { id: adminId },
            data: { roles: ['admin', 'teacher'] }
        })

        // Now login to get token with correct roles
        const loginRes = await authClient.loginUser({ email: adminData.email, password: adminData.password, type: 'staff' })
        const loginData = await loginRes.json() as AuthResponse
        adminToken = loginData.token!

        // Create test profession
        const professionIdVal = Math.floor(Math.random() * 100000) + 500000
        const profession = await prisma.profession.create({
            data: {
                id: professionIdVal,
                tenantId,
                title: 'Career Graph Test Profession',
                slug: `career-graph-test-${Date.now()}`,
                description: 'Test Description',
                position: 1,
            },
        })
        professionId = profession.id

        // Create test course
        const courseIdVal = Math.floor(Math.random() * 100000) + 500000
        const course = await prisma.course.create({
            data: {
                id: courseIdVal,
                tenantId,
                title: 'Career Graph Test Course',
                slug: `career-graph-course-${Date.now()}`,
                description: 'Test Description',
                professionId: profession.id,
                isActive: true,
                position: 1,
            },
        })
        courseId = course.id

        // Create test section
        const sectionIdVal = Math.floor(Math.random() * 100000) + 500000
        const section = await prisma.section.create({
            data: {
                id: sectionIdVal,
                courseId: course.id,
                title: 'Career Graph Test Section',
                position: 1,
                isActive: true,
            },
        })
        sectionId = section.id

        // Create test lessons
        const baseId = Math.floor(Math.random() * 100000) + 500000
        const lesson1 = await prisma.lesson.create({
            data: {
                id: baseId,
                sectionId: section.id,
                title: 'Test Lesson 1',
                type: 'lesson',
                position: 1,
                isActive: true,
            },
        })
        lesson1Id = lesson1.id

        const lesson2 = await prisma.lesson.create({
            data: {
                id: baseId + 1,
                sectionId: section.id,
                title: 'Test Lesson 2',
                type: 'lesson',
                position: 2,
                isActive: true,
            },
        })
        lesson2Id = lesson2.id

        const lesson3 = await prisma.lesson.create({
            data: {
                id: baseId + 2,
                sectionId: section.id,
                title: 'Test Lesson 3',
                type: 'lesson',
                position: 3,
                isActive: true,
            },
        })
        lesson3Id = lesson3.id
    })

    afterAll(async () => {
        // Clean up in reverse order of creation
        await prisma.lessonRelationship.deleteMany({
            where: {
                OR: [
                    { sourceLessonId: { in: [lesson1Id, lesson2Id, lesson3Id] } },
                    { targetLessonId: { in: [lesson1Id, lesson2Id, lesson3Id] } },
                ]
            }
        })
        await prisma.careerPathNode.deleteMany({ where: { professionId } })
        await prisma.lesson.deleteMany({ where: { sectionId } })
        await prisma.section.deleteMany({ where: { courseId } })
        await prisma.course.deleteMany({ where: { id: courseId } })
        await prisma.profession.deleteMany({ where: { id: professionId } })
        await prisma.staff.deleteMany({ where: { id: adminId } })
    })

    it('POST /curriculum/career-graph/lesson-relationships creates a relationship', async () => {
        const response = await authClient.makeRequest('/curriculum/career-graph/lesson-relationships', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                sourceLessonId: lesson1Id,
                targetLessonId: lesson2Id,
                relationshipType: 'next'
            })
        })

        expect(response.status).toBe(201)
        const data = await response.json()
        expect(data.relationship).toBeDefined()
        expect(data.relationship.sourceLessonId).toBe(lesson1Id)
        expect(data.relationship.targetLessonId).toBe(lesson2Id)
        expect(data.relationship.relationshipType).toBe('next')
    })

    it('POST /curriculum/career-graph/lesson-relationships rejects self-referencing relationship', async () => {
        const response = await authClient.makeRequest('/curriculum/career-graph/lesson-relationships', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                sourceLessonId: lesson1Id,
                targetLessonId: lesson1Id,
                relationshipType: 'next'
            })
        })

        expect(response.status).toBe(400)
        const data = await response.json()
        expect(data.error).toContain('same lesson')
    })

    it('POST /curriculum/career-graph/lesson-relationships rejects invalid relationship type', async () => {
        const response = await authClient.makeRequest('/curriculum/career-graph/lesson-relationships', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                sourceLessonId: lesson1Id,
                targetLessonId: lesson2Id,
                relationshipType: 'invalid'
            })
        })

        expect(response.status).toBe(400)
        const data = await response.json()
        expect(data.error).toContain('Invalid relationship type')
    })

    it('POST /curriculum/career-graph/lesson-relationships/batch creates multiple relationships', async () => {
        const response = await authClient.makeRequest('/curriculum/career-graph/lesson-relationships/batch', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                relationships: [
                    { sourceLessonId: lesson2Id, targetLessonId: lesson3Id, relationshipType: 'next' },
                    { sourceLessonId: lesson1Id, targetLessonId: lesson3Id, relationshipType: 'branch' },
                ]
            })
        })

        expect(response.status).toBe(201)
        const data = await response.json()
        expect(data.created).toBeGreaterThanOrEqual(1)
    })

    it('DELETE /curriculum/career-graph/lesson-relationships deletes a relationship', async () => {
        // First create a relationship to delete
        await prisma.lessonRelationship.upsert({
            where: {
                sourceLessonId_targetLessonId_relationshipType: {
                    sourceLessonId: lesson1Id,
                    targetLessonId: lesson2Id,
                    relationshipType: 'optional'
                }
            },
            create: {
                sourceLessonId: lesson1Id,
                targetLessonId: lesson2Id,
                relationshipType: 'optional'
            },
            update: {}
        })

        const response = await authClient.makeRequest('/curriculum/career-graph/lesson-relationships', {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                sourceLessonId: lesson1Id,
                targetLessonId: lesson2Id,
                relationshipType: 'optional'
            })
        })

        expect(response.status).toBe(200)
        const data = await response.json()
        expect(data.message).toBe('Relationship deleted')
    })
})

describe('Career Graph API - Node Management', () => {
    let adminToken: string
    let adminId: string
    let tenantId: string
    let professionId: number
    let courseId: number
    let sectionId: number
    let lessonId: number
    let nodeId: number

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Create admin user
        const adminData = createTestUserData({ label: 'career-node-admin' })
        const registerRes = await authClient.registerUser(adminData)
        const registerData = await registerRes.json() as AuthResponse
        adminId = registerData.user!.id

        // Set admin role BEFORE login so the JWT contains the roles
        await prisma.staff.update({
            where: { id: adminId },
            data: { roles: ['admin', 'teacher'] }
        })

        // Now login to get token with correct roles
        const loginRes = await authClient.loginUser({ email: adminData.email, password: adminData.password, type: 'staff' })
        const loginData = await loginRes.json() as AuthResponse
        adminToken = loginData.token!

        // Create test profession
        const professionIdVal = Math.floor(Math.random() * 100000) + 600000
        const profession = await prisma.profession.create({
            data: {
                id: professionIdVal,
                tenantId,
                title: 'Node Test Profession',
                slug: `node-test-${Date.now()}`,
                description: 'Test Description',
                position: 1,
            },
        })
        professionId = profession.id

        // Create test course
        const courseIdVal = Math.floor(Math.random() * 100000) + 600000
        const course = await prisma.course.create({
            data: {
                id: courseIdVal,
                tenantId,
                title: 'Node Test Course',
                slug: `node-course-${Date.now()}`,
                description: 'Test Description',
                professionId: profession.id,
                isActive: true,
                position: 1,
            },
        })
        courseId = course.id

        // Create test section
        const sectionIdVal = Math.floor(Math.random() * 100000) + 600000
        const section = await prisma.section.create({
            data: {
                id: sectionIdVal,
                courseId: course.id,
                title: 'Node Test Section',
                position: 1,
                isActive: true,
            },
        })
        sectionId = section.id

        // Create test lesson
        const lessonIdVal = Math.floor(Math.random() * 100000) + 600000
        const lesson = await prisma.lesson.create({
            data: {
                id: lessonIdVal,
                sectionId: section.id,
                title: 'Node Test Lesson',
                type: 'lesson',
                position: 1,
                isActive: true,
            },
        })
        lessonId = lesson.id
    })

    afterAll(async () => {
        // Clean up
        await prisma.lessonRelationship.deleteMany({
            where: {
                OR: [
                    { sourceLessonId: lessonId },
                    { targetLessonId: lessonId },
                ]
            }
        })
        await prisma.careerPathNode.deleteMany({ where: { professionId } })
        await prisma.lesson.deleteMany({ where: { sectionId } })
        await prisma.section.deleteMany({ where: { courseId } })
        await prisma.course.deleteMany({ where: { id: courseId } })
        await prisma.profession.deleteMany({ where: { id: professionId } })
        await prisma.staff.deleteMany({ where: { id: adminId } })
    })

    it('POST /curriculum/career-graph/professions/:id/nodes adds a node to the graph', async () => {
        const response = await authClient.makeRequest(`/curriculum/career-graph/professions/${professionId}/nodes`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                lessonId,
                xPosition: 200,
                yPosition: 300
            })
        })

        expect(response.status).toBe(201)
        const data = await response.json()
        expect(data.node).toBeDefined()
        expect(data.node.lessonId).toBe(lessonId)
        expect(data.node.xPosition).toBe(200)
        expect(data.node.yPosition).toBe(300)
        nodeId = data.node.id
    })

    it('POST /curriculum/career-graph/professions/:id/nodes rejects duplicate node', async () => {
        const response = await authClient.makeRequest(`/curriculum/career-graph/professions/${professionId}/nodes`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                lessonId,
                xPosition: 100,
                yPosition: 100
            })
        })

        expect(response.status).toBe(409)
        const data = await response.json()
        expect(data.error).toContain('already exists')
    })

    it('PATCH /curriculum/career-graph/nodes/:id updates node position', async () => {
        const response = await authClient.makeRequest(`/curriculum/career-graph/nodes/${nodeId}`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                xPosition: 500,
                yPosition: 600
            })
        })

        expect(response.status).toBe(200)
        const data = await response.json()
        expect(data.node.xPosition).toBe(500)
        expect(data.node.yPosition).toBe(600)
    })

    it('PATCH /curriculum/career-graph/professions/:id/nodes batch updates positions', async () => {
        const response = await authClient.makeRequest(`/curriculum/career-graph/professions/${professionId}/nodes`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                nodes: [
                    { id: nodeId, xPosition: 700, yPosition: 800 }
                ]
            })
        })

        expect(response.status).toBe(200)
        const data = await response.json()
        expect(data.updated).toBe(1)

        // Verify update
        const node = await prisma.careerPathNode.findUnique({ where: { id: nodeId } })
        expect(node?.xPosition).toBe(700)
        expect(node?.yPosition).toBe(800)
    })

    it('DELETE /curriculum/career-graph/nodes/:id deletes node with relationships atomically', async () => {
        // Create a second lesson and node to test relationship cleanup
        const lesson2Id = Math.floor(Math.random() * 100000) + 700000
        await prisma.lesson.create({
            data: {
                id: lesson2Id,
                sectionId,
                title: 'Node Test Lesson 2',
                type: 'lesson',
                position: 2,
                isActive: true,
            },
        })

        const node2 = await prisma.careerPathNode.create({
            data: {
                professionId,
                lessonId: lesson2Id,
                xPosition: 100,
                yPosition: 100,
            }
        })

        // Create a relationship between the nodes
        await prisma.lessonRelationship.create({
            data: {
                sourceLessonId: lessonId,
                targetLessonId: lesson2Id,
                relationshipType: 'next'
            }
        })

        // Delete the second node
        const response = await authClient.makeRequest(`/curriculum/career-graph/nodes/${node2.id}`, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${adminToken}`,
            }
        })

        expect(response.status).toBe(200)
        const data = await response.json()
        expect(data.message).toBe('Node deleted')

        // Verify node is deleted
        const deletedNode = await prisma.careerPathNode.findUnique({ where: { id: node2.id } })
        expect(deletedNode).toBeNull()

        // Verify relationship is also deleted (atomic transaction)
        const deletedRelationship = await prisma.lessonRelationship.findFirst({
            where: {
                OR: [
                    { sourceLessonId: lesson2Id },
                    { targetLessonId: lesson2Id }
                ]
            }
        })
        expect(deletedRelationship).toBeNull()

        // Clean up the extra lesson
        await prisma.lesson.deleteMany({ where: { id: lesson2Id } })
    })
})

describe('Career Graph API - Authorization', () => {
    let studentToken: string
    let studentId: string
    let tenantId: string
    let professionId: number

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Create student user (not admin/teacher)
        const studentData = createTestUserData({ label: 'career-graph-student' })
        const registerRes = await authClient.registerUser(studentData)
        const registerData = await registerRes.json() as AuthResponse
        studentId = registerData.user!.id

        // Clear roles BEFORE login so the JWT doesn't contain admin/teacher
        await prisma.staff.update({
            where: { id: studentId },
            data: { roles: [] }
        })

        // Now login to get token with empty roles
        const loginRes = await authClient.loginUser({ email: studentData.email, password: studentData.password, type: 'staff' })
        const loginData = await loginRes.json() as AuthResponse
        studentToken = loginData.token!

        // Create test profession
        const professionIdVal = Math.floor(Math.random() * 100000) + 800000
        const profession = await prisma.profession.create({
            data: {
                id: professionIdVal,
                tenantId,
                title: 'Auth Test Profession',
                slug: `auth-test-${Date.now()}`,
                description: 'Test Description',
                position: 1,
            },
        })
        professionId = profession.id
    })

    afterAll(async () => {
        await prisma.careerPathNode.deleteMany({ where: { professionId } })
        await prisma.profession.deleteMany({ where: { id: professionId } })
        await prisma.staff.deleteMany({ where: { id: studentId } })
    })

    it('POST /curriculum/career-graph/lesson-relationships returns 403 for non-admin', async () => {
        const response = await authClient.makeRequest('/curriculum/career-graph/lesson-relationships', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${studentToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                sourceLessonId: 1,
                targetLessonId: 2,
                relationshipType: 'next'
            })
        })

        expect(response.status).toBe(403)
    })

    it('POST /curriculum/career-graph/professions/:id/nodes returns 403 for non-admin', async () => {
        const response = await authClient.makeRequest(`/curriculum/career-graph/professions/${professionId}/nodes`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${studentToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                lessonId: 1,
                xPosition: 100,
                yPosition: 100
            })
        })

        expect(response.status).toBe(403)
    })

    it('DELETE /curriculum/career-graph/lesson-relationships returns 403 for non-admin', async () => {
        const response = await authClient.makeRequest('/curriculum/career-graph/lesson-relationships', {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${studentToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                sourceLessonId: 1,
                targetLessonId: 2,
                relationshipType: 'next'
            })
        })

        expect(response.status).toBe(403)
    })
})
