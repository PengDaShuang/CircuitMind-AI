// 在项目根目录执行 node qa/run.mjs。两个流程独立运行，互不共享浏览器存储。
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const results = join(root, 'test-results')
if (!existsSync(join(root, 'dist/public/index.html'))) {
  console.error('缺少前端构建文件。请先在项目根目录执行 npm ci 和 npm run build。')
  process.exit(1)
}
if (!existsSync(join(root, 'qa/node_modules/playwright-core'))) {
  console.error('缺少浏览器测试依赖。请先执行 npm ci --prefix qa。')
  process.exit(1)
}

mkdirSync(results, { recursive: true })
for (const name of ['demo', 'smoke']) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'qa/' + name + '.mjs'], {
    cwd: root,
    encoding: 'utf8',
  })
  const output = [result.stdout, result.stderr, result.error?.message, result.signal]
    .filter(Boolean)
    .join('\n')
  console.log(output)
  writeFileSync(join(results, name + '.txt'), output)
  if (result.status !== 0) process.exitCode = 1
  if (result.signal) break
}
