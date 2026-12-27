/**
 * Every line of demo prose, in both languages at once.
 *
 * The pair lives on adjacent lines rather than in two files. A second file
 * holding the English copy drifts on the first edit, and the visitor notices
 * before the author does — a Russian lesson title above an English lesson body
 * is the kind of seam that makes a whole product look unfinished.
 */
import type { Locale } from '@/constants/locales'

export type Text = Record<Locale, string>

/** Resolve one pair. Kept trivial so fixtures read as data, not as code. */
export function pick(text: Text, locale: Locale): string {
  return text[locale]
}

export const t = (en: string, ru: string): Text => ({ en, ru })
