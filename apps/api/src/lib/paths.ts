import path from 'path'

/**
 * Absolute path resolution for monorepo
 *
 * This prevents issues with relative path imports across packages
 * by using absolute paths from the project root.
 */

const PROJECT_ROOT = path.resolve(__dirname, '../../../../')

export const paths = {
  // API paths
  API_ROOT: path.join(PROJECT_ROOT, 'apps/api'),
  API_SRC: path.join(PROJECT_ROOT, 'apps/api/src'),

  // Web paths
  WEB_ROOT: path.join(PROJECT_ROOT, 'apps/web'),

  // Cloud paths
  CLOUD_ROOT: path.join(PROJECT_ROOT, 'cloud'),
  CLOUD_API: path.join(PROJECT_ROOT, 'cloud/api'),
  CLOUD_STORAGE: path.join(PROJECT_ROOT, 'cloud/api/storage'),
  CLOUD_EMAIL: path.join(PROJECT_ROOT, 'cloud/api/email'),
  CLOUD_CONFIG: path.join(PROJECT_ROOT, 'cloud/api/config'),

  // Lambda paths
  LAMBDA_ROOT: path.join(PROJECT_ROOT, 'cloud/lambda'),
  LAMBDA_BANDWIDTH_TRACKER: path.join(PROJECT_ROOT, 'cloud/lambda/bandwidth-tracker'),

  // Package paths
  PACKAGES_ROOT: path.join(PROJECT_ROOT, 'packages'),

  // AI paths
  AI_ROOT: path.join(PROJECT_ROOT, 'packages/ai'),
  AI_SRC: path.join(PROJECT_ROOT, 'packages/ai/src'),

  // Payments paths
  PAYMENTS_ROOT: path.join(PROJECT_ROOT, 'packages/payments'),
  PAYMENTS_SRC: path.join(PROJECT_ROOT, 'packages/payments/src'),

  // Internal (school-specific) paths
  INTERNAL_ROOT: path.join(PROJECT_ROOT, 'packages/internal'),
  INTERNAL_SRC: path.join(PROJECT_ROOT, 'packages/internal/src'),
}

/**
 * Resolve absolute path to cloud module
 * Safe dynamic import helper
 */
export function resolveCloudModule(modulePath: string): string {
  return path.join(paths.CLOUD_ROOT, modulePath)
}

/**
 * Check if path exists (for debugging)
 */
export function debugPath(name: string, filePath: string): void {
  const fs = require('fs')
  const exists = fs.existsSync(filePath)
  console.log(`[paths] ${name}: ${filePath} (${exists ? '✓' : '✗'})`)
}
