'use client'

import { useState, useEffect } from 'react'
import { getStudentById, StudentDetails } from '@/app/api/students'
import { getUserActivity, ActivityResponse } from '@/app/api/courses'

interface UseStudentProfileOptions {
  studentId: string
  canRender: boolean
}

interface UseStudentProfileResult {
  student: StudentDetails | null
  setStudent: React.Dispatch<React.SetStateAction<StudentDetails | null>>
  activityData: ActivityResponse | null
  isLoading: boolean
}

export function useStudentProfile({ studentId, canRender }: UseStudentProfileOptions): UseStudentProfileResult {
  const [student, setStudent] = useState<StudentDetails | null>(null)
  const [activityData, setActivityData] = useState<ActivityResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function loadStudent() {
      if (!canRender || !studentId) return

      setIsLoading(true)
      try {
        const [studentResponse, activityResponse] = await Promise.all([
          getStudentById(studentId),
          getUserActivity(studentId).catch(() => null),
        ])
        setStudent(studentResponse.student)
        setActivityData(activityResponse)
      } catch (error) {
        console.error('Error loading student:', error)
      } finally {
        setIsLoading(false)
      }
    }

    loadStudent()
  }, [canRender, studentId])

  return {
    student,
    setStudent,
    activityData,
    isLoading,
  }
}
