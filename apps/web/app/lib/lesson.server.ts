import { env } from '@/src/config/env';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { serverFetch } from '@/app/lib/server-fetch';

export interface LessonMeta {
  id?: number;
  title: string;
  courseTitle?: string;
  sectionTitle?: string;
}

/**
 * Fetch lesson metadata on the server side for use in generateMetadata.
 * Uses the auth_token cookie for authorization.
 *
 * Hits the dedicated /meta endpoint, not /content: the title is all that is
 * needed here, and /content pulls every content block plus an enrollment check
 * on each page view.
 *
 * This function is cached per request using React's cache() to prevent
 * duplicate fetches when called multiple times during SSR.
 */
export const getServerLessonMeta = cache(async (lessonId: string): Promise<LessonMeta | null> => {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('auth_token')?.value;

    if (!token) {
      return null;
    }

    const response = await serverFetch(`${env.NEXT_PUBLIC_API_URL}/curriculum/lessons/${lessonId}/meta`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    return data.lesson;
  } catch {
    return null;
  }
});

/**
 * Fetch public lesson metadata by course/lesson slugs for OG previews.
 * Does not require authentication — used as fallback when no auth token is available.
 */
export const getPublicLessonMeta = cache(async (courseSlug: string, lessonSlug: string): Promise<LessonMeta | null> => {
  try {
    const response = await serverFetch(
      `${env.NEXT_PUBLIC_API_URL}/public/meta/lesson/${encodeURIComponent(courseSlug)}/${encodeURIComponent(lessonSlug)}`,
      { cache: 'no-store' }
    );

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    return data.lesson;
  } catch {
    return null;
  }
});

/**
 * Resolve a lesson by course slug + lesson slug -> lesson ID.
 * Used by the /course/[courseSlug]/lesson/[lessonSlug] route.
 */
export const resolveServerLesson = cache(async (courseSlug: string, lessonSlug: string): Promise<{ lessonId: number } | null> => {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('auth_token')?.value;

    if (!token) {
      return null;
    }

    const response = await serverFetch(
      `${env.NEXT_PUBLIC_API_URL}/curriculum/lessons/resolve/${encodeURIComponent(courseSlug)}/${encodeURIComponent(lessonSlug)}`,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
      }
    );

    if (!response.ok) {
      return null;
    }

    return response.json();
  } catch {
    return null;
  }
});

/**
 * Resolve a lesson ID to its course slug + lesson slug for redirecting.
 * Used by the old /lesson/[id] route to redirect to the new URL.
 */
export const getServerLessonSlugs = cache(async (lessonId: string): Promise<{ courseSlug: string; lessonSlug: string } | null> => {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('auth_token')?.value;

    if (!token) {
      return null;
    }

    const response = await serverFetch(
      `${env.NEXT_PUBLIC_API_URL}/curriculum/lessons/${lessonId}/slugs`,
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
      }
    );

    if (!response.ok) {
      return null;
    }

    return response.json();
  } catch {
    return null;
  }
});
