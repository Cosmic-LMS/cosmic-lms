import { authFetch } from '@/lib/auth-fetch'
import { Course, Section, Lesson, Profession, ContentBlock, GlossaryTerm } from '@/app/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

async function fetchWithAuth(url: string, options: RequestInit = {}) {
  const response = await authFetch(url, options);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || 'Request failed');
  }

  return response.json();
}

// ============ PROFESSIONS ============

export async function getProfessions(): Promise<Profession[]> {
  const data = await fetchWithAuth(`${API_URL}/editor/professions`);
  return data.professions || [];
}

export async function createProfession(profession: Omit<Profession, 'id'>): Promise<Profession> {
  const data = await fetchWithAuth(`${API_URL}/editor/professions`, {
    method: 'POST',
    body: JSON.stringify(profession),
  });
  return data.profession;
}

export async function updateProfession(id: number, profession: Partial<Profession>): Promise<Profession> {
  const data = await fetchWithAuth(`${API_URL}/editor/professions/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(profession),
  });
  return data.profession;
}

export async function deleteProfession(id: number, cascade: boolean = false): Promise<DeleteResult> {
  const url = cascade
    ? `${API_URL}/editor/professions/${id}?cascade=true`
    : `${API_URL}/editor/professions/${id}`;

  const response = await authFetch(url, { method: 'DELETE' });
  const data = await response.json().catch(() => ({ error: 'Request failed' }));

  if (!response.ok) {
    return data as DeleteResult;
  }

  return data;
}

// ============ COURSES ============

export async function getCourses(professionId?: number): Promise<Course[]> {
  const query = professionId ? `?professionId=${professionId}` : '';
  const data = await fetchWithAuth(`${API_URL}/editor/courses${query}`);
  return data.courses || [];
}

export async function createCourse(course: Omit<Course, 'id'>): Promise<Course> {
  const data = await fetchWithAuth(`${API_URL}/editor/courses`, {
    method: 'POST',
    body: JSON.stringify(course),
  });
  return data.course;
}

export async function updateCourse(id: number, course: Partial<Course>): Promise<Course> {
  const data = await fetchWithAuth(`${API_URL}/editor/courses/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(course),
  });
  return data.course;
}

export interface DeleteResult {
  success?: boolean;
  error?: string;
  coursesCount?: number;
  sectionsCount?: number;
  lessonsCount?: number;
  requiresCascade?: boolean;
}

export async function deleteCourse(id: number, cascade: boolean = false): Promise<DeleteResult> {
  const url = cascade
    ? `${API_URL}/editor/courses/${id}?cascade=true`
    : `${API_URL}/editor/courses/${id}`;

  const response = await authFetch(url, { method: 'DELETE' });
  const data = await response.json().catch(() => ({ error: 'Request failed' }));

  if (!response.ok) {
    // Return the full error response with cascade info
    return data as DeleteResult;
  }

  return data;
}

// ============ SECTIONS ============

export async function getSections(courseId: number): Promise<Section[]> {
  const data = await fetchWithAuth(`${API_URL}/editor/sections?courseId=${courseId}`);
  return data.sections || [];
}

export async function createSection(section: Omit<Section, 'id'>): Promise<Section> {
  const data = await fetchWithAuth(`${API_URL}/editor/sections`, {
    method: 'POST',
    body: JSON.stringify(section),
  });
  return data.section;
}

export async function updateSection(id: number, section: Partial<Section>): Promise<Section> {
  const data = await fetchWithAuth(`${API_URL}/editor/sections/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(section),
  });
  return data.section;
}

export async function deleteSection(id: number, cascade: boolean = false): Promise<DeleteResult> {
  const url = cascade
    ? `${API_URL}/editor/sections/${id}?cascade=true`
    : `${API_URL}/editor/sections/${id}`;

  const response = await authFetch(url, { method: 'DELETE' });
  const data = await response.json().catch(() => ({ error: 'Request failed' }));

  if (!response.ok) {
    // Return the full error response with cascade info
    return data as DeleteResult;
  }

  return data;
}

// ============ LESSONS ============

export async function getLessons(sectionId: number): Promise<Lesson[]> {
  const data = await fetchWithAuth(`${API_URL}/editor/lessons?sectionId=${sectionId}`);
  return data.lessons || [];
}

export async function createLesson(lesson: Omit<Lesson, 'id'>, options?: { skipRebuild?: boolean }): Promise<Lesson> {
  const params = options?.skipRebuild ? '?skipRebuild=true' : '';
  const data = await fetchWithAuth(`${API_URL}/editor/lessons${params}`, {
    method: 'POST',
    body: JSON.stringify(lesson),
  });
  return data.lesson;
}

export async function updateLesson(id: number, lesson: Partial<Lesson>, options?: { skipRebuild?: boolean }): Promise<Lesson> {
  const params = options?.skipRebuild ? '?skipRebuild=true' : '';
  const data = await fetchWithAuth(`${API_URL}/editor/lessons/${id}${params}`, {
    method: 'PATCH',
    body: JSON.stringify(lesson),
  });
  return data.lesson;
}

export async function deleteLesson(id: number): Promise<void> {
  await fetchWithAuth(`${API_URL}/editor/lessons/${id}`, {
    method: 'DELETE',
  });
}

// ============ CONTENT BLOCKS ============

export async function getContentBlocks(lessonId: number): Promise<ContentBlock[]> {
  const data = await fetchWithAuth(`${API_URL}/editor/lessons/${lessonId}/content-blocks`);
  return data.contentBlocks || [];
}

export async function createContentBlock(lessonId: number, block: Omit<ContentBlock, 'id'>): Promise<ContentBlock> {
  const data = await fetchWithAuth(`${API_URL}/editor/lessons/${lessonId}/content-blocks`, {
    method: 'POST',
    body: JSON.stringify(block),
  });
  return data.contentBlock;
}

export async function updateContentBlock(id: string, block: Partial<ContentBlock>): Promise<ContentBlock> {
  const data = await fetchWithAuth(`${API_URL}/editor/content-blocks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(block),
  });
  return data.contentBlock;
}

export async function deleteContentBlock(id: string): Promise<void> {
  await fetchWithAuth(`${API_URL}/editor/content-blocks/${id}`, {
    method: 'DELETE',
  });
}

export async function saveContentBlocks(lessonId: number, blocks: ContentBlock[]): Promise<ContentBlock[]> {
  const data = await fetchWithAuth(`${API_URL}/editor/lessons/${lessonId}/content-blocks`, {
    method: 'PUT',
    body: JSON.stringify({ blocks }),
  });
  return data.contentBlocks || [];
}

// ============ SHARED BLOCKS ============

export interface SharedBlockInfo {
  id: string;
  type: string;
  content: any;
  mediaUrl?: string;
  sharing: { name: string };
  createdAt: string;
  lessonTitle: string | null;
  courseTitle: string | null;
  refCount: number;
}

export async function getSharedBlocks(type?: string): Promise<SharedBlockInfo[]> {
  const params = type ? `?type=${encodeURIComponent(type)}` : '';
  const data = await fetchWithAuth(`${API_URL}/editor/shared-blocks${params}`);
  return data.sharedBlocks || [];
}

export async function makeBlockShared(blockId: string, name: string): Promise<ContentBlock> {
  const data = await fetchWithAuth(`${API_URL}/editor/shared-blocks/from-block/${blockId}`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
  return data.contentBlock;
}

export async function updateSharedBlock(id: string, data: { content?: any; mediaUrl?: string; type?: string; name?: string }): Promise<ContentBlock> {
  const result = await fetchWithAuth(`${API_URL}/editor/shared-blocks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
  return result.contentBlock;
}

export async function unshareBlock(id: string): Promise<void> {
  await fetchWithAuth(`${API_URL}/editor/shared-blocks/${id}/unshare`, {
    method: 'POST',
  });
}

export async function detachBlock(sharedId: string, blockId: string): Promise<void> {
  await fetchWithAuth(`${API_URL}/editor/shared-blocks/${sharedId}/detach/${blockId}`, {
    method: 'POST',
  });
}

// ============ LESSON DETAILS ============

export interface LessonDetails {
  lesson: Lesson;
  contentBlocks: ContentBlock[];
}

export async function getLessonDetails(lessonId: number): Promise<LessonDetails> {
  const [lessonData, blocksData] = await Promise.all([
    fetchWithAuth(`${API_URL}/curriculum/lessons/${lessonId}`),
    fetchWithAuth(`${API_URL}/editor/lessons/${lessonId}/content-blocks`),
  ]);

  return {
    lesson: lessonData.lesson,
    contentBlocks: blocksData.contentBlocks || [],
  };
}

// ============ GLOSSARY ============

export interface GlossaryTermInput {
  professionId?: number;
  title?: string;
  slug?: string;
  shortDefinition?: string;
  content?: unknown | null;
  linkedCourseIds?: number[];
  isActive?: boolean;
}

export async function getEditorGlossaryTerms(professionId: number): Promise<GlossaryTerm[]> {
  const data = await fetchWithAuth(`${API_URL}/editor/glossary?professionId=${professionId}`);
  return data.terms || [];
}

export async function createGlossaryTerm(input: GlossaryTermInput): Promise<GlossaryTerm> {
  const data = await fetchWithAuth(`${API_URL}/editor/glossary`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.term;
}

export async function updateGlossaryTerm(id: string, input: GlossaryTermInput): Promise<GlossaryTerm> {
  const data = await fetchWithAuth(`${API_URL}/editor/glossary/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return data.term;
}

export interface GlossaryTermUsage {
  lessons: { id: number; title: string; courseTitle: string }[];
  terms: { id: string; title: string }[];
}

export class GlossaryTermInUseError extends Error {
  constructor(public usage: GlossaryTermUsage) {
    super('Term is in use');
    this.name = 'GlossaryTermInUseError';
  }
}

export async function deleteGlossaryTerm(id: string): Promise<void> {
  const response = await authFetch(`${API_URL}/editor/glossary/${id}`, {
    method: 'DELETE',
  });
  if (response.ok) return;
  const body = await response.json().catch(() => ({}));
  if (response.status === 409 && body.code === 'TERM_IN_USE' && body.usage) {
    throw new GlossaryTermInUseError(body.usage);
  }
  throw new Error(body.error || 'Request failed');
}
