import { authFetch, ApiError } from '@/lib/auth-fetch'
import { Lesson, ContentBlock, UserProgress } from '@/app/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export interface CourseStructure {
  course: {
    id: number;
    title: string;
    slug: string;
    tenantId: string;
    professionId: number;
  };
  sections: Array<{
    id: number;
    title: string;
    isActive?: boolean;
    lessons: Array<{
      id: number;
      title: string;
      slug?: string;
      type: string;
      durationSec?: number;
      isActive?: boolean;
      isCompleted?: boolean;
      progress?: any;
    }>;
  }>;
  currentLessonId: number;
}

export interface LessonContent {
  lesson: Lesson;
  contentBlocks: ContentBlock[];
}

async function fetchWithAuth(url: string, options: RequestInit = {}) {
  const response = await authFetch(url, options);

  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiError('auth', 'Session expired', 401);
    }
    const error = await response.json().catch(() => ({ error: 'Network error' }));
    throw new Error(error.error || `Request failed with status ${response.status}`);
  }

  return response.json();
}

export async function getLessonContent(lessonId: number | string, signal?: AbortSignal): Promise<LessonContent> {
  return fetchWithAuth(`${API_URL}/curriculum/lessons/${lessonId}/content`, { signal });
}

export async function getCourseStructure(lessonId: number | string, signal?: AbortSignal): Promise<CourseStructure> {
  return fetchWithAuth(`${API_URL}/curriculum/lessons/${lessonId}/course-structure`, { signal });
}

export async function updateProgress(lessonId: number | string, status: string, customInfo?: any): Promise<{ progress: UserProgress }> {
  return fetchWithAuth(`${API_URL}/curriculum/lessons/${lessonId}/progress`, {
    method: 'POST',
    body: JSON.stringify({ status, customInfo }),
  });
}

export async function getProgress(lessonId: number | string): Promise<{ progress: UserProgress | null }> {
  return fetchWithAuth(`${API_URL}/curriculum/lessons/${lessonId}/progress`);
}

export async function resetProgress(lessonId: number | string): Promise<{ success: boolean }> {
  return fetchWithAuth(`${API_URL}/curriculum/lessons/${lessonId}/progress`, {
    method: 'DELETE',
  });
}

// Lesson relationships types
export type RelationshipType = 'next' | 'branch' | 'optional';

export interface RelatedLesson {
  lessonId: number;
  lessonTitle: string;
  lessonSlug?: string;
  relationshipType: RelationshipType;
  isCompleted: boolean;
  courseId?: number;
  courseTitle?: string;
  courseSlug?: string;
  /** False when the related lesson lives in a course the user is not enrolled in. */
  hasAccess?: boolean;
}

export interface LessonRelationshipsData {
  incoming: RelatedLesson[];
  outgoing: RelatedLesson[];
}

export async function getLessonRelationships(lessonId: number | string, signal?: AbortSignal): Promise<LessonRelationshipsData> {
  return fetchWithAuth(`${API_URL}/curriculum/lessons/${lessonId}/relationships`, { signal });
}

export async function resolveLesson(courseSlug: string, lessonSlug: string): Promise<{ lessonId: number; courseSlug: string; lessonSlug: string }> {
  return fetchWithAuth(`${API_URL}/curriculum/lessons/resolve/${encodeURIComponent(courseSlug)}/${encodeURIComponent(lessonSlug)}`);
}
