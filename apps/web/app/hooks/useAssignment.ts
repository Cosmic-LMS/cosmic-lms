'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Assignment, CriteriaCategory } from '@/app/types'
import { ApiError } from '@/lib/auth-fetch'
import {
  getAssignmentDetails,
  takeAssignment,
  reviewAssignment,
  deleteAssignment,
  saveReviewDraft
} from '@/app/api/assignments'

// --- Review draft persistence ---------------------------------------------
// The reviewer's comment/score/criteria live only in React state; a failed
// submit (expired session, network error) or an accidental reload must not
// lose them. Drafts are mirrored to localStorage and restored on next load.

interface CachedReview {
  comment: string
  score: number
  criterias: CriteriaCategory[]
  attemptCount: number
  savedAt: number
}

const DRAFT_KEY_PREFIX = 'review-draft:'
const DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000

// Mirrors ReviewAssignmentSchema.comment on the API — keep both in sync.
// Checked before submit so the reviewer gets a localized message instead of
// the raw `comment: Comment is too long` coming back from validation.
export const REVIEW_COMMENT_MAX_LENGTH = 5000

function draftKey(id: string) {
  return `${DRAFT_KEY_PREFIX}${id}`
}

function readDraft(id: string): CachedReview | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(draftKey(id))
    if (!raw) return null
    const draft = JSON.parse(raw) as CachedReview
    if (!draft.savedAt || Date.now() - draft.savedAt > DRAFT_TTL_MS) {
      window.localStorage.removeItem(draftKey(id))
      return null
    }
    return draft
  } catch {
    return null
  }
}

function writeDraft(id: string, draft: CachedReview) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(draftKey(id), JSON.stringify(draft))
  } catch {
    // Quota exceeded / private mode — drafts are best-effort
  }
}

function clearDraft(id: string) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(draftKey(id))
  } catch {
    // ignore
  }
}

function pruneExpiredDrafts() {
  if (typeof window === 'undefined') return
  try {
    const expired: string[] = []
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)
      if (!key?.startsWith(DRAFT_KEY_PREFIX)) continue
      const raw = window.localStorage.getItem(key)
      const savedAt = raw ? (JSON.parse(raw) as CachedReview).savedAt : 0
      if (!savedAt || Date.now() - savedAt > DRAFT_TTL_MS) {
        expired.push(key)
      }
    }
    expired.forEach(key => window.localStorage.removeItem(key))
  } catch {
    // ignore
  }
}

interface UseAssignmentOptions {
  id: string
  userDetails: { roles: string[] } | null
  isHomeworkEnabled: boolean
}

interface UseAssignmentReturn {
  assignment: Assignment | null
  loading: boolean
  error: string | null
  submitError: string | null
  score: number
  setScore: (score: number) => void
  comment: string
  setComment: (comment: string) => void
  criterias: CriteriaCategory[]
  submitting: boolean
  passThreshold: number
  isPassing: boolean
  allCriteriasMarked: boolean
  unmarkedCriteriasCount: number
  allCriteriasBlocked: boolean
  savingDraft: boolean
  draftSavedAt: number | null
  loadAssignment: (silent?: boolean) => Promise<void>
  handleTakeAssignment: () => Promise<void>
  handleSaveDraft: () => Promise<void>
  handleSubmitReview: () => Promise<void>
  handleCriteriasChange: (newCriterias: CriteriaCategory[]) => void
  handleDeleteAssignment: () => Promise<void>
}

export function useAssignment({ id, userDetails, isHomeworkEnabled }: UseAssignmentOptions): UseAssignmentReturn {
  const router = useRouter()
  const t = useTranslations('assignments')

  const [assignment, setAssignment] = useState<Assignment | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [score, setScore] = useState(70)
  const [comment, setComment] = useState('')
  const [criterias, setCriterias] = useState<CriteriaCategory[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null)

  // Use ref to avoid recreating loadAssignment callback on every render
  const idRef = useRef(id)
  idRef.current = id

  const loadAssignment = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      setError(null)
      const data = await getAssignmentDetails(idRef.current)
      // A locally saved draft (failed submit, reload, re-login) wins over the
      // server values; it is invalidated once the student has submitted a new
      // attempt after the draft was written.
      let draft = readDraft(idRef.current)
      if (draft && data && (data.attempts?.length ?? 0) !== draft.attemptCount) {
        clearDraft(idRef.current)
        draft = null
      }
      // A draft saved on the server (this reviewer on another machine, or
      // tooling that pre-graded the batch) wins when it is newer than the
      // local mirror.
      const serverDraft = data?.draft
      const serverDraftAt = serverDraft ? new Date(serverDraft.updatedAt).getTime() : 0
      if (serverDraft && data && (!draft || serverDraftAt > draft.savedAt)) {
        draft = {
          comment: serverDraft.comment ?? '',
          score: serverDraft.score ?? data.score ?? 70,
          criterias: serverDraft.criterias ?? [],
          attemptCount: data.attempts?.length ?? 0,
          savedAt: serverDraftAt
        }
      }
      if (data && draft && draft.criterias.length > 0) {
        setAssignment({ ...data, criterias: draft.criterias })
      } else {
        setAssignment(data)
      }
      if (draft) {
        setScore(draft.score)
        setComment(draft.comment)
      } else {
        if (data?.score !== undefined && data?.score !== null) {
          setScore(data.score)
        }
        if (data?.reviewerComment) {
          setComment(data.reviewerComment)
        }
      }
    } catch (err) {
      setError(t('errorLoadingAssignment'))
      console.error('Error loading assignment:', err)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [t])

  useEffect(() => {
    pruneExpiredDrafts()
  }, [])

  // Mirror the in-progress review to localStorage (debounced) so nothing is
  // lost on session expiry, crash, or accidental navigation.
  useEffect(() => {
    if (!assignment) return
    const timer = setTimeout(() => {
      writeDraft(idRef.current, {
        comment,
        score,
        criterias,
        attemptCount: assignment.attempts?.length ?? 0,
        savedAt: Date.now()
      })
    }, 500)
    return () => clearTimeout(timer)
  }, [assignment, comment, score, criterias])

  // Redirect if homework module is disabled
  useEffect(() => {
    if (!isHomeworkEnabled) {
      router.push('/dashboard')
    }
  }, [isHomeworkEnabled, router])

  useEffect(() => {
    if (userDetails && id && isHomeworkEnabled) {
      // Check if user has reviewer permissions
      if (!userDetails.roles.includes('teacher') && !userDetails.roles.includes('admin')) {
        router.push('/dashboard')
        return
      }
      loadAssignment()
    }
  }, [userDetails, id, isHomeworkEnabled, loadAssignment])

  const handleTakeAssignment = useCallback(async () => {
    try {
      setSubmitting(true)
      setSubmitError(null)
      await takeAssignment(id)
      // Reload full assignment data to get all fields including projectCriterias
      await loadAssignment(true)
    } catch (err: any) {
      // Take failed (already taken/reviewed by someone else) — refresh to show real state,
      // then surface the message.
      await loadAssignment(true)
      setSubmitError(err.message || t('errorTakingAssignment'))
    } finally {
      setSubmitting(false)
    }
  }, [id, loadAssignment, t])

  // Park the review on the server without sending it to the student.
  const handleSaveDraft = useCallback(async () => {
    if (comment.length > REVIEW_COMMENT_MAX_LENGTH) {
      setSubmitError(t('errorCommentTooLong', {
        max: REVIEW_COMMENT_MAX_LENGTH,
        over: comment.length - REVIEW_COMMENT_MAX_LENGTH
      }))
      return
    }
    try {
      setSavingDraft(true)
      setSubmitError(null)
      await saveReviewDraft(
        id,
        score,
        comment,
        criterias.length > 0 ? criterias : undefined
      )
      setDraftSavedAt(Date.now())
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        const returnUrl = encodeURIComponent(`/review/${idRef.current}`)
        window.location.href = `/login?session_expired=1&returnUrl=${returnUrl}`
        return
      }
      setSubmitError(err.message || t('errorSavingDraft'))
    } finally {
      setSavingDraft(false)
    }
  }, [id, score, comment, criterias, t])

  const handleSubmitReview = useCallback(async () => {
    if (comment.length > REVIEW_COMMENT_MAX_LENGTH) {
      setSubmitError(t('errorCommentTooLong', {
        max: REVIEW_COMMENT_MAX_LENGTH,
        over: comment.length - REVIEW_COMMENT_MAX_LENGTH
      }))
      return
    }
    try {
      setSubmitting(true)
      setSubmitError(null)
      // Check if all criterias are blocked - preserve attempt in this case
      const allBlocked = criterias.length > 0 &&
        criterias.every(cat => cat.criteria.every(c => c.status === 'Blocked'))
      await reviewAssignment(
        id,
        score,
        comment,
        criterias.length > 0 ? criterias : undefined,
        allBlocked // preserveAttempt when all blocked
      )
      clearDraft(idRef.current)
      // Reload full assignment data to get all fields
      await loadAssignment(true)
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        // Session expired mid-review. The draft is already in localStorage —
        // send the reviewer to re-login and straight back to this page.
        const returnUrl = encodeURIComponent(`/review/${idRef.current}`)
        window.location.href = `/login?session_expired=1&returnUrl=${returnUrl}`
        return
      }
      setSubmitError(err.message || t('errorSubmittingReview'))
    } finally {
      setSubmitting(false)
    }
  }, [id, score, comment, criterias, loadAssignment, t])

  const handleCriteriasChange = useCallback((newCriterias: CriteriaCategory[]) => {
    setCriterias(newCriterias)
  }, [])

  const handleDeleteAssignment = useCallback(async () => {
    if (!confirm(t('confirmDelete'))) return

    try {
      setSubmitting(true)
      await deleteAssignment(id)
      router.push('/review')
    } catch (err: any) {
      setError(err.message || t('errorDeletingAssignment'))
    } finally {
      setSubmitting(false)
    }
  }, [id, router, t])

  const passThreshold = assignment?.passThreshold || 70
  const isPassing = score >= passThreshold

  // Check if all criterias are marked (have status)
  const hasProjectCriterias = (assignment?.projectCriterias?.length || 0) > 0
  const totalCriteriasCount = criterias.reduce((acc, cat) => acc + cat.criteria.length, 0)
  const markedCriteriasCount = criterias.reduce((acc, cat) =>
    acc + cat.criteria.filter(c => c.status && (c.status as string) !== '').length, 0
  )
  const blockedCriteriasCount = criterias.reduce((acc, cat) =>
    acc + cat.criteria.filter(c => c.status === 'Blocked').length, 0
  )
  const unmarkedCriteriasCount = totalCriteriasCount - markedCriteriasCount
  const allCriteriasMarked = !hasProjectCriterias || unmarkedCriteriasCount === 0
  // If all criterias are blocked (no access), preserve student's attempt
  const allCriteriasBlocked = hasProjectCriterias && totalCriteriasCount > 0 && blockedCriteriasCount === totalCriteriasCount

  return {
    assignment,
    loading,
    error,
    submitError,
    score,
    setScore,
    comment,
    setComment,
    criterias,
    submitting,
    passThreshold,
    isPassing,
    allCriteriasMarked,
    unmarkedCriteriasCount,
    allCriteriasBlocked,
    savingDraft,
    draftSavedAt,
    loadAssignment,
    handleTakeAssignment,
    handleSaveDraft,
    handleSubmitReview,
    handleCriteriasChange,
    handleDeleteAssignment
  }
}
