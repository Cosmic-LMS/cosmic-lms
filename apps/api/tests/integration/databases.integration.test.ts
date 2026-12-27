import { loadEnvFileForIntegration, checkDatabaseEnvironment, verifyDatabaseConnection, createTestApp, startTestServer, cleanupTestData } from './setup'
import { describe, it, expect, beforeAll, afterAll } from 'bun:test'
import { prisma } from '../../src/lib/prisma.js'
import authRoutes from '../../src/routes/auth'
import databasesRoutes from '../../src/routes/databases.js'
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
        { path: '/databases', handler: databasesRoutes }
    ])

    const result = startTestServer(app, 5006)
    baseUrl = result.baseUrl
    server = result.server

    authClient = createAuthClient(baseUrl)
})

afterAll(async () => {
    if (server) {
        server.stop()
    }
})

describe('External Databases API Integration Tests', () => {
    let authToken: string
    let userId: string
    let tenantId: string
    let databaseId: string

    beforeAll(async () => {
        // Get default tenant
        const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
        if (!tenant) throw new Error('Default tenant not found')
        tenantId = tenant.id

        // Clean up any existing test databases
        await prisma.externalDatabase.deleteMany({
            where: {
                slug: { startsWith: 'test-db' }
            }
        })

        // Register admin user and get token
        const userData = createTestUserData({ label: 'db-admin' })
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
    })

    describe('Database URL Parsing', () => {
        it('should parse a valid PostgreSQL URL', async () => {
            const res = await fetch(`${baseUrl}/databases/parse-url`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${authToken}`
                },
                body: JSON.stringify({
                    url: 'postgresql://myuser:mypass@db.example.com:5432/mydb?sslmode=require'
                })
            })

            expect(res.status).toBe(200)
            const data = await res.json() as any
            expect(data.host).toBe('db.example.com')
            expect(data.port).toBe(5432)
            expect(data.databaseName).toBe('mydb')
            expect(data.username).toBe('myuser')
            expect(data.password).toBe('mypass')
            expect(data.sslMode).toBe('require')
        })

        it('should handle URL with default port', async () => {
            const res = await fetch(`${baseUrl}/databases/parse-url`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${authToken}`
                },
                body: JSON.stringify({
                    url: 'postgres://user:pass@localhost/testdb'
                })
            })

            expect(res.status).toBe(200)
            const data = await res.json() as any
            expect(data.port).toBe(5432)
        })

        it('should reject invalid URL', async () => {
            const res = await fetch(`${baseUrl}/databases/parse-url`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${authToken}`
                },
                body: JSON.stringify({
                    url: 'mysql://user:pass@localhost/testdb'
                })
            })

            expect(res.status).toBe(400)
        })
    })

    describe('CRUD Operations', () => {
        it('should create a new external database', async () => {
            const res = await fetch(`${baseUrl}/databases`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${authToken}`
                },
                body: JSON.stringify({
                    name: 'Test Database',
                    host: 'localhost',
                    port: 5432,
                    databaseName: 'test_db',
                    username: 'test_user',
                    password: 'test_password',
                    sslMode: 'prefer',
                    maxQueryTime: 5000,
                    maxRows: 100
                })
            })

            expect(res.status).toBe(201)
            const data = await res.json() as any
            expect(data.database).toBeDefined()
            expect(data.database.name).toBe('Test Database')
            expect(data.database.slug).toBe('test-database')
            expect(data.database.host).toBe('localhost')
            databaseId = data.database.id
        })

        it('should list external databases', async () => {
            const res = await fetch(`${baseUrl}/databases`, {
                headers: {
                    'Authorization': `Bearer ${authToken}`
                }
            })

            expect(res.status).toBe(200)
            const data = await res.json() as any
            expect(data.databases).toBeDefined()
            expect(Array.isArray(data.databases)).toBe(true)
            expect(data.databases.length).toBeGreaterThan(0)
        })

        it('should get database by ID', async () => {
            const res = await fetch(`${baseUrl}/databases/${databaseId}`, {
                headers: {
                    'Authorization': `Bearer ${authToken}`
                }
            })

            expect(res.status).toBe(200)
            const data = await res.json() as any
            expect(data.database).toBeDefined()
            expect(data.database.id).toBe(databaseId)
        })

        it('should update external database', async () => {
            const res = await fetch(`${baseUrl}/databases/${databaseId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${authToken}`
                },
                body: JSON.stringify({
                    description: 'Updated description',
                    maxRows: 200
                })
            })

            expect(res.status).toBe(200)
            const data = await res.json() as any
            expect(data.database.description).toBe('Updated description')
            expect(data.database.maxRows).toBe(200)
        })

        it('should delete external database', async () => {
            const res = await fetch(`${baseUrl}/databases/${databaseId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${authToken}`
                }
            })

            expect(res.status).toBe(200)
            const data = await res.json() as any
            expect(data.success).toBe(true)
        })

        it('should return 404 for deleted database', async () => {
            const res = await fetch(`${baseUrl}/databases/${databaseId}`, {
                headers: {
                    'Authorization': `Bearer ${authToken}`
                }
            })

            expect(res.status).toBe(404)
        })
    })

    describe('Authorization', () => {
        let studentToken: string

        beforeAll(async () => {
            // Create a student user
            const studentData = createTestUserData({ label: 'db-student' })
            await authClient.registerUser({ ...studentData, type: 'student' } as any)
            const loginRes = await authClient.loginUser({ email: studentData.email, password: studentData.password, type: 'student' })
            const loginData = await loginRes.json() as AuthResponse
            studentToken = loginData.token!
        })

        it('should deny database creation for students', async () => {
            const res = await fetch(`${baseUrl}/databases`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${studentToken}`
                },
                body: JSON.stringify({
                    name: 'Unauthorized DB',
                    host: 'localhost',
                    port: 5432,
                    databaseName: 'test',
                    username: 'test',
                    password: 'test'
                })
            })

            expect(res.status).toBe(403)
        })

        it('should deny access without token', async () => {
            const res = await fetch(`${baseUrl}/databases`, {
                method: 'GET'
            })

            expect(res.status).toBe(401)
        })
    })
})
