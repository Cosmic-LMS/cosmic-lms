/**
 * The course the demo is built around.
 *
 * One course, filled in properly, rather than a catalogue of empty ones. A
 * visitor judges an LMS by a single lesson — whether the video, the text, the
 * quiz and the graded task hold together on one page — and a library of eight
 * placeholder titles answers none of that while costing eight times the prose.
 *
 * SQL is the subject on purpose: it is the one topic where the product's own
 * `sql-task` block does something no slide deck can imitate, so the demo shows
 * a feature instead of describing it.
 *
 * The structure is declared once, here, and every derived answer — the course
 * structure sent to the sidebar, progress, the library card, the review queue —
 * is computed from it. Writing those out separately is how a demo ends up
 * claiming six of nine lessons done in the sidebar and four in the summary.
 */
import type { Locale } from '@/constants/locales'
import type { ContentBlock } from '@/app/types'
import type { CourseStructure, LessonContent } from '@/app/api/lessons'
import { t, type Text } from './text'

export const DEMO_COURSE_ID = 901
export const DEMO_PROFESSION_ID = 801
export const DEMO_COURSE_SLUG = 'sql-for-analysts'

/** The teaching database the SQL block runs against. */
export const DEMO_DATABASE_SLUG = 'demo-shop'

/** The homework attached to the written-out lesson. */
export const DEMO_PROJECT_ID = 701

interface LessonSeed {
  id: number
  slug: string
  title: Text
  type: 'video' | 'text'
  durationSec: number
  /** Completed lessons are what make progress visible at all. */
  isCompleted: boolean
}

interface SectionSeed {
  id: number
  title: Text
  lessons: LessonSeed[]
}

/** The lesson the tour opens on: far enough in that progress is already real. */
export const DEMO_CURRENT_LESSON_ID = 9103

export const SECTIONS: SectionSeed[] = [
  {
    id: 911,
    title: t('Getting your bearings', 'Первые шаги'),
    lessons: [
      {
        id: 9101,
        slug: 'what-is-a-database',
        title: t('What a database actually is', 'Что такое база данных'),
        type: 'video',
        durationSec: 8 * 60 + 40,
        isCompleted: true,
      },
      {
        id: 9102,
        slug: 'tables-rows-columns',
        title: t('Tables, rows, columns', 'Таблицы, строки, столбцы'),
        type: 'text',
        durationSec: 6 * 60,
        isCompleted: true,
      },
    ],
  },
  {
    id: 912,
    title: t('Asking questions with SELECT', 'Запросы через SELECT'),
    lessons: [
      {
        id: 9103,
        slug: 'your-first-select',
        title: t('Your first SELECT', 'Первый SELECT'),
        type: 'video',
        durationSec: 12 * 60 + 20,
        isCompleted: false,
      },
      {
        id: 9104,
        slug: 'filtering-with-where',
        title: t('Filtering with WHERE', 'Фильтрация через WHERE'),
        type: 'text',
        durationSec: 9 * 60,
        isCompleted: false,
      },
      {
        id: 9105,
        slug: 'sorting-and-limits',
        title: t('Sorting and limits', 'Сортировка и лимиты'),
        type: 'text',
        durationSec: 7 * 60 + 30,
        isCompleted: false,
      },
    ],
  },
  {
    id: 913,
    title: t('Counting things', 'Считаем итоги'),
    lessons: [
      {
        id: 9106,
        slug: 'group-by-explained',
        title: t('GROUP BY, explained slowly', 'GROUP BY без спешки'),
        type: 'video',
        durationSec: 14 * 60,
        isCompleted: false,
      },
      {
        id: 9107,
        slug: 'joining-two-tables',
        title: t('Joining two tables', 'Соединяем две таблицы'),
        type: 'video',
        durationSec: 16 * 60 + 10,
        isCompleted: false,
      },
      {
        id: 9108,
        slug: 'final-project',
        title: t('Final project: a sales report', 'Итоговый проект: отчёт по продажам'),
        type: 'text',
        durationSec: 25 * 60,
        isCompleted: false,
      },
    ],
  },
]

export const ALL_LESSONS: LessonSeed[] = SECTIONS.flatMap((section) => section.lessons)

export const COURSE_TITLE = t('SQL for analysts', 'SQL для аналитиков')
export const COURSE_DESCRIPTION = t(
  'From "what is a table" to a sales report you wrote yourself. No prior code required.',
  'От «что такое таблица» до отчёта по продажам, который вы написали сами. Опыта в коде не нужно.'
)
export const PROFESSION_TITLE = t('Data analyst', 'Аналитик данных')

export function lessonById(lessonId: number): LessonSeed | undefined {
  return ALL_LESSONS.find((lesson) => lesson.id === lessonId)
}

export function sectionOf(lessonId: number): SectionSeed | undefined {
  return SECTIONS.find((section) => section.lessons.some((lesson) => lesson.id === lessonId))
}

export function completedCount(): number {
  return ALL_LESSONS.filter((lesson) => lesson.isCompleted).length
}

/** The sidebar's view of the course — the same shape the API returns. */
export function courseStructure(lessonId: number, locale: Locale): CourseStructure {
  return {
    course: {
      id: DEMO_COURSE_ID,
      title: COURSE_TITLE[locale],
      slug: DEMO_COURSE_SLUG,
      tenantId: 'demo-tenant-0000-0000-000000000000',
      professionId: DEMO_PROFESSION_ID,
    },
    sections: SECTIONS.map((section) => ({
      id: section.id,
      title: section.title[locale],
      isActive: true,
      lessons: section.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title[locale],
        slug: lesson.slug,
        type: lesson.type,
        durationSec: lesson.durationSec,
        isActive: true,
        isCompleted: lesson.isCompleted,
      })),
    })),
    currentLessonId: lessonId,
  }
}

/* ======================= The blocks of a lesson ======================= */

/**
 * A lesson body. Only the opening lesson is written out block by block: it is
 * the one a visitor actually reads, and eight fully written lessons would be a
 * book nobody opens. The rest are given a shorter body of the same kinds, so
 * clicking through the sidebar never lands on an empty page.
 */
function block(
  lessonId: number,
  position: number,
  type: string,
  content: unknown,
  extra: Partial<ContentBlock> = {}
): ContentBlock {
  return {
    id: `demo-b${lessonId}-${position}`,
    lessonId,
    type,
    content,
    position,
    isActive: true,
    ...extra,
  }
}

function richLesson(lessonId: number, locale: Locale): ContentBlock[] {
  const en = locale === 'en'

  return [
    block(lessonId, 1, 'text', {
      text: en
        ? '<h2>Where a query starts</h2><p>Every SQL question has the same skeleton: <em>what</em> you want, and <em>where</em> it lives. Everything else is refinement.</p><p>By the end of this lesson you will have written a query, broken it on purpose, and read the error it gave you.</p>'
        : '<h2>С чего начинается запрос</h2><p>У любого SQL-вопроса один скелет: <em>что</em> нужно и <em>откуда</em> взять. Всё остальное — уточнения.</p><p>К концу урока вы напишете запрос, намеренно его сломаете и прочитаете ошибку, которую он выдал.</p>',
    }),
    // A short placeholder clip, shipped with the app rather than streamed from
    // anywhere: the point of the block is that the player is real — controls,
    // poster, playback — and an empty source leaves a grey hole in the middle
    // of the one lesson the demo asks people to read.
    block(lessonId, 2, 'video', {
      title: en ? 'Your first SELECT' : 'Первый SELECT',
      caption: en
        ? 'A placeholder clip — your own lessons carry your own video.'
        : 'Ролик-заглушка — в ваших уроках будет ваше видео.',
      url: '/demo/lesson-video.webm',
      poster: '/demo/lesson-poster.jpg',
      // Two encodings, because one is never enough: Safari wants H.264, and
      // Chromium builds without proprietary codecs (including the one the tests
      // drive) can only play VP9. The player falls through the list itself.
      sources: [
        {
          id: 'demo-webm',
          kind: 'external',
          url: '/demo/lesson-video.webm',
          label: 'WebM',
          posterUrl: '/demo/lesson-poster.jpg',
        },
        {
          id: 'demo-mp4',
          kind: 'external',
          url: '/demo/lesson-video.mp4',
          label: 'MP4',
          posterUrl: '/demo/lesson-poster.jpg',
        },
      ],
    }),
    block(lessonId, 3, 'text', {
      text: en
        ? '<p>Read the query below out loud. It says: give me the name and the city of every customer in the table.</p>'
        : '<p>Прочитайте запрос ниже вслух. Он говорит: дай мне имя и город каждого клиента из таблицы.</p>',
    }),
    block(lessonId, 4, 'code', {
      language: 'sql',
      code: 'SELECT name, city\nFROM customers;',
    }),
    block(lessonId, 5, 'test', {
      question: en
        ? 'Which part of a SELECT query names the table you are reading from?'
        : 'Какая часть SELECT-запроса называет таблицу, из которой читаем?',
      questionType: 'multiple-choice',
      multipleAnswers: false,
      options: [
        {
          id: 'o1',
          text: 'FROM',
          isCorrect: true,
        },
        {
          id: 'o2',
          text: 'SELECT',
          isCorrect: false,
        },
        {
          id: 'o3',
          text: 'WHERE',
          isCorrect: false,
        },
      ],
      correctExplanation: en
        ? 'Right — SELECT lists the columns, FROM names the table.'
        : 'Верно — SELECT перечисляет столбцы, FROM называет таблицу.',
      incorrectExplanation: en
        ? 'SELECT lists columns and WHERE filters rows. The table comes after FROM.'
        : 'SELECT перечисляет столбцы, WHERE фильтрует строки. Таблица идёт после FROM.',
    }),
    // A live SQL task rides inside a modal block: that is where the lesson
    // renderer looks for one. A top-level `sql-task` renders as "unsupported"
    // — the product only ever nests them, and the fixture has to say the same.
    block(lessonId, 6, 'modal', {
      triggerText: en ? 'Open the SQL practice' : 'Открыть практику по SQL',
      blocks: [
        {
          type: 'text',
          content: {
            text: en
              ? '<p>The database has one table, <code>customers</code>, with the columns <code>id</code>, <code>name</code>, <code>city</code> and <code>signed_up_at</code>.</p>'
              : '<p>В базе одна таблица <code>customers</code> со столбцами <code>id</code>, <code>name</code>, <code>city</code> и <code>signed_up_at</code>.</p>',
          },
        },
        {
          // `database` and `validationQuery` are the block's own field names —
          // a fixture that invents its own renders an empty task and no error.
          type: 'sql-task',
          content: {
            database: DEMO_DATABASE_SLUG,
            description: en
              ? 'Return the name and the city of every customer from Lisbon.'
              : 'Верните имя и город всех клиентов из Лиссабона.',
            validationQuery: "SELECT name, city FROM customers WHERE city = 'Lisbon'",
          },
        },
      ],
    }),
    // Homework is a project, not prose: the block carries an id and the whole
    // submission flow hangs off it.
    block(lessonId, 7, 'task', { projectId: DEMO_PROJECT_ID }),
  ]
}

function shortLesson(lessonId: number, locale: Locale): ContentBlock[] {
  const seed = lessonById(lessonId)
  const en = locale === 'en'

  return [
    block(lessonId, 1, 'text', {
      text: en
        ? `<h2>${seed?.title.en ?? ''}</h2><p>This lesson is part of the demo course. The lesson that is written out in full is <strong>Your first SELECT</strong> — it shows every kind of block the platform can hold.</p>`
        : `<h2>${seed?.title.ru ?? ''}</h2><p>Этот урок — часть демо-курса. Полностью написан урок <strong>Первый SELECT</strong> — в нём показаны все типы блоков платформы.</p>`,
    }),
  ]
}

export function lessonContent(lessonId: number, locale: Locale): LessonContent | null {
  const seed = lessonById(lessonId)
  if (!seed) return null

  const section = sectionOf(lessonId)

  return {
    lesson: {
      id: seed.id,
      sectionId: section?.id ?? 0,
      title: seed.title[locale],
      slug: seed.slug,
      type: seed.type,
      durationSec: seed.durationSec,
      position: 1,
      isActive: true,
      isCompleted: seed.isCompleted,
    },
    contentBlocks:
      lessonId === DEMO_CURRENT_LESSON_ID ? richLesson(lessonId, locale) : shortLesson(lessonId, locale),
  }
}
