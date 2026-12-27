'use client'

import { useCallback, useState } from 'react'
import { TutorChat, TutorSupportLinks } from './TutorChat'
import { useTutorLesson } from './TutorChatContext'
import { getSupportConfig } from '@/app/api/support'

export function TutorChatWidget({ supportLinks }: { supportLinks?: TutorSupportLinks | null }) {
  const { lesson } = useTutorLesson()
  const [supportChatEnabled, setSupportChatEnabled] = useState(false)
  const [configLoaded, setConfigLoaded] = useState(false)

  // Lazy-load support config only when widget is opened (not on every page mount)
  const onOpen = useCallback(() => {
    if (configLoaded) return
    setConfigLoaded(true)
    getSupportConfig().then(c => setSupportChatEnabled(c.enabled))
  }, [configLoaded])

  // Build page context string from lesson data for support chat
  const pageContext = lesson?.lessonTitle
    ? [lesson.lessonTitle, lesson.courseTitle].filter(Boolean).join(' — ')
    : undefined

  return (
    <TutorChat
      courseId={lesson?.courseId}
      lessonId={lesson?.lessonId}
      supportLinks={supportLinks}
      supportChatEnabled={supportChatEnabled}
      pageContext={pageContext}
      onOpen={onOpen}
    />
  )
}
