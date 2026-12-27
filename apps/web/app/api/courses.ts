import { Course, Enrollment, Profession } from '@/app/types';
import { authFetch, ApiError } from '@/lib/auth-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export async function getCourses(): Promise<Course[]> {
  // authFetch handles 401 (redirects to login) and 5xx (throws ApiError)
  const response = await authFetch(`${API_URL}/curriculum/courses`, {
    method: 'GET',
    cache: 'no-store',
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiError('auth', 'Session expired', 401);
    }
    throw new ApiError('server', `Failed to fetch courses: ${response.status}`, response.status);
  }

  const data = await response.json();
  return data.courses || [];
}

export async function getUserEnrollments(userId: string): Promise<Enrollment[]> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/enrollments/${userId}`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error('Failed to fetch enrollments');
    }

    const data = await response.json();
    return data.enrollments || [];
  } catch (error) {
    console.error('Error fetching enrollments:', error);
    return [];
  }
}

export async function getCoursesWithProgress(userId: string): Promise<Course[]> {
  const [courses, enrollments] = await Promise.all([
    getCourses(),
    getUserEnrollments(userId),
  ]);

  // Merge courses with enrollment progress
  return courses.map(course => {
    const enrollment = enrollments.find(e => e.courseId === course.id);
    return {
      ...course,
      progress: enrollment?.progress || 0,
      resumeLessonId: enrollment?.resumeLessonId || course.resumeLessonId,
      resumeLessonSlug: enrollment?.resumeLessonSlug || course.resumeLessonSlug,
      isEnrolled: !!enrollment,
      lastAccessedAt: enrollment?.lastAccessedAt || undefined,
      lessonsCount: enrollment?.lessonsCount || course.lessonsCount,
      completedLessonsCount: enrollment?.completedLessonsCount || 0,
      sectionsCount: enrollment?.sectionsCount || course.sectionsCount,
    };
  });
}

export interface ActivityData {
  date: string;
  count: number;
}

export interface ActivityResponse {
  activity: ActivityData[];
  startDate: string | null;
}

export async function getUserActivity(userId: string): Promise<ActivityResponse> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/activity/${userId}`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error('Failed to fetch activity');
    }

    const data = await response.json();
    return {
      activity: data.activity || [],
      startDate: data.startDate || null
    };
  } catch (error) {
    console.error('Error fetching activity:', error);
    return { activity: [], startDate: null };
  }
}

export async function getProfessions(): Promise<Profession[]> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/professions`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error('Failed to fetch professions');
    }

    const data = await response.json();
    return data.professions || [];
  } catch (error) {
    console.error('Error fetching professions:', error);
    return [];
  }
}

export async function getCoursesByProfession(professionId: number): Promise<Course[]> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/professions/${professionId}/courses`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      return [];
    }

    const data = await response.json();
    return data.courses || [];
  } catch (error) {
    console.error('Error fetching profession courses:', error);
    return [];
  }
}

export async function getLastActiveProfessionId(): Promise<number | null> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/professions/last-active`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    return data.professionId || null;
  } catch (error) {
    console.error('Error fetching last active profession:', error);
    return null;
  }
}
