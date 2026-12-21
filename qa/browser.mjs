import assert from 'node:assert/strict'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

// 绕过会加载 .env 的服务入口。空密钥提供离线模式，同时禁止传输层访问任何模型。
export async function runOffline(run) {
  const { createApp } = await import('../server/createApp.ts')
  const denyModel = async () => {
    throw new Error('浏览器验收禁止访问模型服务。')
  }
  const app = createApp(
    undefined,
    denyModel,
    fileURLToPath(new URL('../dist/public/', import.meta.url)),
  )
  let browser
  try {
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    const url = 'http://127.0.0.1:' + app.address().port
    const edge = process.env.EDGE_BIN
    browser = await chromium.launch({
      ...(edge ? { executablePath: edge } : { channel: 'msedge' }),
      headless: true,
    })
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      serviceWorkers: 'block',
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') console.error(message.text())
    })
    await page.context().route('**/*', (route) => {
      const request = new URL(route.request().url())
      if (request.origin === url) return route.continue()
      errors.push('拦截非本地请求')
      return route.abort()
    })
    await run({ browser, page, url })
    assert.deepEqual(errors, [], '验收出现网页异常或外部请求')
  } finally {
    try {
      await browser?.close()
    } finally {
      app.close()
      app.closeAllConnections()
    }
  }
}
