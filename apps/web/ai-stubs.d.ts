// Type declarations for AI module (community build stubs)
declare module '@ai/web/api' {
  export type InaccessibleLink = { url: string; reason?: string }
  export function createAiApi(...args: any[]): {
    checkAiEnabled: (...args: any[]) => Promise<boolean>
    streamPrecheck: (...args: any[]) => Promise<void>
    getTutorConversations: (...args: any[]) => Promise<any[]>
    getTutorConversation: (...args: any[]) => Promise<any>
    streamTutorChat: (...args: any[]) => Promise<void>
    indexCourse: (...args: any[]) => Promise<void>
    getSubtitleUrl: (...args: any[]) => Promise<string | null>
    submitTutorFeedback: (...args: any[]) => Promise<{ success: boolean; feedback: string | null }>
    getTutorStats: (...args: any[]) => Promise<{ weekly: any[]; reasons: any[] }>
    getTutorInbox: (...args: any[]) => Promise<{ items: any[]; nextCursor: string | null }>
    updateTutorReview: (...args: any[]) => Promise<{ id: string; review: any }>
  }
}

declare module '@ai/messages/*' {
  const messages: Record<string, unknown>
  export default messages
}

declare module '@ai/web/components/TutorInboxTable' {
  export const TutorInboxTable: (...args: any[]) => any
}
