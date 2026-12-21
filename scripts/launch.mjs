// 启动器在项目根目录运行。首次使用源码时调用同一套安装脚本。
import { execFile, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'

const settings = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {}
const port = Number(process.env.PORT || settings.PORT || 4173)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('请检查 .env 中的 PORT。端口必须为 1 至 65535 的整数。')
  process.exit(1)
}
const url = 'http://127.0.0.1:' + port + '/'
const windows = process.platform === 'win32'

function hasBuild() {
  if (!existsSync('dist/server.mjs') || !existsSync('dist/public/index.html')) return false
  const html = readFileSync('dist/public/index.html', 'utf8')
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)]
  return assets.length > 0 && assets.every(([, file]) => existsSync('dist/public' + file))
}

function prepare() {
  if (hasBuild()) return
  console.log('首次启动或缺少构建文件，正在安装依赖并构建。此步骤通常需要联网。')
  const run = windows ? ['cmd.exe', '/d', '/c', 'install.cmd'] : ['/bin/sh', './install.sh']
  const result = spawnSync(run[0], run.slice(1), {
    stdio: 'inherit',
    env: { ...process.env, CIRCUITMIND_INSTALL_FROM_START: '1' },
  })
  if (result.status !== 0 || !hasBuild()) {
    console.error('构建未完成。请检查 Node.js、npm 和网络，解决上方错误后重新启动。')
    process.exit(1)
  }
}

async function status() {
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(1200) })
    if (
      response.ok &&
      response.headers.get('content-type')?.includes('text/html') &&
      (await response.text()).includes('<title>CircuitMind AI · AI电工电子虚拟实验室</title>')
    ) {
      return 'ready'
    }
    return 'other'
  } catch (error) {
    return error.cause?.code === 'ECONNREFUSED' ? 'unused' : 'other'
  }
}

let state = await status()
if (state === 'unused') {
  prepare()
  console.log('正在启动 CircuitMind AI，请保留这个窗口。按 Ctrl+C 停止服务。')
  // 直接在当前进程运行服务。关闭终端或按 Control+C 时一并停止。
  await import('../dist/server.mjs')
  for (let i = 0; i < 40; i++) {
    await delay(100)
    state = await status()
    if (state !== 'unused' || process.exitCode) break
  }
} else if (state === 'ready') {
  console.log('实验室已经在运行，正在重新打开页面。')
}
if (state === 'ready') {
  console.log('实验室网址  ' + url)
  if (process.argv.includes('--open-browser') && process.env.CIRCUITMIND_NO_OPEN !== '1') {
    const onOpen = (error) => {
      if (error) console.log('未能自动打开浏览器，请点击或复制上方网址。')
    }
    if (windows) {
      execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], onOpen)
    } else if (process.platform === 'darwin') {
      execFile('/usr/bin/open', [url], onOpen)
    }
  }
} else {
  console.error(
    state === 'other'
      ? '端口 ' + port + ' 未返回实验室页面。请检查是否有其他程序占用该端口。'
      : '实验室未能启动，请检查上方提示。',
  )
  process.exitCode = 1
}
