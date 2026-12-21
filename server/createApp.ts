import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile, realpath } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { ApiError, ask, defaults, readConfig, record, type Config } from './agent.ts'

const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
}
function json(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(value))
}

async function requestBody(req: IncomingMessage) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new ApiError(415, '请提交 JSON 格式数据。')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 256 * 1024) throw new ApiError(413, '请求过大，请缩短对话。')
    chunks.push(chunk)
  }
  try {
    const result = JSON.parse(Buffer.concat(chunks).toString())
    if (record(result)) return result
  } catch {
    /* 所有解析错误统一处理，避免回显密钥。 */
  }
  throw new ApiError(400, '请求必须是有效的 JSON 对象。')
}

function localPath(req: IncomingMessage) {
  const host = req.headers.host ?? ''
  const origin = req.headers.origin
  const site = req.headers['sec-fetch-site']
  // 严格同源。开发时 Vite 的 /api 代理应保留原始 Host。
  if (
    !/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host) ||
    (origin != null && origin !== 'http://' + host) ||
    (site && site !== 'same-origin' && site !== 'none' && (req.url || '').startsWith('/api/'))
  )
    throw new ApiError(403, '仅接受本机同源请求。')
  let path: string
  try {
    path = decodeURIComponent((req.url || '/').split('?')[0])
  } catch {
    throw new ApiError(400, '地址编码无效。')
  }
  if (
    !path.startsWith('/') ||
    path.includes('\\') ||
    path.includes('\0') ||
    path.split('/').some((part) => part.startsWith('.'))
  )
    throw new ApiError(404, '资源不存在。')
  return path
}

async function staticFile(res: ServerResponse, path: string, method: string | undefined, dir: string) {
  if (method !== 'GET' && method !== 'HEAD') throw new ApiError(405, '请求方法不支持。')
  const file = extname(path) ? path : '/index.html'
  const type = mime[extname(file)]
  if (!type) throw new ApiError(404, '资源不存在。')
  let body: Buffer
  try {
    const root = await realpath(dir)
    const target = await realpath(resolve(root, '.' + file))
    if (!target.startsWith(root + sep)) throw new Error()
    body = await readFile(target)
  } catch {
    if (file === '/index.html')
      throw new ApiError(503, '尚未构建前端，请先运行 npm run build 或使用 Vite 开发地址。')
    throw new ApiError(404, '资源不存在。')
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length })
  res.end(method === 'HEAD' ? undefined : body)
}

// 一个本地进程对应一个用户，凭据仅驻留于当前闭包。测试传入显式的传输替身，不载入 .env。
export function createApp(
  initial: Config = defaults,
  transport: typeof fetch = fetch,
  dir = 'dist/public',
) {
  let config = { ...initial }
  let active = 0
  const publicConfig = () => ({
    configured: !!config.apiKey,
    baseUrl: config.baseUrl,
    model: config.model,
  })
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    )
    try {
      const path = localPath(req)
      if (path === '/api/config') {
        if (req.method === 'POST') config = readConfig(await requestBody(req))
        else if (req.method === 'DELETE') config = { ...config, apiKey: '' }
        else if (req.method !== 'GET') throw new ApiError(405, '请求方法不支持。')
        return json(res, 200, publicConfig())
      }
      if (path === '/api/chat' || path === '/api/generate') {
        if (req.method !== 'POST') throw new ApiError(405, '请使用 POST。')
        const selected = config
        if (!selected.apiKey) throw new ApiError(503, '离线计算模式：尚未配置模型，未发起任何 AI 请求。')
        const data = await requestBody(req)
        if (active >= 3) throw new ApiError(429, '正在处理其他问题，请稍后重试。')
        const controller = new AbortController()
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)])
        res.once('close', () => controller.abort())
        active++
        try {
          const result = await ask(selected, data, path === '/api/generate', transport, signal)
          return json(res, 200, result)
        } catch (err) {
          if (err instanceof ApiError) throw err
          if (signal.aborted) throw new ApiError(504, '模型请求超时或已取消，请重试。')
          throw new ApiError(502, '未能完成模型请求，请检查服务地址、网络与工具调用支持。')
        } finally {
          active--
        }
      }
      if (path.startsWith('/api/')) throw new ApiError(404, '接口不存在。')
      return await staticFile(res, path, req.method, dir)
    } catch (err) {
      if (res.destroyed || res.headersSent) return
      if (err instanceof ApiError) json(res, err.status, { error: err.message })
      else json(res, 500, { error: '本地服务处理请求时出错。' })
    }
  })
}
