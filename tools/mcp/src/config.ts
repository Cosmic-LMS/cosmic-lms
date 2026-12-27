/**
 * Configuration, loaded from the environment.
 *
 * The MCP client (Claude Code / Claude Desktop) launches this server with an
 * arbitrary working directory, so the runtime's own cwd-based `.env` loading
 * cannot be relied on. We therefore read `tools/mcp/.env` relative to *this
 * file* and let real environment variables win over it.
 */

import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Minimal `.env` parser — enough for `KEY=value`, `export KEY=value`, quoted
 * values and `#` comments. Avoids a dependency for a dozen lines of work.
 */
function loadDotEnv(path: string): void {
  if (!existsSync(path)) return
  let raw: string
  try {
    raw = readFileSync(path, 'utf8')
  } catch {
    return
  }
  for (const line of raw.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(trimmed)
    if (!match) continue
    const [, key, rawValue] = match
    // Real env vars take precedence, so a one-off override needs no file edit.
    if (process.env[key] !== undefined) continue
    let value = rawValue.trim()
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length > 1) ||
      (value.startsWith("'") && value.endsWith("'") && value.length > 1)
    ) {
      value = value.slice(1, -1)
    } else {
      // Strip trailing inline comments only on unquoted values.
      value = value.replace(/\s+#.*$/, '')
    }
    process.env[key] = value
  }
}

loadDotEnv(join(PKG_ROOT, '.env'))

export interface SshTunnelConfig {
  host: string
  user: string
  identityFile?: string
  /** `localPort:remoteHost:remotePort`, as passed to `ssh -L`. */
  forward: string
  localPort: number
}

export interface Config {
  databaseUrl: string
  /** When set, every query is scoped to this tenant. */
  tenantId?: string
  tunnel?: SshTunnelConfig
  embeddings?: {
    apiKey: string
    model: string
    baseUrl?: string
    relayKey?: string
    dimension: number
  }
  defaultLimit: number
}

function parseTunnel(): SshTunnelConfig | undefined {
  const host = process.env.COSMIC_SSH_HOST
  const forward = process.env.COSMIC_SSH_FORWARD
  if (!host || !forward) return undefined

  const localPort = Number(forward.split(':')[0])
  if (!Number.isFinite(localPort)) {
    throw new Error(
      `COSMIC_SSH_FORWARD must look like "5433:10.0.0.1:5432", got "${forward}"`,
    )
  }

  return {
    host,
    user: process.env.COSMIC_SSH_USER || 'root',
    identityFile: process.env.COSMIC_SSH_KEY,
    forward,
    localPort,
  }
}

export function loadConfig(): Config {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is not set. Copy tools/mcp/.env.example to tools/mcp/.env and fill it in.',
    )
  }

  // Semantic search reuses the vector index the AI module builds. Without a key
  // the server still starts — that tool simply reports itself unavailable.
  const apiKey = process.env.AI_API_KEY
  const embeddings = apiKey
    ? {
        apiKey,
        model: process.env.AI_EMBEDDING_MODEL || 'gemini-embedding-001',
        baseUrl: process.env.AI_BASE_URL,
        relayKey: process.env.AI_RELAY_KEY,
        dimension: Number(process.env.AI_EMBEDDING_DIMENSION || 768),
      }
    : undefined

  return {
    databaseUrl,
    tenantId: process.env.COSMIC_TENANT_ID,
    tunnel: parseTunnel(),
    embeddings,
    defaultLimit: Number(process.env.COSMIC_MCP_DEFAULT_LIMIT || 20),
  }
}
