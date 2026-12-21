import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runOffline } from './browser.mjs'

const shots = fileURLToPath(new URL('../test-results/shots/', import.meta.url))
mkdirSync(shots, { recursive: true })

await runOffline(async ({ page, url }) => {
  const errors = [],
    calls = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (/\/api\/(chat|generate)/.test(req.url())) calls.push(req.url())
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const shot = async (name) => {
    await page.waitForTimeout(240)
    await page.screenshot({ path: join(shots, name + '.png') })
  }
  const next = () => click('下一步')
  const check = async (i, reg, selector) => {
    const t = await page.locator(selector).innerText()
    assert.match(t.replace(/\s/g, ''), reg)
    console.log('[PASS] ' + i)
  }
  page.setDefaultTimeout(6000)
  await page.goto(url)
  await page.locator('.readout').first().waitFor()
  await shot('01-lab')
  await page.setViewportSize({ width: 1280, height: 720 })
  await shot('small')
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('知识图谱')
  await shot('02-graph')
  await click('考试中心')
  await shot('03-practice')
  await click('电路实验室')
  await click('演示模式')
  await check('1 进入实验台', /60\.00mA/, '.meters')
  await next()
  await check('2 载入串联电路', /40\.00mA/, '.meters')
  await shot('04-series')
  await next()
  await check('3 修改 R1', /30\.00mA/, '.meters')
  await shot('05-edited')
  await next()
  await check('4 求解与功率平衡', /总吸收0\.36W/, '.steps')
  await shot('06-steps')
  await next()
  await check('5 离线求解及参数扫描', /200Ω6V30mA360mW/, '.sweep')
  await shot('07-tutor')
  await next()
  await click('暂停')
  await check('6 全波整流', /8\.6V.*10ms/, '.measurements')
  await shot('08-full')
  await next()
  await click('B 3 A')
  await click('下一题')
  await page.locator('.st-options button').filter({ hasText: '错误' }).click()
  await click('下一题')
  await page.getByLabel('计算结果').fill('10')
  await click('提交答卷')
  await check('7 演示卷 2/3', /答对2\/3题/, '.st-resulthead')
  await shot('09-review')
  await click('学情分析')
  await shot('10-stats')
  await click('结束演示')
  await check('退出后还原实验', /60\.00mA/, '.meters')
  await click('模型设置')
  await shot('11-config')
  await click('关闭')
  assert.equal(errors.length, 0)
  assert.equal(calls.length, 0)
  console.log('七步演示通过。无页面异常，未发送模型请求。')
})
