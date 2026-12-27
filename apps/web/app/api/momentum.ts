import { authFetch } from '@/lib/auth-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export type MomentumLevel = 'cold' | 'warm' | 'hot' | 'blazing';

export interface MomentumState {
  momentum: number;
  level: MomentumLevel;
  dayStreak: number;
}

export type ActivityType = 'lesson_completed' | 'assignment_submitted' | 'assignment_rework' | 'test_completed';

/** Record a frontend-initiated activity (e.g. test completion) */
export async function recordMomentumActivity(type: ActivityType): Promise<void> {
  try {
    await authFetch(`${API_URL}/curriculum/momentum/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type }),
    });
  } catch {
    // Non-critical, don't break the flow
  }
}

export async function getMomentum(): Promise<MomentumState> {
  try {
    const response = await authFetch(`${API_URL}/curriculum/momentum`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!response.ok) {
      return { momentum: 0, level: 'cold', dayStreak: 0 };
    }

    return await response.json();
  } catch {
    return { momentum: 0, level: 'cold', dayStreak: 0 };
  }
}
