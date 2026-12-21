// browser.mjs 使用独立的临时浏览器上下文。本脚本只从界面操作，不写入存储或模拟响应。
import assert from 'node:assert/strict'
import { text } from 'node:stream/consumers'
import { runOffline } from './browser.mjs'

await runOffline(async ({ browser, page, url }) => {
  const find = (selector) => page.locator(selector)
  const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' })
  const click = (name) => button(name).click()
  const tool = (title) => page.getByTitle(title, { exact: true }).click()
  const label = (name) => page.getByLabel(name, { exact: true })
  const flat = (str) => str.replace(/\s+/g, '')
  const output = async (selector) => flat(await find(selector).textContent())
  const errors = []
  const modelRequests = []
  let passed = 0

  page.setDefaultTimeout(6500)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (/^\/api\/(chat|generate)$/.test(new URL(request.url()).pathname)) {
      modelRequests.push(request.url())
    }
  })

  async function check(name, run) {
    try {
      await run()
      assert.deepEqual(errors, [], '网页出现未处理的异常')
      assert.deepEqual(modelRequests, [], '离线测试不得触发模型请求')
      console.log('[PASS ' + String(++passed).padStart(2, '0') + '] ' + name)
    } catch (error) {
      console.error('[FAIL] ' + name)
      throw error
    }
  }

  async function readings(...expected) {
    const cells = find('.meters .readout strong')
    await cells.first().waitFor()
    assert.deepEqual((await cells.allTextContents()).map(flat), expected)
  }

  async function wire(a, b) {
    const pin = (id) => find('[data-pin="' + id + '"]')
    await pin(a).click()
    await find('.port.pending').waitFor()
    await pin(b).click()
    await find('.port.pending').waitFor({ state: 'detached' })
  }

  async function csv(name) {
    const [file] = await Promise.all([page.waitForEvent('download'), click(name)])
    assert.ok(file.suggestedFilename().endsWith('.csv'))
    return (await text(await file.createReadStream())).trim().split(/\r?\n/)
  }

  async function wave(label, expected, unit = 'V') {
    const cell = find('.measurements > div').filter({ hasText: label }).locator('b')
    const value = flat(await cell.textContent())
    assert.ok(value.endsWith(unit), value)
    assert.ok(
      Math.abs(Number(value.slice(0, -unit.length)) - expected) < 0.001,
      label + ' 预期 ' + expected + unit + '，实测 ' + value,
    )
  }

  console.log('CircuitMind AI 浏览器验收　' + url + '　' + browser.version())
  await check('初始混联电路，电源 12 V、60 mA，总吸收功率 720 mW', async () => {
    await page.goto(url)
    await readings('12.00V', '60.00mA', '720.00mW')
    assert.equal(await find('.drawing .part').count(), 5)
    assert.equal(await find('.drawing .wire').count(), 6)
  })

  await check('串联分压，R1 从 100 Ω 改为 200 Ω，电流从 40 mA 变为 30 mA', async () => {
    await click('串联分压电路')
    await readings('12.00V', '40.00mA', '480.00mW')
    const value = find('#part-value')
    assert.equal(await value.inputValue(), '100')
    await value.fill('200')
    await value.press('Enter')
    await readings('12.00V', '30.00mA', '360.00mW')
    await click('求解过程')
    assert.match(await output('.steps'), /KCL.*总供给0\.36W.*总吸收0\.36W/)
    await click('端点电位')
    assert.match(await output('.terminal-list'), /R1:16V/)
    await click('支路数据')
  })

  await check('拖入 100 Ω 电阻，检测到浮置并清空旧读数', async () => {
    await page.getByTitle('点击或拖入电阻', { exact: true }).dragTo(find('.drawing'))
    await find('[data-id="R3"]').waitFor()
    assert.match(await output('.results .notice'), /R3.*浮置/)
    assert.equal(await find('.drawing .part').count(), 5)
    assert.equal(await find('.results .branches').count(), 0)
    assert.ok((await find('.meters strong').allTextContents()).every((t) => t.includes('—')))
  })

  await check('用端点连线将 R3 并接到电源，核对支路数据及 CSV 功率平衡', async () => {
    await wire('R3:0', 'V1:0')
    await wire('R3:1', 'V1:1')
    await readings('12.00V', '150.00mA', '1.80W')
    assert.equal(await find('.drawing .wire').count(), 6)
    const [, ...rows] = await csv('导出数据')
    assert.equal(rows.length, 4)
    const data = rows.map((line) => line.split(','))
    assert.ok(Math.abs(+data.find((row) => row[0] === 'R3')[2] - 0.12) < 1e-10)
    assert.ok(Math.abs(data.reduce((sum, row) => sum + Number(row[3]), 0)) < 1e-10)
  })

  await check('删除元件同步删除关联导线，撤销与重做同步恢复数值', async () => {
    await tool('删除所选')
    assert.equal(await find('[data-id="R3"]').count(), 0)
    assert.equal(await find('.drawing .wire').count(), 4)
    await readings('12.00V', '30.00mA', '360.00mW')
    await tool('撤销')
    await readings('12.00V', '150.00mA', '1.80W')
    await tool('重做')
    await readings('12.00V', '30.00mA', '360.00mW')
  })

  await check('电源短接后显示故障诊断，禁止导出无效数据，撤销恢复求解', async () => {
    await wire('V1:0', 'V1:1')
    assert.match(await output('.results .notice'), /V1.*短接/)
    assert.ok(await button('导出数据').isDisabled())
    await tool('撤销')
    await readings('12.00V', '30.00mA', '360.00mW')
  })

  await check('保存电路，重置后刷新页面，再从存档恢复参数', async () => {
    await click('保存')
    await find('dialog form input').fill('验收串联分压')
    await click('确认保存')
    await click('重置')
    await click('确认重置')
    await readings('12.00V', '40.00mA', '480.00mW')
    await page.reload()
    await click(/^我的电路/)
    await click('验收串联分压')
    await readings('12.00V', '30.00mA', '360.00mW')
    assert.equal(await find('#part-value').inputValue(), '200')
  })

  await check('离线助教读取已保存电路，核对参数扫描和本地知识检索', async () => {
    await click('分析当前电路')
    await find('.tutor .offline').waitFor()
    assert.match(await output('.tutor .offline'), /未调用大语言模型/)
    assert.match(await output('.tutor .context'), /验收串联分压/)
    assert.equal(await label('扫描元件').inputValue(), 'R1')
    const rows = find('.sweep tbody tr')
    assert.equal(await rows.count(), 5)
    assert.equal(flat(await rows.first().textContent()), '100Ω4V40mA480mW')
    assert.equal(flat(await rows.nth(2).textContent()), '200Ω6V30mA360mW')
    await find('.offline input').fill('二极管')
    await find('.offline summary')
      .filter({ hasText: /^二极管$/ })
      .click()
    assert.match(await output('.offline details[open]'), /桥式整流/)
    await click('电路实验室')
    await readings('12.00V', '30.00mA', '360.00mW')
  })

  await check('并联、双电源节点与戴维南等效案例', async () => {
    await click('并联分流电路')
    await readings('12.00V', '180.00mA', '2.16W')
    await click('基尔霍夫定律')
    await click('端点电位')
    assert.match(await output('.terminal-list'), /R2:07\.2V/)
    await click('戴维南等效')
    assert.match(await output('.steps'), /Uoc=8V.*66\.67Ω.*17\.14mA/)
  })

  await check('正弦信号调至 8 V、100 Hz，核对有效值与周期', async () => {
    await click('示波器')
    await click('暂停')
    assert.match(await output('.scope-screen'), /波形已冻结/)
    await label('输入峰值').fill('8')
    await label('频率').fill('100')
    await wave('峰峰值', 16)
    await wave('有效值', 8 / Math.sqrt(2))
    await wave('标称周期', 10, 'ms')
  })

  await check('半波、全波、稳压与运放限幅，逐行复验全波 CSV 的 4097 个采样点', async () => {
    const mode = find('.scope-controls select').first()
    await mode.selectOption('half')
    await wave('最大值', 7.3)
    await mode.selectOption('full')
    await wave('最大值', 6.6)
    await wave('标称周期', 5, 'ms')
    const [header, ...rows] = await csv('导出波形')
    assert.equal(header, 't_ms,input_V,output_V')
    assert.equal(rows.length, 4097)
    for (const [i, line] of rows.entries()) {
      const [t, input, actual] = line.split(',').map(Number)
      assert.ok(Math.abs(t - (i * 30) / 4096) < 1e-10)
      assert.ok(Math.abs(actual - Math.max(0, Math.abs(input) - 1.4)) < 1e-10)
    }
    await mode.selectOption('zener')
    await wave('最大值', 5.1)
    await mode.selectOption('opamp')
    await wave('峰峰值', 10.2)
    await click('运行')
    await button('暂停').waitFor()
  })

  await check('知识图谱节点、搜索、公式以及关联实验跳转', async () => {
    await click('知识图谱')
    await find('.st-network').waitFor()
    assert.equal(await find('.st-node').count(), 12)
    await click('二极管')
    assert.match(await output('.st-formula'), /u桥.*2U/)
    await click('全波整流')
    assert.equal(await find('.scope-controls select').first().inputValue(), 'full')
    await click('知识图谱')
    const search = label('查找知识点')
    await search.fill('戴维南')
    await search.press('Enter')
    assert.equal(await output('.st-topic h1'), '戴维南等效')
    await find('.st-links button').first().click()
    assert.match(await output('.steps'), /Uoc=8V/)
  })

  await check('日常专项练习包含三种题型，拦截无效数值，提交后批改 2/3 并显示解析', async () => {
    await click('考试中心')
    await label('练习范围').selectOption('直流电路')
    await click('开始所选练习')
    assert.match(await output('.st-question'), /内置.*已核验/)
    await find('.st-options button').nth(1).click() // 12 V / 4 Ω = 3 A
    await click('下一题')
    await find('.st-options button').first().click() // 关联参考方向下负功率表示供能
    await click('下一题')
    await label('计算结果').fill('abc')
    await click('提交答卷')
    assert.match(await output('.st-notice'), /请先完成/)
    await label('计算结果').fill('12') // 故意填错，验证错题收录
    await click('提交答卷')
    assert.match(await output('.st-resulthead'), /答对2\/3题/)
    assert.equal(await output('.st-count strong'), '67%')
    assert.equal(await find('.st-expl').count(), 3)
    assert.match(await output('.st-answer:last-child .st-expl'), /18mW/)
  })

  await check('刷新后恢复历史，重练错题，最近一次答对后自动移出错题本', async () => {
    await page.reload()
    await click('考试中心')
    await click('学情分析')
    assert.match(await output('.st-history tbody'), /直流电路2\/367/)
    await click(/^错题本/)
    assert.equal(await find('.st-answer').count(), 1)
    await click('重练此题')
    await label('计算结果').fill('18')
    await click('提交答卷')
    assert.equal(await output('.st-count strong'), '100%')
    await click(/^错题本/)
    assert.match(await output('.st-empty'), /暂无待巩固题目/)
    await click('学情分析')
    assert.equal(await find('.st-history tbody tr').count(), 2)
    assert.equal(await output('.st-count strong'), '75%')
    await click('AI 题 · 未核验')
    assert.match(await output('.st-empty'), /暂无AI练习记录/)
  })
  console.log('浏览器验收完成，共 ' + passed + ' 项通过。未发起模型请求。')
})
