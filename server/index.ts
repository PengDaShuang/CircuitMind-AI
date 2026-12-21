import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { defaults, environmentConfig } from './agent.ts'
import { createApp } from './createApp.ts'

const file = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {}
const port = Number(process.env.PORT || file.PORT || 4173)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT 应为 1 到 65535 之间的整数。')
  process.exit(1)
}
let config = { ...defaults }
try {
  config = environmentConfig(process.env, file)
} catch {
  console.warn('模型配置格式有误，已进入离线计算模式。请在应用设置中重新配置。')
}
const app = createApp(config)
app.on('error', (err: NodeJS.ErrnoException) => {
  console.error(
    err.code === 'EADDRINUSE'
      ? '端口已占用。请检查应用是否已启动，或在 .env 中设置其他 PORT。'
      : '无法启动本地服务，请检查端口或系统权限。',
  )
  process.exitCode = 1
})
app.listen(port, '127.0.0.1', () => {
  console.log(
    'CircuitMind AI · http://127.0.0.1:' +
      port +
      ' · ' +
      (config.apiKey ? '已读取模型配置（连接尚未验证）' : '离线计算模式'),
  )
})
