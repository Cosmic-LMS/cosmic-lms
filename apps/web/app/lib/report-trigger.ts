// Decoupled trigger for the "Report a problem" modal hosted by the internal plugin.
// Open-core code dispatches an event; the internal plugin (if present) listens
// and opens its modal. If the plugin is absent, the event is a silent no-op.

export type ReportCategory = 'bug' | 'typo' | 'question' | 'idea' | 'urgent'

export interface ReportTriggerDetail {
  defaultCategory?: ReportCategory
  description?: string
  blockId?: string | number
  blockType?: string
  context?: { lessonId?: number; sectionId?: number }
}

export const REPORT_TRIGGER_EVENT = 'cosmic:open-report'

export function triggerReportProblem(detail: ReportTriggerDetail = {}): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<ReportTriggerDetail>(REPORT_TRIGGER_EVENT, { detail }))
}
