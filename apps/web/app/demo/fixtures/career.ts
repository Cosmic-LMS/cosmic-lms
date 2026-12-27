/**
 * The career path, drawn from the course rather than beside it.
 *
 * The graph is the one screen that shows a course as a shape instead of a list,
 * so a demo showing a hand-drawn map of lessons that do not exist would be
 * showing a picture, not a product. Positions are the only invented part: the
 * nodes, their order and what is completed all come from `course.ts`.
 */
import type { Locale } from '@/constants/locales'
import type { CareerGraphData } from '@/app/components/career-graph/types'
import { ALL_LESSONS, PROFESSION_TITLE, SECTIONS } from './course'

export function demoCareerGraph(locale: Locale, completedExtra: number[] = []): CareerGraphData {
  const nodes = ALL_LESSONS.map((lesson, index) => {
    const section = SECTIONS.find((item) => item.lessons.includes(lesson))!
    const sectionIndex = SECTIONS.indexOf(section)

    return {
      id: lesson.id,
      lessonId: lesson.id,
      // A column per section, a row per lesson inside it — the shape of the
      // course, laid out by the same rule for every course.
      //
      // The spacing is a balance, not a maximum. Each node draws a ring some
      // 70px across inside a labelled frame per section, so tight steps leave
      // the frames touching — but the view opens centred on the next unfinished
      // lesson, so a course spread too wide loses its last section off-screen.
      // Three sections at this step fit the visible area with room between the
      // frames, and the origin clears the progress panel floating top-left.
      xPosition: 300 + sectionIndex * 360,
      yPosition: 220 + section.lessons.indexOf(lesson) * 210,
      lessonTitle: lesson.title[locale],
      moduleId: section.id,
      sectionId: section.id,
      completed: lesson.isCompleted || completedExtra.includes(lesson.id),
      isActive: true,
      _index: index,
    }
  }).map(({ _index, ...node }) => node)

  const relationships = ALL_LESSONS.slice(0, -1).map((lesson, index) => ({
    sourceUnitId: lesson.id,
    targetUnitId: ALL_LESSONS[index + 1]!.id,
    relationshipType: 'next',
  }))

  const lessonTitles: Record<number, string> = {}
  const lessonModuleMapping: Record<number, { moduleId: number; sectionId: number }> = {}
  const userProgress: Record<number, { status: string; completedAt: string | null }> = {}
  const completedLessons: Record<number, boolean> = {}

  for (const node of nodes) {
    lessonTitles[node.lessonId] = node.lessonTitle
    lessonModuleMapping[node.lessonId] = { moduleId: node.moduleId, sectionId: node.sectionId }
    userProgress[node.lessonId] = {
      status: node.completed ? 'completed' : 'not_started',
      completedAt: null,
    }
    completedLessons[node.lessonId] = node.completed
  }

  const sectionTitles: Record<number, string> = {}
  for (const section of SECTIONS) sectionTitles[section.id] = section.title[locale]

  return {
    nodes,
    relationships,
    lessonTitles,
    sectionTitles,
    lessonModuleMapping,
    userProgress,
    completedLessons,
    moduleProgress: SECTIONS.map((section, index) => {
      const completed = section.lessons.filter(
        (lesson) => lesson.isCompleted || completedExtra.includes(lesson.id)
      ).length

      return {
        id: section.id,
        name: section.title[locale],
        total: section.lessons.length,
        completed,
        percentage: Math.round((completed / section.lessons.length) * 100),
        position: index + 1,
        isEnrolled: true,
      }
    }),
    professionName: PROFESSION_TITLE[locale],
    totalActiveLessons: ALL_LESSONS.length,
  }
}
