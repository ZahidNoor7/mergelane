// A stand-in for mergelane-daemon's control socket, for the promo captures only: protocol v1 (the
// same envelope as app/e2e/fakeDaemon.ts), answering with the three demo networks. It never touches
// routes; the app only reads what it says.

import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { PROTOCOL_VERSION } from '../../shared/daemon-api'
import { MB, NETWORKS } from './demo'

export interface DemoDaemon {
  path: string
  state: 'on' | 'off'
  close: () => Promise<void>
}

export async function startDemoDaemon(): Promise<DemoDaemon> {
  // macOS caps socket paths at 104 bytes, so a short folder under /tmp, removed on close.
  const dir = mkdtempSync('/tmp/mlpromo-')
  const daemon: DemoDaemon = { path: join(dir, 's'), state: 'off', close: async () => {} }
  const since = new Date(Date.now() - 42 * 60_000).toISOString()
  const server = createServer((socket) => {
    let buffer = ''
    socket.setEncoding('utf8')
    socket.on('error', () => {})
    socket.on('data', (chunk: string) => {
      buffer += chunk
      let newline: number
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const request = JSON.parse(buffer.slice(0, newline))
        buffer = buffer.slice(newline + 1)
        const v = PROTOCOL_VERSION
        const ok = (result: unknown): string => JSON.stringify({ v, id: request.id, ok: true, result })
        const status = {
          state: daemon.state,
          since,
          version: 'demo',
          protocol: v,
          autoResume: false,
          stickySites: true
        }
        let line: string
        switch (request.method) {
          case 'status':
            line = ok(status)
            break
          case 'enable':
            daemon.state = 'on'
            line = ok({ ...status, state: 'on' })
            break
          case 'disable':
            daemon.state = 'off'
            line = ok({ ...status, state: 'off' })
            break
          case 'events':
            line = ok({ events: [] })
            break
          case 'links':
            line = ok({
              links: NETWORKS.map((n, i) => ({
                name: n.id,
                index: 4 + i,
                ipv4: `192.168.${10 + i}.24`,
                up: true,
                state: 'up'
              }))
            })
            break
          case 'stats':
            line = ok({
              at: new Date().toISOString(),
              links: NETWORKS.map((n, i) => {
                const rx = daemon.state === 'on' ? Math.round(n.speed * [0.41, 0.36, 0.44][i]) : 0
                return {
                  name: n.id,
                  rxBps: rx * 8,
                  txBps: Math.round(rx * 0.6),
                  linkRxBps: rx * 8 + 80_000,
                  linkTxBps: Math.round(rx * 0.6) + 20_000,
                  activeFlows: daemon.state === 'on' ? [9, 4, 14][i] : 0,
                  totalFlows: [212, 87, 341][i],
                  weight: [0.32, 0.14, 0.54][i],
                  failed: 0
                }
              })
            })
            break
          default:
            line = JSON.stringify({
              v,
              id: request.id,
              ok: false,
              error: { code: 'UNKNOWN_METHOD', message: 'unknown' }
            })
        }
        socket.write(`${line}\n`)
      }
    })
  })
  await new Promise<void>((resolve) => server.listen(daemon.path, resolve))
  daemon.close = () =>
    new Promise((resolve) =>
      server.close(() => {
        rmSync(dir, { recursive: true, force: true })
        resolve()
      })
    )
  void MB
  return daemon
}
