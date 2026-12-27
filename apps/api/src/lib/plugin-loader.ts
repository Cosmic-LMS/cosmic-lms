/**
 * Plugin loader - discovers and initializes platform plugins.
 */

import type { Hono } from 'hono'
import type { PluginManifest, PluginContext, DownloadVideoFn } from './plugin-types'
import { createPlatformServices } from './services/index'
import path from 'path'
import { paths } from './paths'

interface LoadPluginsOpts {
  authMiddleware: any
  prisma: any
  downloadVideo?: DownloadVideoFn
}

/**
 * Discover and load all plugin manifests.
 * Graceful degradation: if a plugin fails to load, it is skipped.
 */
export async function loadPlugins(
  app: Hono,
  opts: LoadPluginsOpts,
): Promise<string[]> {
  const services = createPlatformServices(opts.prisma, opts.downloadVideo)
  const ctx: PluginContext = {
    app,
    services,
    authMiddleware: opts.authMiddleware,
  }

  const loaded: string[] = []

  const pluginPaths = [
    path.join(paths.AI_SRC, 'manifest.ts'),
    path.join(paths.PAYMENTS_SRC, 'manifest.ts'),
    path.join(paths.INTERNAL_SRC, 'manifest.ts'),
  ]

  for (const manifestPath of pluginPaths) {
    try {
      const mod = await import(manifestPath)
      // Find the first export that looks like a PluginManifest
      const manifest: PluginManifest | undefined =
        Object.values(mod).find(
          (v: any) => v && typeof v === 'object' && v.id && typeof v.registerRoutes === 'function'
        ) as PluginManifest | undefined

      if (!manifest?.id || !manifest?.registerRoutes) {
        console.warn(`⚠️ Invalid plugin manifest at ${manifestPath}`)
        continue
      }

      manifest.registerRoutes(ctx)
      loaded.push(manifest.id)
      console.log(`🔌 Plugin loaded: ${manifest.name} v${manifest.version}`)
    } catch (err) {
      console.warn(`⚠️ Plugin not loaded from ${manifestPath}:`, (err as Error)?.message || err)
    }
  }

  return loaded
}
