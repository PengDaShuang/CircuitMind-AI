// 复制构建产物到独立目录，只传本次测试所需的环境。避免误用用户 .env 和现有服务。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

test('源码构建后的本机启动、静态资源、离线接口与重复启动', { timeout: 30000 }, async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'CircuitMind 测试-'))
  const children = []
  t.after(async () => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        const stopped = once(child, 'exit')
        child.kill()
        await stopped
      }
    }
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 })
  })
  await cp('dist', join(cwd, 'dist'), { recursive: true })
  await cp('scripts', join(cwd, 'scripts'), { recursive: true })
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  await new Promise((resolve) => probe.close(resolve))
  const base = 'http://127.0.0.1:' + port
  let log = ''
  function launch() {
    const child = spawn(process.execPath, ['scripts/launch.mjs', '--open-browser'], {
      cwd,
      env: {
        ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {}),
        PORT: String(port),
        CIRCUITMIND_NO_OPEN: '1',
      },
    })
    children.push(child)
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (data) => {
        log += data
      })
    }
    return child
  }
  const main = launch()
  for (let i = 0; i < 100 && !log.includes('实验室网址') && main.exitCode === null; i++) await wait(75)
  assert.match(log, /实验室网址/, log)
  assert.equal(main.exitCode, null, log)
  const home = await fetch(base)
  assert.equal(home.status, 200)
  const html = await home.text()
  assert.ok(html.includes('CircuitMind AI'))
  const assets = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1])
  for (const ext of ['.js', '.css', '.svg']) assert.ok(assets.some((a) => a.endsWith(ext)))
  for (const asset of assets)
    assert.equal((await fetch(base + asset, { method: 'HEAD' })).status, 200, asset)
  assert.equal((await (await fetch(base + '/api/config')).json()).configured, false)
  for (const path of ['/api/chat', '/api/generate']) {
    assert.equal((await fetch(base + path, { method: 'POST' })).status, 503)
  }
  const [code] = await once(launch(), 'close')
  assert.equal(code, 0, log)
  assert.match(log, /已经在运行/)
  assert.equal(main.exitCode, null)
})
