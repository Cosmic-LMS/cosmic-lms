import { GlossaryTerm } from '@/app/types';
import { authFetch, ApiError } from '@/lib/auth-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export async function getGlossaryTerms(professionId: number): Promise<GlossaryTerm[]> {
  const response = await authFetch(`${API_URL}/curriculum/glossary/${professionId}`, {
    method: 'GET',
    cache: 'no-store',
  });

  if (!response.ok) {
    if (response.status === 404) return [];
    throw new ApiError('server', `Failed to fetch glossary: ${response.status}`, response.status);
  }

  const data = await response.json();
  return data.terms || [];
}

export interface GlossaryTermPreview {
  id: string;
  professionId: number;
  slug: string;
  title: string;
  shortDefinition: string;
  hasContent: boolean;
}

export async function getGlossaryTermById(id: string): Promise<GlossaryTermPreview | null> {
  const response = await authFetch(
    `${API_URL}/curriculum/glossary/term-by-id/${encodeURIComponent(id)}`,
    { method: 'GET', cache: 'no-store' },
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new ApiError('server', `Failed to fetch term: ${response.status}`, response.status);
  }
  const data = await response.json();
  return data.term || null;
}

export async function getGlossaryTerm(
  professionId: number,
  slug: string,
): Promise<GlossaryTerm | null> {
  const response = await authFetch(
    `${API_URL}/curriculum/glossary/${professionId}/term/${encodeURIComponent(slug)}`,
    { method: 'GET', cache: 'no-store' },
  );

  if (response.status === 404) return null;
  if (!response.ok) {
    throw new ApiError('server', `Failed to fetch term: ${response.status}`, response.status);
  }

  const data = await response.json();
  return data.term || null;
}
