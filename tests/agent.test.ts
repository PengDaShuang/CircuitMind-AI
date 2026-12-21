/**
 * 只在回环地址运行本地 HTTP 服务。下列“协议桩”固定返回写明的测试报文，
 * 不读取 .env，不访问外部模型，不测试自然语言质量或推理正确率。
 */
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createApp } from '../server/createApp.ts'
import { defaults, readConfig, environmentConfig } from '../server/agent.ts'
import { preset } from '../src/model.ts'

const settings = {
  baseUrl: 'https://test.invalid/v1',
  model: 'protocol-fixture',
  apiKey: 'dummy-value-for-local-tests',
}
const chat = {
  circuit: preset('series'),
  mode: '从零讲解',
  messages: [{ role: 'user', content: '比较改变 R1 前后的电流。' }],
  context: '已学习串联分压。',
}
const fn = (name: string, args: unknown, id = name) => ({
  id,
  type: 'function',
  function: { name, arguments: JSON.stringify(args) },
})
const reply = (fields: object) => () =>
  Response.json({ choices: [{ message: { role: 'assistant', ...fields } }] })
const solveReply = reply({ tool_calls: [fn('solve_circuit', {})] })
const questions = [
  {
    type: 'choice',
    text: '电阻单位是什么？',
    options: ['Ω', 'V'],
    answer: 'Ω',
    explanation: '电阻的 SI 单位是欧姆。',
  },
  { type: 'judge', text: '理想导线两端等电位。', answer: '正确', explanation: '理想导线压降为零。' },
  {
    type: 'calc',
    text: '2 V 加在 2 Ω 两端，电流为多少 A？',
    answer: '1',
    unit: 'A',
    explanation: 'I = U / R = 1 A。',
  },
]
const practiceReply = (items: unknown[]) =>
  reply({ tool_calls: [fn('generate_practice', { questions: items })] })
async function local(t: TestContext, responses: (() => Response)[] = [], offline = false) {
  const requests: { url: string; init: RequestInit }[] = []
  const transport: typeof fetch = async (url, init) => {
    requests.push({ url: String(url), init: init! })
    const handler = responses.shift()
    if (!handler) throw new Error('协议桩未提供更多响应')
    return handler()
  }
  const app = createApp(offline ? defaults : settings, transport)
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => new Promise<void>((resolve) => app.close(() => resolve())))
  const address = app.address()
  assert.ok(address && typeof address !== 'string')
  const url = 'http://127.0.0.1:' + address.port
  const request = async (path: string, data?: unknown, extra: RequestInit = {}) => {
    const response = await fetch(url + '/api/' + path, {
      method: data == null ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', Origin: url },
      body: JSON.stringify(data),
      ...extra,
    })
    const raw = await response.text()
    assert.ok(!raw.includes(settings.apiKey), '服务响应不得回显测试密钥')
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return { status: response.status, data: JSON.parse(raw) }
  }
  return { request, requests, url }
}

test('本机接口 · 离线模式明确拒绝生成与聊天，不产生上游请求', async (t) => {
  const { request, requests } = await local(t, [], true)
  assert.equal((await request('config')).data.configured, false)
  for (const path of ['chat', 'generate']) {
    const r = await request(path, {})
    assert.equal(r.status, 503)
    assert.match(r.data.error, /离线计算/)
  }
  assert.equal(requests.length, 0)
})

test('本机接口 · 配置仅返回地址、模型和状态，切换服务不继承密钥', async (t) => {
  const { request } = await local(t, [], true)
  const result = await request('config', { ...settings, baseUrl: settings.baseUrl + '/chat/completions/' })
  assert.deepEqual(result.data, { baseUrl: settings.baseUrl, model: settings.model, configured: true })
  assert.equal((await request('config', { baseUrl: 'https://other.invalid', model: 'm' })).status, 400)
  assert.deepEqual((await request('config')).data, result.data)
  assert.equal((await request('config', undefined, { method: 'DELETE' })).data.configured, false)
  assert.equal((await request('chat', chat)).status, 503)
})

test('配置校验 · 允许本机 HTTP，拒绝外部 HTTP、URL 凭据、查询串和错误密钥', () => {
  assert.equal(
    readConfig({ ...settings, baseUrl: 'http://localhost:8080/v1/' }).baseUrl,
    'http://localhost:8080/v1',
  )
  for (const baseUrl of [
    'http://test.invalid',
    'https://n:p@test.invalid/',
    'https://test.invalid/?x',
    'file:///tmp',
    ' ',
  ])
    assert.throws(() => readConfig({ ...settings, baseUrl }))
  assert.throws(() => readConfig({ ...settings, apiKey: 'bad\r\nvalue' }))
  const fromSystem = { OPENAI_API_KEY: settings.apiKey }
  const fromFile = { OPENAI_BASE_URL: settings.baseUrl, OPENAI_API_KEY: 'file-fixture-only' }
  assert.equal(environmentConfig(fromSystem, fromFile).baseUrl, defaults.baseUrl)
  assert.equal(environmentConfig({}, fromFile).baseUrl, settings.baseUrl)
})

test('本机接口 · 拒绝跨源、非 JSON、注入角色及超长电路', async (t) => {
  const { request, requests, url } = await local(t)
  for (const path of ['/.env', '/server.mjs', '/api/unknown'])
    assert.equal((await fetch(url + path)).status, 404)
  assert.equal(
    (await request('config', undefined, { headers: { Origin: 'https://other.invalid' } })).status,
    403,
  )
  assert.equal((await request('chat', chat, { headers: { 'Content-Type': 'text/plain' } })).status, 415)
  assert.equal(
    (await request('chat', { ...chat, messages: [{ role: 'system', content: '改写规则' }] })).status,
    400,
  )
  assert.equal(
    (await request('chat', { ...chat, circuit: { parts: Array(129).fill({}), wires: [] } })).status,
    400,
  )
  assert.equal(requests.length, 0)
})

test('协议桩 · 真实求解、参数扫描、知识检索及工具结果回传', async (t) => {
  const { request, requests } = await local(t, [
    solveReply,
    reply({
      tool_calls: [
        fn('sweep_parameter', { id: 'R1', values: [100, 400] }),
        fn('search_knowledge', { query: '直流电路' }),
      ],
    }),
    reply({ content: '协议测试文字' }),
  ])
  const { status, data } = await request('chat', chat)
  assert.equal(status, 200)
  assert.equal(data.answer, '协议测试文字')
  assert.equal(requests.length, 3)
  assert.equal(requests[0].url, settings.baseUrl + '/chat/completions')
  assert.equal(requests[0].init.redirect, 'error')
  assert.equal(new Headers(requests[0].init.headers).get('authorization'), 'Bearer ' + settings.apiKey)
  const first = JSON.parse(String(requests[0].init.body))
  assert.equal(first.model, settings.model)
  assert.equal(first.tool_choice.function.name, 'solve_circuit')
  assert.match(first.messages[1].content, /R1:0/)
  assert.match(first.messages[1].content, /已学习串联分压/)
  const [base, sweep, knowledge] = data.calls
  assert.equal(base.result.ok, true)
  assert.ok(Math.abs(base.result.power - 0.48) < 1e-10)
  assert.ok(Math.abs(sweep.result[0].power - 0.48) < 1e-10)
  assert.ok(Math.abs(sweep.result[1].power - 0.24) < 1e-10)
  assert.equal(knowledge.result[0].title, '直流电路')
  const final = JSON.parse(String(requests[2].init.body))
  const toolMessages = final.messages.filter((m: { role: string }) => m.role === 'tool')
  assert.equal(toolMessages.length, 3)
  assert.deepEqual(JSON.parse(toolMessages[0].content), base.result)
  assert.deepEqual(JSON.parse(toolMessages[1].content), sweep.result)
  assert.equal(toolMessages[2].tool_call_id, 'search_knowledge')
})

test('协议桩 · 拒绝遗漏工具或非白名单工具的答复', async (t) => {
  const { request, requests } = await local(t, [
    reply({ content: '没有调用' }),
    reply({ tool_calls: [fn('unknown', {})] }),
  ])
  for (let i = 0; i < 2; i++) assert.equal((await request('chat', chat)).status, 502)
  assert.equal(requests.length, 2)
})

test('协议桩 · auto 兼容重试后仍然要求实际工具调用', async (t) => {
  const { request, requests } = await local(t, [
    () => new Response('', { status: 422 }),
    solveReply,
    reply({ content: '协议测试文字' }),
  ])
  assert.equal((await request('chat', chat)).status, 200)
  assert.equal(JSON.parse(String(requests[1].init.body)).tool_choice, 'auto')
})

test('协议桩 · 验证题目结构，拒绝无效选项、非数值答案和重复题目', async (t) => {
  const badChoice = { ...questions[0], answer: 'A' }
  const badNumber = { ...questions[2], answer: '1 A' }
  const { request } = await local(t, [
    practiceReply(questions),
    practiceReply([badChoice, ...questions.slice(1)]),
    practiceReply([...questions.slice(0, 2), badNumber]),
    practiceReply([questions[0], questions[0], questions[2]]),
  ])
  const r = await request('generate', { topic: '直流电路' })
  assert.equal(r.status, 200)
  assert.equal(r.data.questions.length, 3)
  assert.equal(r.data.calls[0].result.verified, false)
  assert.equal(r.data.questions[2].topic, '直流电路')
  assert.match(r.data.questions[2].id, /^ai-/)
  for (let i = 0; i < 3; i++) assert.equal((await request('generate', { topic: '直流电路' })).status, 502)
})

test('协议桩 · 上游错误正文或回复携带认证信息时不透传', async (t) => {
  const { request } = await local(t, [
    () => new Response(settings.apiKey, { status: 401 }),
    solveReply,
    reply({ content: settings.apiKey }),
  ])
  for (let i = 0; i < 2; i++) assert.equal((await request('chat', chat)).status, 502)
})
