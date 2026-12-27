/**
 * Momentum — "thermal" streak system ("Drive").
 *
 * Lesson completed:       +5
 * Assignment submitted:   +10
 * Assignment rework:      +3
 * Test/quiz passed:       +1
 * Each inactive day:      -10 decay (min 0)
 *
 * Decay is applied lazily: on read or write we calculate
 * how many days passed since lastUpdate and subtract accordingly.
 */

export interface MomentumState {
  momentum: number
  level: MomentumLevel
  dayStreak: number
}

export type MomentumLevel = 'cold' | 'warm' | 'hot' | 'blazing'

export type ActivityType =
  | 'lesson_completed'
  | 'assignment_submitted'
  | 'assignment_rework'
  | 'test_completed'

const ACTIVITY_BONUS = 0 // daily login bonus (once per day) — disabled for now
const DAILY_DECAY = 10
const MAX_MOMENTUM = 100
const MIN_MOMENTUM = 0

/** Bonus points per activity type (stacks with daily bonus) */
const ACTIVITY_BONUSES: Record<ActivityType, number> = {
  lesson_completed: 5,
  assignment_submitted: 10,
  assignment_rework: 3,
  test_completed: 1,
}

/** Get the calendar date string (YYYY-MM-DD) in UTC */
function toDateKey(date: Date): string {
  return date.toISOString().split('T')[0]!
}

/** Number of full calendar days between two dates */
function daysBetween(a: Date, b: Date): number {
  const aKey = toDateKey(a)
  const bKey = toDateKey(b)
  const aDate = new Date(aKey + 'T00:00:00Z')
  const bDate = new Date(bKey + 'T00:00:00Z')
  return Math.floor((bDate.getTime() - aDate.getTime()) / (1000 * 60 * 60 * 24))
}

export function getMomentumLevel(momentum: number): MomentumLevel {
  if (momentum >= 80) return 'blazing'
  if (momentum >= 50) return 'hot'
  if (momentum >= 20) return 'warm'
  return 'cold'
}

/**
 * Apply decay for inactive days since last update.
 * Does NOT add activity bonus — that's separate.
 */
export function applyDecay(
  currentMomentum: number,
  lastUpdated: Date | null,
  now: Date = new Date()
): number {
  if (!lastUpdated) return currentMomentum

  const days = daysBetween(lastUpdated, now)
  if (days <= 0) return currentMomentum

  const decayed = currentMomentum - days * DAILY_DECAY
  return Math.max(MIN_MOMENTUM, decayed)
}

/**
 * Calculate new momentum after an activity event today.
 * First applies decay for missed days, then adds bonus.
 */
export function addActivity(
  currentMomentum: number,
  lastUpdated: Date | null,
  activityType?: ActivityType,
  now: Date = new Date()
): { momentum: number; alreadyActiveToday: boolean } {
  const todayKey = toDateKey(now)
  const lastKey = lastUpdated ? toDateKey(lastUpdated) : null
  const alreadyActiveToday = lastKey === todayKey

  // Apply decay for missed days first
  let momentum = applyDecay(currentMomentum, lastUpdated, now)

  // Add daily activity bonus (only once per day)
  if (!alreadyActiveToday) {
    momentum += ACTIVITY_BONUS
  }

  // Add type-specific bonus (can stack same day)
  if (activityType) {
    momentum += ACTIVITY_BONUSES[activityType]
  }

  momentum = Math.min(MAX_MOMENTUM, momentum)

  return { momentum, alreadyActiveToday }
}

/**
 * Count consecutive active days ending today (or the last active day).
 * Uses activity dates from UserProgress.
 */
export function calculateDayStreak(activityDates: string[], now: Date = new Date()): number {
  if (activityDates.length === 0) return 0

  const uniqueDates = [...new Set(activityDates)].sort().reverse()
  const todayKey = toDateKey(now)

  // Start counting from today or the most recent active day
  let streak = 0
  let expectedDate = todayKey

  for (const date of uniqueDates) {
    if (date === expectedDate) {
      streak++
      // Move expected to previous day
      const d = new Date(expectedDate + 'T00:00:00Z')
      d.setUTCDate(d.getUTCDate() - 1)
      expectedDate = toDateKey(d)
    } else if (date < expectedDate) {
      // If we haven't started counting and it's yesterday, start from there
      if (streak === 0) {
        const yesterdayKey = toDateKey(new Date(new Date(todayKey + 'T00:00:00Z').getTime() - 86400000))
        if (date === yesterdayKey) {
          streak = 1
          const d = new Date(date + 'T00:00:00Z')
          d.setUTCDate(d.getUTCDate() - 1)
          expectedDate = toDateKey(d)
        } else {
          break
        }
      } else {
        break
      }
    }
  }

  return streak
}
