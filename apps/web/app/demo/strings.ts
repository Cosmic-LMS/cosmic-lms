/**
 * The demo's own words.
 *
 * They live here rather than in `messages/{en,ru}` because they are part of the
 * demo, not of the product: a school that installs Cosmic LMS never sees this
 * banner, and translation files it does ship should not carry marketing copy
 * about a tour it will never run.
 */
import type { Locale } from '@/constants/locales'

interface DemoStrings {
  banner: string
  bannerRole: Record<'student' | 'teacher' | 'admin', string>
  switchRole: string
  exit: string
  ctaTitle: string
  ctaText: string
  ctaButton: string
  pickTitle: string
  pickText: string
  pickStudent: string
  pickStudentHint: string
  pickTeacher: string
  pickTeacherHint: string
  pickAdmin: string
  pickAdminHint: string
  backToSite: string
}

const EN: DemoStrings = {
  banner: 'Demo — the data is invented, and nothing you do here leaves this tab.',
  bannerRole: { student: 'Seat: student', teacher: 'Seat: teacher', admin: 'Seat: admin' },
  switchRole: 'Change seat',
  exit: 'Leave the demo',
  ctaTitle: 'Run this on your own courses',
  ctaText:
    'Everything you just clicked is the real product — only the server behind it was invented. Create a school and put your own material in it.',
  ctaButton: 'Create a school',
  pickTitle: 'Pick a seat',
  pickText:
    'Cosmic LMS looks different depending on who is signed in. Choose whose day you want to see — you can switch at any point without losing your place.',
  pickStudent: 'Student',
  pickStudentHint: 'A lesson with video, text, a quiz, a live SQL task and homework.',
  pickTeacher: 'Teacher',
  pickTeacherHint: 'The review queue, grading criteria and the course editor.',
  pickAdmin: 'Administrator',
  pickAdminHint: 'The school dashboard: students, progress, analytics.',
  backToSite: 'Back to the site',
}

const RU: DemoStrings = {
  banner: 'Демо — данные выдуманы, ничего из сделанного здесь не покидает эту вкладку.',
  bannerRole: { student: 'Роль: студент', teacher: 'Роль: преподаватель', admin: 'Роль: администратор' },
  switchRole: 'Сменить роль',
  exit: 'Выйти из демо',
  ctaTitle: 'Запустите это на своих курсах',
  ctaText:
    'Всё, что вы кликали — настоящий продукт, выдуман только сервер за ним. Заведите школу и загрузите свой материал.',
  ctaButton: 'Создать школу',
  pickTitle: 'Выберите роль',
  pickText:
    'Cosmic LMS выглядит по-разному в зависимости от того, кто вошёл. Выберите, чей день посмотреть — роль можно сменить в любой момент, не теряя места.',
  pickStudent: 'Студент',
  pickStudentHint: 'Урок с видео, текстом, тестом, живым SQL-заданием и домашкой.',
  pickTeacher: 'Преподаватель',
  pickTeacherHint: 'Очередь проверки, критерии оценки и редактор курса.',
  pickAdmin: 'Администратор',
  pickAdminHint: 'Панель школы: студенты, прогресс, аналитика.',
  backToSite: 'Вернуться на сайт',
}

export function demoStrings(locale: Locale): DemoStrings {
  return locale === 'ru' ? RU : EN
}
