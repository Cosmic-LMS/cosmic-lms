#!/usr/bin/env bun
/**
 * Cosmic LMS MCP server — read-only access to course content for AI assistants.
 *
 * Transport is stdio, so **stdout belongs to the protocol**: all diagnostics go
 * to stderr. Run with `--check` to verify configuration without an MCP client.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { loadConfig } from './config.ts'
import { Db } from './db.ts'
import { registerTools } from './tools.ts'
import { ensureTunnel, type Tunnel } from './tunnel.ts'

const VERSION = '0.1.0'

async function main(): Promise<void> {
  const cfg = loadConfig()
  const checkOnly = process.argv.includes('--check')

  let tunnel: Tunnel | undefined
  if (cfg.tunnel) {
    tunnel = await ensureTunnel(cfg.tunnel)
  }

  const db = new Db(cfg)

  // Tear down in reverse order, and only tear down what we own: an SSH forward
  // that was already running when we started is somebody else's to close.
  let shuttingDown = false
  const shutdown = async (code = 0) => {
    if (shuttingDown) return
    shuttingDown = true
    try {
      await db.close()
    } catch (err) {
      console.error('[shutdown] db close failed:', err)
    }
    if (tunnel?.started) tunnel.close()
    process.exit(code)
  }

  process.on('SIGINT', () => void shutdown(0))
  process.on('SIGTERM', () => void shutdown(0))

  if (checkOnly) {
    const courses = await db.listCourses(true)
    const vectors = await db.hasVectorIndex()
    const readOnly = await db.isReadOnly()
    console.error('[check] connection OK')
    console.error(
      `[check] session read-only: ${readOnly ? 'yes' : 'NO — writes are not blocked at the session level!'}`,
    )
    console.error(`[check] courses visible: ${courses.length}`)
    console.error(`[check] tenant filter: ${cfg.tenantId ?? '(none — all tenants)'}`)
    console.error(
      `[check] semantic search: ${
        !cfg.embeddings
          ? 'off (AI_API_KEY not set)'
          : vectors
            ? 'on'
            : 'off (content_chunks table missing)'
      }`,
    )
    for (const c of courses.slice(0, 10)) {
      console.error(`[check]   #${c.id} ${c.title} — ${c.lessonCount} уроков`)
    }
    await shutdown(0)
    return
  }

  const server = new McpServer(
    { name: 'cosmic-lms', version: VERSION },
    {
      instructions:
        'Read-only access to a Cosmic LMS course library. Call list_courses first to see what exists, ' +
        'then search_semantic for concepts or search_text for exact terms, then get_lesson for the full ' +
        'rendered material. Transcripts carry the spoken, conversational version of a lesson.',
    },
  )

  registerTools(server, db, cfg)

  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error(`[mcp] cosmic-lms ${VERSION} ready (read-only)`)
}

main().catch(err => {
  console.error('[fatal]', err instanceof Error ? err.message : err)
  process.exit(1)
})
