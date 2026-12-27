/**
 * Homework: the project a student submits, and what the reviewer sees.
 *
 * One project, two submissions from invented classmates plus whatever the
 * visitor writes during the tour. That is the smallest set that makes both
 * seats honest at once — a student sees a task with real grading criteria, and
 * a teacher opens a queue that already has work in it, which is the only way
 * the review screen shows anything at all.
 */
import type { Locale } from '@/constants/locales'
import type { Assignment, Project } from '@/app/types'
import { COURSE_TITLE, DEMO_COURSE_ID, DEMO_PROJECT_ID } from './course'

export function demoProject(locale: Locale): Project {
  const en = locale === 'en'

  return {
    id: DEMO_PROJECT_ID,
    courseId: DEMO_COURSE_ID,
    title: en ? 'Three questions of your own' : 'Три своих вопроса',
    description: en
      ? 'Write three questions you would put to the shop database, and the query that answers each one. Explain in a sentence why you trust each answer.'
      : 'Придумайте три вопроса к базе магазина и запрос, который отвечает на каждый. Одним предложением объясните, почему вы доверяете каждому ответу.',
    passThreshold: 70,
    position: 1,
    isActive: true,
    criterias: [
      {
        category: en ? 'Queries' : 'Запросы',
        criteria: [
          {
            id: 'c1',
            text: en ? 'All three queries run without errors' : 'Все три запроса выполняются без ошибок',
            successText: en ? 'Every query runs.' : 'Все запросы выполняются.',
            failText: en ? 'At least one query does not run.' : 'Хотя бы один запрос не выполняется.',
          },
          {
            id: 'c2',
            text: en ? 'Each query answers the question asked' : 'Каждый запрос отвечает на заданный вопрос',
            successText: en ? 'Questions and queries line up.' : 'Вопросы и запросы совпадают.',
            failText: en ? 'A query answers a different question.' : 'Запрос отвечает не на тот вопрос.',
          },
        ],
      },
      {
        category: en ? 'Reasoning' : 'Рассуждение',
        criteria: [
          {
            id: 'c3',
            text: en ? 'The explanations say why the answer is trustworthy' : 'Объяснения говорят, почему ответу можно верить',
            successText: en ? 'The reasoning is there.' : 'Рассуждение на месте.',
            failText: en ? 'The explanations restate the query.' : 'Объяснения пересказывают запрос.',
          },
        ],
      },
    ],
    course: { id: DEMO_COURSE_ID, title: COURSE_TITLE[locale] },
  }
}

function hoursAgo(hours: number): string {
  const date = new Date()
  date.setHours(date.getHours() - hours)
  return date.toISOString()
}

/** Work already waiting in the queue when a teacher sits down. */
export function demoQueue(locale: Locale): Assignment[] {
  const en = locale === 'en'
  const project = demoProject(locale)

  return [
    {
      id: 'demo-a1',
      studentId: 'demo-student-2',
      projectId: DEMO_PROJECT_ID,
      content: en
        ? '1. Which cities do our customers come from?\nSELECT DISTINCT city FROM customers;\nI trust it because DISTINCT removes the repeats and the list is short enough to read.\n\n2. How many signed up in February?\nSELECT COUNT(*) FROM customers WHERE signed_up_at >= \'2026-02-01\';\n\n3. Who signed up first?\nSELECT name FROM customers ORDER BY signed_up_at LIMIT 1;'
        : '1. Из каких городов наши клиенты?\nSELECT DISTINCT city FROM customers;\nВерю, потому что DISTINCT убирает повторы, а список достаточно короткий, чтобы прочитать глазами.\n\n2. Сколько зарегистрировалось в феврале?\nSELECT COUNT(*) FROM customers WHERE signed_up_at >= \'2026-02-01\';\n\n3. Кто зарегистрировался первым?\nSELECT name FROM customers ORDER BY signed_up_at LIMIT 1;',
      status: 'waiting',
      submittedAt: hoursAgo(5),
      attemptCount: 1,
      projectTitle: project.title,
      projectDescription: project.description,
      projectCriterias: project.criterias,
      courseId: DEMO_COURSE_ID,
      courseTitle: COURSE_TITLE[locale],
      passThreshold: project.passThreshold,
      studentName: 'Nadia Farrell',
      studentEmail: 'nadia@demo.cosmiclms.app',
    },
    {
      id: 'demo-a2',
      studentId: 'demo-student-3',
      projectId: DEMO_PROJECT_ID,
      content: en
        ? '1. How many customers are there?\nSELECT COUNT(*) FROM customers;\n\n2. Who is from Lisbon?\nSELECT * FROM customers WHERE city = Lisbon;\n\n3. The newest one?\nSELECT name FROM customers ORDER BY signed_up_at DESC;'
        : '1. Сколько всего клиентов?\nSELECT COUNT(*) FROM customers;\n\n2. Кто из Лиссабона?\nSELECT * FROM customers WHERE city = Lisbon;\n\n3. Самый новый?\nSELECT name FROM customers ORDER BY signed_up_at DESC;',
      status: 'waiting',
      submittedAt: hoursAgo(26),
      attemptCount: 2,
      projectTitle: project.title,
      projectDescription: project.description,
      projectCriterias: project.criterias,
      courseId: DEMO_COURSE_ID,
      courseTitle: COURSE_TITLE[locale],
      passThreshold: project.passThreshold,
      studentName: 'Iker Salas',
      studentEmail: 'iker@demo.cosmiclms.app',
    },
  ]
}
