import { env } from '../config/env'
import fs from 'fs'
import path from 'path'
import { paths } from './paths'

export interface EditionInfo {
  edition: 'community' | 'cloud'
  version: string
  features: string[]
  cloudModulePresent: boolean
}

let cachedEditionInfo: EditionInfo | null = null

/**
 * Get information about the current edition of CosmicLMS
 * Result is cached after first call since edition info never changes at runtime.
 *
 * @returns EditionInfo with edition type, version, available features, and cloud module presence
 */
export function getEditionInfo(): EditionInfo {
  if (cachedEditionInfo) return cachedEditionInfo

  // Read version from package.json
  const packageJsonPath = path.join(paths.API_ROOT, 'package.json')
  let version = '0.0.0'

  try {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'))
    version = packageJson.version || '0.0.0'
  } catch {
    console.warn('Could not read package.json version at', packageJsonPath)
  }

  // Check if cloud module exists
  const cloudModulePath = path.join(paths.CLOUD_API, 'index.ts')
  const cloudModulePresent = fs.existsSync(cloudModulePath)

  // Core features - always available
  const coreFeatures = [
    'auth',
    'courses',
    'lessons',
    'sections',
    'progress',
    'enrollments',
    'homework',
    'assignments',
    'career-graph',
    'content-editor',
  ]

  // Optional open-source features
  const optionalFeatures = [
    'gamification',
    'certificates',
  ]

  // Cloud-only features (placeholder for future development)
  const cloudFeatures = env.CLOUD_EDITION && cloudModulePresent ? [
    // Add cloud features here as they are implemented:
    // 'billing',
    // 'advanced-analytics',
    // 'white-label',
    // 'sso',
    // 'api-access',
  ] : []

  cachedEditionInfo = {
    edition: env.CLOUD_EDITION && cloudModulePresent ? 'cloud' : 'community',
    version,
    features: [...coreFeatures, ...optionalFeatures, ...cloudFeatures],
    cloudModulePresent,
  }

  return cachedEditionInfo
}

/**
 * Check if cloud edition is active and available
 *
 * @returns true if cloud module is present and CLOUD_EDITION=true
 */
export function isCloudEditionActive(): boolean {
  const info = getEditionInfo()
  return info.edition === 'cloud' && info.cloudModulePresent
}
