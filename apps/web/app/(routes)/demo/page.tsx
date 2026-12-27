/**
 * The front door of the demo: pick whose seat to sit in.
 *
 * The product looks materially different from each of the three seats — a
 * student never sees the review queue, an administrator never opens a lesson to
 * study it — so dropping every visitor into one of them would misrepresent the
 * product to two thirds of the people who came to look.
 */
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { isLocale, type Locale } from '@/constants/locales'
import { LanguageSwitcher } from '@/app/components/LanguageSwitcher'
import { demoStrings } from '@/app/demo/strings'
import { DEMO_ROLES, demoEnabled } from '@/app/demo/config'

export const metadata: Metadata = {
  title: 'Demo',
  // A tour is not a page anybody should reach from a search result
  robots: { index: false, follow: false },
}

export default async function DemoPickerPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>
}) {
  // Not "disabled" but absent: a deployment without a demo should look like one
  // that never had the feature.
  if (!demoEnabled()) notFound()

  // The landing pages know which language they are written in, and the visitor
  // arriving from the English one should not be met in Russian just because
  // their browser asks for it. An explicit ?lang wins over the negotiated
  // locale; without it nothing changes.
  const { lang } = await searchParams
  const locale: Locale = isLocale(lang) ? lang : ((await getLocale()) as Locale)
  const s = demoStrings(locale)

  const seats = {
    student: { title: s.pickStudent, hint: s.pickStudentHint },
    teacher: { title: s.pickTeacher, hint: s.pickTeacherHint },
    admin: { title: s.pickAdmin, hint: s.pickAdminHint },
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      {/* The front door of the demo is where the language gets decided: a
          visitor arriving from the English landing on a Russian browser lands
          on Russian copy and, without this, has no way back. */}
      <LanguageSwitcher />
      <h1 className="text-3xl font-semibold text-white">{s.pickTitle}</h1>
      <p className="mt-3 max-w-xl leading-relaxed text-slate-400">{s.pickText}</p>

      <div className="mt-10 grid gap-4">
        {DEMO_ROLES.map((role) => (
          <a
            key={role}
            href={`/demo/start?role=${role}${isLocale(lang) ? `&lang=${lang}` : ''}`}
            className="group rounded-2xl border border-slate-800 bg-slate-900/40 p-6 transition hover:border-indigo-500/40 hover:bg-slate-900/70"
          >
            <span className="text-lg font-medium text-white group-hover:text-indigo-200">
              {seats[role].title}
            </span>
            <span className="mt-1.5 block text-sm leading-relaxed text-slate-400">
              {seats[role].hint}
            </span>
          </a>
        ))}
      </div>

      <p className="mt-10 text-sm text-slate-500">{s.banner}</p>
    </main>
  )
}
