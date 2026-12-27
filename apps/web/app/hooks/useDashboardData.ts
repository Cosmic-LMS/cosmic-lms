'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from 'next-intl'
import { Course, Profession } from '@/app/types'
import { getCoursesWithProgress, getProfessions, getUserActivity, ActivityResponse } from '@/app/api/courses'
import { getCertificateSettings, getMyCertificates, generateCertificate, CertificateSettings, Certificate, CertificateData } from '@/app/api/certificates'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useFeatureFlag, FEATURE_FLAG_KEYS } from '@/app/contexts/FeatureFlagsContext'
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext'
import { ApiError, type ApiErrorType } from '@/lib/auth-fetch'
import { withReturnUrl } from '@/app/lib/return-url'

export interface DashboardData {
  courses: Course[]
  professions: Profession[]
  activityData: ActivityResponse
  loading: boolean
  loadError: boolean
  errorType: ApiErrorType | null
  certificateSettings: CertificateSettings | null
  existingCertificates: Set<number>
  generatingCertificateFor: number | null
  totalCoursesCompleted: number
  totalLessonsCompleted: number
  isCertificatesEnabled: boolean
  branding: ReturnType<typeof useSchoolSettings>['branding']
}

export interface DashboardActions {
  handleStartCourse: (courseId: number) => void
  handleGenerateCertificate: (courseId: number) => void
}

export interface DashboardAuth {
  userDetails: ReturnType<typeof useProtectedPage>['userDetails']
  handleLogout: ReturnType<typeof useProtectedPage>['handleLogout']
  isLoading: boolean
  canRender: boolean
  isStaff: boolean
}

export function useDashboardData() {
  const router = useRouter()
  const locale = useLocale()
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage()
  const isCertificatesEnabled = useFeatureFlag(FEATURE_FLAG_KEYS.CERTIFICATES)
  const { branding } = useSchoolSettings()

  const [courses, setCourses] = useState<Course[]>([])
  const [professions, setProfessions] = useState<Profession[]>([])
  const [activityData, setActivityData] = useState<ActivityResponse>({ activity: [], startDate: null })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [errorType, setErrorType] = useState<ApiErrorType | null>(null)

  // Certificate state
  const [certificateSettings, setCertificateSettings] = useState<CertificateSettings | null>(null)
  const [existingCertificates, setExistingCertificates] = useState<Set<number>>(new Set())
  const [generatingCertificateFor, setGeneratingCertificateFor] = useState<number | null>(null)
  const [certToDownload, setCertToDownload] = useState<{
    certificate: Certificate
    settings: CertificateData
  } | null>(null)

  const isStaff = userDetails?.roles?.includes('admin') || userDetails?.roles?.includes('teacher') || false

  const loadCourses = useCallback(async (userId: string) => {
    try {
      setLoading(true)
      setLoadError(false)
      setErrorType(null)
      const [coursesData, professionsData, activityResponse] = await Promise.all([
        getCoursesWithProgress(userId),
        getProfessions(),
        getUserActivity(userId)
      ])

      // Override isEnrolled for Admins and Teachers so they can access content without enrollment
      const processedCourses = coursesData.map(course => {
        if (isStaff) {
          return { ...course, isEnrolled: true }
        }
        return course
      })

      setCourses(processedCourses)
      setProfessions(professionsData)
      setActivityData(activityResponse)
    } catch (error) {
      console.error('Error loading courses:', error)
      if (error instanceof ApiError && error.type === 'auth') {
        router.push(withReturnUrl('/login?auth_error=1'))
        return
      }
      setLoadError(true)
      setErrorType(error instanceof ApiError ? error.type : 'network')
    } finally {
      setLoading(false)
    }
  }, [isStaff])

  const retryLoad = useCallback(() => {
    if (userDetails) {
      loadCourses(userDetails.id)
    }
  }, [userDetails, loadCourses])

  const loadCertificateData = useCallback(async () => {
    try {
      const [settings, myCerts] = await Promise.all([
        getCertificateSettings().catch(() => null),
        getMyCertificates().catch(() => [])
      ])
      if (settings) {
        setCertificateSettings(settings)
      }
      const certCourseIds = new Set(myCerts.map(c => c.courseId))
      setExistingCertificates(certCourseIds)
    } catch (error) {
      console.error('Error loading certificate data:', error)
    }
  }, [])

  useEffect(() => {
    if (userDetails) {
      loadCourses(userDetails.id)
      loadCertificateData()
    }
  }, [userDetails, loadCourses, loadCertificateData])

  const handleStartCourse = useCallback((courseId: number) => {
    const course = courses.find(c => c.id === courseId)
    if (course && course.resumeLessonId) {
      if (course.slug && course.resumeLessonSlug) {
        router.push(`/course/${course.slug}/lesson/${course.resumeLessonSlug}`)
      } else {
        router.push(`/lesson/${course.resumeLessonId}`)
      }
    } else {
      console.error('No resume lesson found for course:', courseId)
    }
  }, [courses, router])

  const handleGenerateCertificate = useCallback(async (courseId: number) => {
    if (generatingCertificateFor) return

    setGeneratingCertificateFor(courseId)
    try {
      const result = await generateCertificate(courseId, locale)
      setExistingCertificates(prev => new Set([...prev, courseId]))
      setCertToDownload({
        certificate: result.certificate,
        settings: result.settings
      })
    } catch (error) {
      console.error('Error generating certificate:', error)
      alert(error instanceof Error ? error.message : 'Error generating certificate')
      setGeneratingCertificateFor(null)
    }
  }, [generatingCertificateFor, locale])

  // Calculate stats from courses
  const totalCoursesCompleted = courses.filter(c => (c.progress || 0) === 100).length
  const totalLessonsCompleted = courses.reduce((sum, course) => sum + (course.completedLessonsCount ?? 0), 0)

  const data: DashboardData = {
    courses,
    professions,
    activityData,
    loading,
    loadError,
    errorType,
    certificateSettings,
    existingCertificates,
    generatingCertificateFor,
    totalCoursesCompleted,
    totalLessonsCompleted,
    isCertificatesEnabled,
    branding,
  }

  const actions: DashboardActions = {
    handleStartCourse,
    handleGenerateCertificate,
  }

  const auth: DashboardAuth = {
    userDetails,
    handleLogout,
    isLoading,
    canRender,
    isStaff,
  }

  return {
    data,
    actions,
    auth,
    retryLoad,
    certToDownload,
    setCertToDownload,
    setGeneratingCertificateFor,
  }
}
