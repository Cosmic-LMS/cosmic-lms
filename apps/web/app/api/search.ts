import { authFetch } from '@/lib/auth-fetch'

export interface SearchResult {
  courses: Array<{
    id: number;
    title: string;
    slug: string;
    description: string | null;
    hasAccess: boolean;
  }>;
  lessons: Array<{
    id: number;
    title: string;
    slug?: string;
    type: string;
    hasAccess: boolean;
    section: {
      title: string;
      course: {
        id: number;
        title: string;
        slug?: string;
      };
    };
  }>;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export async function search(query: string): Promise<SearchResult> {
  if (!query || query.trim().length < 2) {
    return { courses: [], lessons: [] };
  }

  try {
    const response = await authFetch(`${API_URL}/curriculum/search?q=${encodeURIComponent(query)}`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      console.error('Search failed with status:', response.status);
      return { courses: [], lessons: [] };
    }

    return response.json();
  } catch (error) {
    console.error('Search error:', error);
    return { courses: [], lessons: [] };
  }
}
