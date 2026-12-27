'use client'

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'

interface TutorLesson {
  courseId: number
  lessonId: number
  courseTitle?: string
  lessonTitle?: string
}

interface TutorContextValue {
  lesson: TutorLesson | null
  setLesson: (lesson: TutorLesson | null) => void
}

const TutorContext = createContext<TutorContextValue>({
  lesson: null,
  setLesson: () => {},
})

export function TutorProvider({ children }: { children: ReactNode }) {
  const [lesson, setLessonState] = useState<TutorLesson | null>(null)
  const setLesson = useCallback((l: TutorLesson | null) => setLessonState(l), [])

  return (
    <TutorContext.Provider value={{ lesson, setLesson }}>
      {children}
    </TutorContext.Provider>
  )
}

export function useTutorLesson() {
  return useContext(TutorContext)
}
