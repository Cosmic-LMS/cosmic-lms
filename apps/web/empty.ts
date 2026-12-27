// Stub file for cloud/ai edition imports in community build
export default null
export const CloudProviders = ({ children }: { children: React.ReactNode }) => children
export const register = () => {}
export const onRequestError = () => {}
export const reportError = () => {}

// AI module stubs
const noop = () => {}
const asyncNoop = async (..._args: any[]) => {}
export type InaccessibleLink = { url: string; reason?: string }
export const createAiApi = (..._args: any[]) => ({
  checkAiEnabled: async (..._args: any[]): Promise<boolean> => false,
  streamPrecheck: asyncNoop,
  getTutorConversations: async (..._args: any[]): Promise<any[]> => [],
  getTutorConversation: async (..._args: any[]): Promise<any> => null,
  streamTutorChat: asyncNoop,
  indexCourse: asyncNoop,
  getSubtitleUrl: async (..._args: any[]): Promise<string | null> => null,
  submitTutorFeedback: async (..._args: any[]): Promise<{ success: boolean; feedback: string | null }> => ({ success: false, feedback: null }),
  getTutorStats: async (..._args: any[]): Promise<{ weekly: any[]; reasons: any[] }> => ({ weekly: [], reasons: [] }),
  getTutorInbox: async (..._args: any[]): Promise<{ items: any[]; nextCursor: string | null }> => ({ items: [], nextCursor: null }),
  updateTutorReview: async (..._args: any[]): Promise<{ id: string; review: any }> => ({ id: '', review: null }),
})

// Optional plugins — community fallback
export const initInternalPlugin = async (..._args: any[]): Promise<void> => {}

// AI submodule UI component stub
export const TutorInboxTable = (..._args: any[]) => null
export const AiTab = null
