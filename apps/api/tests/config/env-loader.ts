// Common environment file loader for tests

import { readFileSync, existsSync } from 'fs'
import { join } from 'path'

/**
 * Loads environment variables from .env file
 * @param overwriteExisting - Whether to overwrite existing env variables (default: false)
 */
export function loadEnvFile(overwriteExisting: boolean = false): void {
  // Find .env file relative to project root (apps/api/)
  // This works whether called from tests/setup.ts or tests/integration/setup.ts
  // @ts-ignore - import.meta.dir is available in Bun
  const currentDir = import.meta.dir || __dirname
  // From tests/config/ -> go up to tests/ -> go up to api/ -> find .env
  const envPath = join(currentDir, '..', '..', '.env')
  
  if (!existsSync(envPath)) {
    return
  }

  const envContent = readFileSync(envPath, 'utf-8')
  
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim()
    if (trimmed && !trimmed.startsWith('#')) {
      const match = trimmed.match(/^([^=]+)=(.*)$/)
      if (match && match[1] && match[2]) {
        const [, key, value] = match
        const cleanValue = value.replace(/^["']|["']$/g, '')
        
        if (overwriteExisting || !process.env[key]) {
          process.env[key] = cleanValue
        }
      }
    }
  }
}

