import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import * as projectsApi from '@/app/api/projects';

const originalFetch = global.fetch;
const mockFetch = mock(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve({})
})) as any;

Object.assign(mockFetch, {
    preconnect: mock(),
    keepalive: mock(),
});

// Mock document.cookie for auth token
const originalDocument = global.document;

describe('Projects API Unit Tests', () => {
    beforeEach(() => {
        global.fetch = mockFetch;
        mockFetch.mockReset();
        // Mock document with cookie
        (global as any).document = {
            cookie: 'auth_token=test-token-123'
        };
    });

    afterEach(() => {
        global.fetch = originalFetch;
        (global as any).document = originalDocument;
    });

    describe('getProjects', () => {
        it('should fetch all projects without courseId', async () => {
            const mockResponse = { projects: [
                { id: 1, title: 'Project 1', courseId: 1, passThreshold: 70, position: 0, isActive: true },
                { id: 2, title: 'Project 2', courseId: 2, passThreshold: 70, position: 0, isActive: true }
            ]};
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await projectsApi.getProjects();
            expect(result).toEqual(mockResponse.projects);
            expect(mockFetch).toHaveBeenCalledTimes(1);
            expect(mockFetch.mock.calls[0][0]).toContain('/curriculum/projects');
            expect(mockFetch.mock.calls[0][0]).not.toContain('/course/');
        });

        it('should fetch projects filtered by courseId', async () => {
            const mockResponse = { projects: [
                { id: 1, title: 'Project 1', courseId: 5, passThreshold: 70, position: 0, isActive: true }
            ]};
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await projectsApi.getProjects(5);
            expect(result).toEqual(mockResponse.projects);
            expect(mockFetch.mock.calls[0][0]).toContain('/curriculum/projects/course/5');
        });

        it('should return empty array when projects is undefined', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({}),
            });

            const result = await projectsApi.getProjects();
            expect(result).toEqual([]);
        });

        it('should use credentials include for auth via proxy', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({ projects: [] }),
            });

            await projectsApi.getProjects();
            const options = mockFetch.mock.calls[0][1];
            expect(options.credentials).toBe('include');
        });
    });

    describe('getProject', () => {
        it('should fetch single project by id', async () => {
            const mockProject = { id: 1, title: 'Test Project', courseId: 1, passThreshold: 70, position: 0, isActive: true };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({ project: mockProject }),
            });

            const result = await projectsApi.getProject(1);
            expect(result).toEqual(mockProject);
            expect(mockFetch.mock.calls[0][0]).toContain('/curriculum/projects/1');
        });

        it('should return null when project is not found', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({}),
            });

            const result = await projectsApi.getProject(999);
            expect(result).toBeNull();
        });

        it('should return null on error', async () => {
            mockFetch.mockResolvedValue({
                ok: false,
                status: 404,
                json: async () => ({ message: 'Not found' }),
            });

            // Suppress expected console.error from getProject error handler
            const origError = console.error;
            console.error = mock(() => {});
            const result = await projectsApi.getProject(999);
            console.error = origError;
            expect(result).toBeNull();
        });
    });

    describe('createProject', () => {
        it('should post new project with all fields', async () => {
            const newProject = {
                courseId: 1,
                title: 'New Project',
                description: 'Project description',
                passThreshold: 80,
                position: 1,
                isActive: true,
                criterias: [{ category: 'Category 1', criteria: [] }]
            };
            const mockResponse = { project: { id: 1, ...newProject } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await projectsApi.createProject(newProject as any);
            expect(result).toEqual(mockResponse.project);
            expect(mockFetch.mock.calls[0][1].method).toBe('POST');
            expect(mockFetch.mock.calls[0][0]).toContain('/curriculum/projects');
            expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual(newProject);
        });

        it('should include courseId in request body', async () => {
            const newProject = { courseId: 5, title: 'Test' };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({ project: { id: 1, ...newProject } }),
            });

            await projectsApi.createProject(newProject as any);
            const body = JSON.parse(mockFetch.mock.calls[0][1].body);
            expect(body.courseId).toBe(5);
        });

        it('should throw error on failed request', async () => {
            mockFetch.mockResolvedValue({
                ok: false,
                json: async () => ({ message: 'Course not found' }),
            });

            await expect(projectsApi.createProject({ courseId: 999, title: 'Test' } as any))
                .rejects.toThrow('Course not found');
        });
    });

    describe('updateProject', () => {
        it('should patch project with updates', async () => {
            const updates = { title: 'Updated Title', passThreshold: 90 };
            const mockResponse = { project: { id: 1, courseId: 1, position: 0, isActive: true, ...updates } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await projectsApi.updateProject(1, updates);
            expect(result).toEqual(mockResponse.project);
            expect(mockFetch.mock.calls[0][1].method).toBe('PATCH');
            expect(mockFetch.mock.calls[0][0]).toContain('/curriculum/projects/1');
        });

        it('should not include courseId in update request', async () => {
            const updates = { title: 'Updated' };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({ project: { id: 1, ...updates } }),
            });

            await projectsApi.updateProject(1, updates);
            const body = JSON.parse(mockFetch.mock.calls[0][1].body);
            expect(body).not.toHaveProperty('courseId');
        });

        it('should update criterias correctly', async () => {
            const updates = {
                criterias: [
                    { category: 'Updated Category', criteria: [{ id: 'c-1', text: 'Test criteria' }] }
                ]
            };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({ project: { id: 1, ...updates } }),
            });

            await projectsApi.updateProject(1, updates as any);
            const body = JSON.parse(mockFetch.mock.calls[0][1].body);
            expect(body.criterias).toEqual(updates.criterias);
        });
    });

    describe('deleteProject', () => {
        it('should send DELETE request', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({ success: true }),
            });

            await projectsApi.deleteProject(1);
            expect(mockFetch.mock.calls[0][1].method).toBe('DELETE');
            expect(mockFetch.mock.calls[0][0]).toContain('/curriculum/projects/1');
        });

        it('should throw error on failed delete', async () => {
            mockFetch.mockResolvedValue({
                ok: false,
                json: async () => ({ error: 'Forbidden' }),
            });

            await expect(projectsApi.deleteProject(1)).rejects.toThrow('Forbidden');
        });
    });

    describe('Authentication', () => {
        it('should use proxy URL and credentials include (cookie-based auth)', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({ projects: [] }),
            });

            await projectsApi.getProjects();
            const options = mockFetch.mock.calls[0][1];
            // Auth is handled via httpOnly cookies through the proxy
            expect(options.credentials).toBe('include');
        });

        it('should include Content-Type header', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({ projects: [] }),
            });

            await projectsApi.getProjects();
            const headers = mockFetch.mock.calls[0][1].headers;
            expect(headers['Content-Type']).toBe('application/json');
        });
    });

    describe('Error Handling', () => {
        it('should throw error with message from response', async () => {
            mockFetch.mockResolvedValue({
                ok: false,
                json: async () => ({ message: 'Custom error message' }),
            });

            await expect(projectsApi.createProject({ courseId: 1, title: 'Test' } as any))
                .rejects.toThrow('Custom error message');
        });

        it('should throw error with error field from response', async () => {
            mockFetch.mockResolvedValue({
                ok: false,
                json: async () => ({ error: 'Error from error field' }),
            });

            await expect(projectsApi.createProject({ courseId: 1, title: 'Test' } as any))
                .rejects.toThrow('Error from error field');
        });

        it('should throw fallback error when response parsing fails', async () => {
            mockFetch.mockResolvedValue({
                ok: false,
                json: async () => { throw new Error('Invalid JSON'); },
            });

            await expect(projectsApi.createProject({ courseId: 1, title: 'Test' } as any))
                .rejects.toThrow('Request failed');
        });

        it('should handle network errors', async () => {
            mockFetch.mockRejectedValue(new Error('Network error'));

            await expect(projectsApi.getProjects()).rejects.toThrow('Network error');
        });
    });
});
