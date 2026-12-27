'use client'

import { useEffect } from 'react'
import { initializePlugins } from '@/app/lib/plugin-init'

/**
 * Initializes all plugins on first render.
 * Must be placed inside the provider tree but before any PluginSlot usage.
 */
export function PluginInitializer({ withoutAi = false }: { withoutAi?: boolean }) {
  useEffect(() => {
    initializePlugins({ withoutAi })
  }, [withoutAi])
  return null
}
