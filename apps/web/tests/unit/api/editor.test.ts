import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import * as editorApi from '@/app/api/editor';

const originalFetch = global.fetch;
const mockFetch = mock(() => Promise.resolve({
    ok: true,
    json: () => Promise.resolve({})
})) as any;

Object.assign(mockFetch, {
    preconnect: mock(),
    keepalive: mock(),
});

describe('Editor API Unit Tests', () => {
    beforeEach(() => {
        global.fetch = mockFetch;
        mockFetch.mockReset();
    });

    afterEach(() => {
        global.fetch = originalFetch;
    });

    describe('Professions', () => {
        it('getProfessions should fetch professions', async () => {
            const mockResponse = { professions: [{ id: 1, title: 'Test Profession' }] };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.getProfessions();
            expect(result).toEqual(mockResponse.professions as any);
            expect(mockFetch).toHaveBeenCalledTimes(1);
            expect(mockFetch.mock.calls[0][0]).toContain('/editor/professions');
        });

        it('createProfession should post new profession', async () => {
            const newProfession = { title: 'New Profession', slug: 'new-prof', description: 'Desc', position: 1, isActive: true };
            const mockResponse = { profession: { id: 1, ...newProfession } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.createProfession(newProfession);
            expect(result).toEqual(mockResponse.profession as any);
            expect(mockFetch).toHaveBeenCalledTimes(1);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('POST');
            expect(JSON.parse(mockFetch.mock.calls[0]![1]!.body)).toEqual(newProfession);
        });

        it('updateProfession should patch profession', async () => {
            const updates = { title: 'Updated Profession' };
            const mockResponse = { profession: { id: 1, ...updates } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.updateProfession(1, updates);
            expect(result).toEqual(mockResponse.profession as any);
            expect(mockFetch).toHaveBeenCalledTimes(1);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('PATCH');
            expect(mockFetch.mock.calls[0]![0]).toContain('/editor/professions/1');
        });

        it('deleteProfession should delete profession', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({}),
            });

            await editorApi.deleteProfession(1);
            expect(mockFetch).toHaveBeenCalledTimes(1);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('DELETE');
            expect(mockFetch.mock.calls[0]![0]).toContain('/editor/professions/1');
        });
    });

    describe('Courses', () => {
        it('getCourses should fetch courses', async () => {
            const mockResponse = { courses: [{ id: 1, title: 'Test Course' }] };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.getCourses();
            expect(result).toEqual(mockResponse.courses as any);
        });

        it('createCourse should post new course', async () => {
            const newCourse = { title: 'New Course', slug: 'new-course', description: 'Desc', position: 1, isActive: true, professionId: 1, logoUrl: '' };
            const mockResponse = { course: { id: 1, ...newCourse } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.createCourse(newCourse);
            expect(result).toEqual(mockResponse.course as any);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('POST');
        });

        it('updateCourse should patch course', async () => {
            const updates = { title: 'Updated Course' };
            const mockResponse = { course: { id: 1, ...updates } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.updateCourse(1, updates);
            expect(result).toEqual(mockResponse.course as any);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('PATCH');
        });

        it('deleteCourse should delete course', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({}),
            });

            await editorApi.deleteCourse(1);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('DELETE');
        });
    });

    describe('Sections', () => {
        it('getSections should fetch sections', async () => {
            const mockResponse = { sections: [{ id: 1, title: 'Test Section' }] };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.getSections(1);
            expect(result).toEqual(mockResponse.sections as any);
            expect(mockFetch.mock.calls[0][0]).toContain('courseId=1');
        });

        it('createSection should post new section', async () => {
            const newSection = { title: 'New Section', position: 1, isActive: true, courseId: 1 };
            const mockResponse = { section: { id: 1, ...newSection } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.createSection(newSection);
            expect(result).toEqual(mockResponse.section as any);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('POST');
        });

        it('updateSection should patch section', async () => {
            const updates = { title: 'Updated Section' };
            const mockResponse = { section: { id: 1, ...updates } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.updateSection(1, updates);
            expect(result).toEqual(mockResponse.section as any);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('PATCH');
        });

        it('deleteSection should delete section', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({}),
            });

            await editorApi.deleteSection(1);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('DELETE');
        });
    });

    describe('Lessons', () => {
        it('getLessons should fetch lessons', async () => {
            const mockResponse = { lessons: [{ id: 1, title: 'Test Lesson' }] };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.getLessons(1);
            expect(result).toEqual(mockResponse.lessons as any);
            expect(mockFetch.mock.calls[0][0]).toContain('sectionId=1');
        });

        it('createLesson should post new lesson', async () => {
            const newLesson = { title: 'New Lesson', position: 1, isActive: true, sectionId: 1, type: 'lesson' as const, durationSec: 60, videoUrl: '' };
            const mockResponse = { lesson: { id: 1, ...newLesson } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.createLesson(newLesson);
            expect(result).toEqual(mockResponse.lesson as any);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('POST');
        });

        it('updateLesson should patch lesson', async () => {
            const updates = { title: 'Updated Lesson' };
            const mockResponse = { lesson: { id: 1, ...updates } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.updateLesson(1, updates);
            expect(result).toEqual(mockResponse.lesson as any);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('PATCH');
        });

        it('deleteLesson should delete lesson', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({}),
            });

            await editorApi.deleteLesson(1);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('DELETE');
        });
    });

    describe('Content Blocks', () => {
        it('getContentBlocks should fetch content blocks for a lesson', async () => {
            const mockResponse = { contentBlocks: [
                { id: 'block-1', type: 'text', content: { text: 'Hello' }, position: 0 },
                { id: 'block-2', type: 'code', content: { code: 'test', language: 'js' }, position: 1 }
            ]};
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.getContentBlocks(1);
            expect(result).toEqual(mockResponse.contentBlocks as any);
            expect(mockFetch.mock.calls[0][0]).toContain('/editor/lessons/1/content-blocks');
        });

        it('createContentBlock should post new content block', async () => {
            const newBlock = { type: 'text', content: { text: 'New block' }, position: 0 };
            const mockResponse = { contentBlock: { id: 'new-id', ...newBlock } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.createContentBlock(1, newBlock as any);
            expect(result).toEqual(mockResponse.contentBlock as any);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('POST');
            expect(mockFetch.mock.calls[0][0]).toContain('/editor/lessons/1/content-blocks');
        });

        it('updateContentBlock should patch content block', async () => {
            const updates = { content: { text: 'Updated text' } };
            const mockResponse = { contentBlock: { id: 'block-1', ...updates } };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.updateContentBlock('block-1', updates);
            expect(result).toEqual(mockResponse.contentBlock as any);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('PATCH');
            expect(mockFetch.mock.calls[0][0]).toContain('/editor/content-blocks/block-1');
        });

        it('deleteContentBlock should delete content block', async () => {
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => ({}),
            });

            await editorApi.deleteContentBlock('block-1');
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('DELETE');
            expect(mockFetch.mock.calls[0][0]).toContain('/editor/content-blocks/block-1');
        });

        it('saveContentBlocks should batch update content blocks', async () => {
            const blocks = [
                { id: 'block-1', type: 'text', content: { text: 'First' }, position: 0 },
                { id: 'temp-1', type: 'code', content: { code: 'new', language: 'js' }, position: 1 }
            ];
            const mockResponse = { contentBlocks: [
                { id: 'block-1', type: 'text', content: { text: 'First' }, position: 0 },
                { id: 'new-block-id', type: 'code', content: { code: 'new', language: 'js' }, position: 1 }
            ]};
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.saveContentBlocks(1, blocks as any);
            expect(result).toEqual(mockResponse.contentBlocks as any);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('PUT');
            expect(mockFetch.mock.calls[0][0]).toContain('/editor/lessons/1/content-blocks');
            expect(JSON.parse(mockFetch.mock.calls[0]![1]!.body)).toEqual({ blocks });
        });

        it('saveContentBlocks should handle empty blocks array', async () => {
            const mockResponse = { contentBlocks: [] };
            mockFetch.mockResolvedValue({
                ok: true,
                json: async () => mockResponse,
            });

            const result = await editorApi.saveContentBlocks(1, []);
            expect(result).toEqual([]);
            expect(mockFetch.mock.calls[0]![1]!.method).toBe('PUT');
        });
    });

    describe('Lesson Details', () => {
        it('getLessonDetails should fetch lesson and content blocks', async () => {
            const mockLessonResponse = { lesson: { id: 1, title: 'Test Lesson', type: 'lesson' } };
            const mockBlocksResponse = { contentBlocks: [
                { id: 'block-1', type: 'text', content: { text: 'Hello' }, position: 0 }
            ]};
            
            // Mock two sequential fetch calls
            mockFetch
                .mockResolvedValueOnce({
                    ok: true,
                    json: async () => mockLessonResponse,
                })
                .mockResolvedValueOnce({
                    ok: true,
                    json: async () => mockBlocksResponse,
                });

            const result = await editorApi.getLessonDetails(1);
            expect(result.lesson).toEqual(mockLessonResponse.lesson as any);
            expect(result.contentBlocks).toEqual(mockBlocksResponse.contentBlocks as any);
            expect(mockFetch).toHaveBeenCalledTimes(2);
        });
    });

    describe('Error Handling', () => {
        it('should throw error on failed request', async () => {
            mockFetch.mockResolvedValue({
                ok: false,
                json: async () => ({ error: 'Not found' }),
            });

            await expect(editorApi.getContentBlocks(999)).rejects.toThrow('Not found');
        });

        it('should handle network errors', async () => {
            mockFetch.mockRejectedValue(new Error('Network error'));

            await expect(editorApi.getContentBlocks(1)).rejects.toThrow('Network error');
        });

        it('should handle malformed response', async () => {
            mockFetch.mockResolvedValue({
                ok: false,
                json: async () => { throw new Error('Invalid JSON'); },
            });

            await expect(editorApi.getContentBlocks(1)).rejects.toThrow('Request failed');
        });
    });
});
