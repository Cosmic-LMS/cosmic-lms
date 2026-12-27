'use client'

/**
 * Plugin initialization — conditionally registers AI components into slots.
 * Called once at app startup. If AI module is unavailable, slots stay empty.
 */

import { registerSlot, registerProvider } from './plugin-slots'

let initialized = false

interface InitOptions {
  /**
   * Leaves every AI plugin unregistered. The demo runs on fixtures and has no
   * model behind it: an assistant that cannot answer is worse than an absent
   * one, and the AI module is a submodule the open-core build does not even
   * ship.
   */
  withoutAi?: boolean
}

export function initializePlugins({ withoutAi = false }: InitOptions = {}) {
  if (initialized) return
  initialized = true

  // Feature flag: set NEXT_PUBLIC_AI_ENABLED=false to hide AI features (tutor + precheck)
  const aiEnabled = process.env.NEXT_PUBLIC_AI_ENABLED !== 'false' && !withoutAi

  try {
    if (withoutAi) throw new Error('AI plugins skipped')
    // Widget stays registered even when AI is disabled — it hosts the Support tab
    // and hides Jivo. The AI/assistant tab itself is gated inside TutorChat.
    // Dynamically import AI components (they live in apps/web due to Turbopack constraint)
    const { TutorChatWidget } = require('@/app/components/TutorChatWidget')
    const { TutorProvider } = require('@/app/components/TutorChatContext')

    // Register tutor provider to wrap the app
    registerProvider(TutorProvider)

    // Register tutor FAB widget into layout slot
    registerSlot('layout.fab', TutorChatWidget)
  } catch {
    // AI components not available — slots remain empty (community build)
  }

  try {
    if (!aiEnabled) throw new Error('AI disabled via NEXT_PUBLIC_AI_ENABLED')
    const { AiPrecheckChat } = require('@/app/components/AiPrecheckChat')

    // Register AI pre-check into homework and task slots
    registerSlot('homework.precheck', AiPrecheckChat)
    registerSlot('task.precheck', AiPrecheckChat)
  } catch {
    // AI chat not available
  }

  try {
    const { authFetch } = require('@/lib/auth-fetch')
    const { initInternalPlugin } = require('@internal/web/init')
    void initInternalPlugin({
      registerSlot,
      authFetch,
      apiUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001',
    }).catch(() => {})
  } catch {
    // Optional plugin not present in this build.
  }
}
