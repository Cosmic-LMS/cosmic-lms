/**
 * Optional SSH tunnel to the database.
 *
 * Production databases are usually not exposed to the internet, so the server
 * can open its own `ssh -L` forward on startup. If the local port is *already*
 * listening — the developer keeps a tunnel of their own open — we attach to it
 * and leave it alone: we only ever tear down a tunnel we started ourselves.
 */

import { spawn, type ChildProcess } from 'node:child_process'
import net from 'node:net'
import type { SshTunnelConfig } from './config.ts'

export interface Tunnel {
  /** False when an existing forward was reused. */
  started: boolean
  close: () => void
}

const CONNECT_TIMEOUT_MS = 1000
const READY_TIMEOUT_MS = 20_000
const POLL_INTERVAL_MS = 250

function isPortOpen(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise(resolve => {
    const socket = new net.Socket()
    const done = (result: boolean) => {
      socket.removeAllListeners()
      socket.destroy()
      resolve(result)
    }
    socket.setTimeout(CONNECT_TIMEOUT_MS)
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
    socket.connect(port, host)
  })
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export async function ensureTunnel(cfg: SshTunnelConfig): Promise<Tunnel> {
  if (await isPortOpen(cfg.localPort)) {
    console.error(`[tunnel] port ${cfg.localPort} already open — reusing existing forward`)
    return { started: false, close: () => {} }
  }

  const args = [
    '-N',
    '-T',
    // Fail loudly instead of sitting on a half-open session that never forwards.
    '-o', 'ExitOnForwardFailure=yes',
    '-o', 'ServerAliveInterval=30',
    '-o', 'ServerAliveCountMax=3',
    // The server runs unattended: never stop to ask about an unknown host key.
    '-o', 'BatchMode=yes',
    '-L', cfg.forward,
  ]
  if (cfg.identityFile) args.push('-i', cfg.identityFile)
  args.push(`${cfg.user}@${cfg.host}`)

  console.error(`[tunnel] ssh ${args.join(' ')}`)
  // stdout is the MCP transport — the child must never write to it.
  const child: ChildProcess = spawn('ssh', args, { stdio: ['ignore', 'ignore', 'pipe'] })
  child.stderr?.on('data', chunk => process.stderr.write(`[tunnel] ${chunk}`))

  let exited = false
  let exitInfo = ''
  child.once('exit', (code, signal) => {
    exited = true
    exitInfo = `code=${code} signal=${signal}`
  })

  const deadline = Date.now() + READY_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (exited) {
      throw new Error(
        `SSH tunnel exited before the forward came up (${exitInfo}). ` +
          `Check COSMIC_SSH_* settings and that your key is authorised on ${cfg.host}.`,
      )
    }
    if (await isPortOpen(cfg.localPort)) {
      console.error(`[tunnel] up on 127.0.0.1:${cfg.localPort}`)
      return {
        started: true,
        close: () => {
          if (!child.killed) child.kill('SIGTERM')
        },
      }
    }
    await sleep(POLL_INTERVAL_MS)
  }

  child.kill('SIGTERM')
  throw new Error(
    `SSH tunnel did not open 127.0.0.1:${cfg.localPort} within ${READY_TIMEOUT_MS / 1000}s.`,
  )
}
