import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, asNumber, bank, builtin, correct, wrongItems, type RecordEntry } from '../src/bank.ts'
import { topics } from '../src/topics.ts'

test('知识图谱包含 12 个知识点，每个知识点均有公式、示例、实验及三种题型', () => {
  assert.equal(topics.length, 12)
  assert.equal(new Set(topics.map((t) => t.id)).size, 12)
  assert.equal(new Set(topics.map((t) => t.title)).size, 12)
  assert.equal(bank.length, 36)
  assert.equal(new Set(bank.map((q) => q.id)).size, 36)
  for (const [i, t] of topics.entries()) {
    assert(t.formula && t.summary && t.detail && t.sample && t.experiments.length)
    if (i > 0) assert(t.related.length > 0)
    for (const id of t.related) assert(topics.slice(0, i).some((s) => s.id === id))
    for (const [kind, id] of t.experiments)
      assert(
        (kind === 'lab'
          ? ['series', 'parallel', 'kcl', 'thevenin', 'mixed']
          : ['sine', 'half', 'full', 'zener', 'opamp']
        ).includes(id),
      )
    const qs = bank.filter((q) => q.topic === t.title)
    assert.deepEqual(
      qs.map((q) => q.type),
      ['choice', 'judge', 'calc'],
    )
    for (const q of qs) {
      assert(q.text && q.explanation && correct(q, q.answer))
      assert.equal(correct(q, ''), false)
      if (q.type !== 'calc') {
        assert.equal(q.options?.length, q.type === 'choice' ? 4 : 2)
        assert.equal(q.options?.filter((o) => o === q.answer).length, 1)
        assert.equal(new Set(q.options).size, q.options?.length)
      }
    }
  }
})

test('内置计算题的 12 个答案与公式推导一致', () => {
  const expected = [
    (6 ** 2 / 2000) * 1000,
    (12 * 4) / (2 + 4),
    1.5 + 4,
    9 / (1 + 2),
    1000 / 50,
    100 * 2 * 0.8,
    Math.round(Math.sqrt(3) * 220),
    ((1500 - 1440) / 1500) * 100,
    3 + 0.5,
    10 - 2 * 0.7,
    -200 / 10,
    (-10 / 2) * 0.4,
  ]
  assert.deepEqual(
    bank.filter((q) => q.type === 'calc').map((q) => Number(q.answer)),
    expected,
  )
})

test('内置选择与判断题标准答案核对和错项排除', () => {
  const keys = [
    '3 A',
    '2 Ω',
    '0 V',
    '端口开路电压',
    '7.07 V',
    '0 W',
    '120°',
    '1 500 r/min',
    '自由电子',
    '100 Hz',
    '反相',
    '两输入端电位近似相等',
  ]
  const tf = [true, true, false, false, true, false, true, false, true, true, false, false]
  assert.deepEqual(
    bank.filter((q) => q.type === 'choice').map((q) => q.answer),
    keys,
  )
  assert.deepEqual(
    bank.filter((q) => q.type === 'judge').map((q) => q.answer === '正确'),
    tf,
  )
  for (const q of bank.filter((q) => q.type !== 'calc')) {
    const wrong = q.options!.find((o) => o !== q.answer)!
    assert.equal(correct(q, wrong), false)
  }
})

test('计算题接受负号、科学计数和 ±1% 边界，拒绝空值、非数与越界答案', () => {
  const negative = bank.find((q) => q.id === 'amp-3')!
  for (const s of ['−20', '-2e1', ' -19.80 ', '-20.2']) assert(correct(negative, s))
  for (const s of ['-20.2001', '-19.799', '20', '-0']) assert(!correct(negative, s))
  const zero = { ...negative, answer: '0' }
  assert(correct(zero, '0.00'))
  assert(!correct(zero, '0.000001'))
  for (const s of ['', ' ', '0x00', '1e999', 'Infinity', 'NaN', '1 V', '1,2', '.', '-']) {
    assert.equal(asNumber(s), null)
    assert(!correct(zero, s))
  }
})

test('综合卷连续六轮覆盖题库，专项练习按知识点组卷，演示答卷可复算', () => {
  const rounds = Array.from({ length: 6 }, (_, i) => builtin(false, '', i))
  assert(rounds.every((p) => p.items.length === 6 && p.items.every((i) => i.source === 'bank')))
  assert.equal(new Set(rounds.flatMap((p) => p.items.map((i) => i.q.id))).size, bank.length)
  for (const t of topics) {
    const p = builtin(false, t.title)
    assert.equal(p.items.length, 3)
    assert(p.items.every(({ q }) => q.topic === t.title))
  }
  const demo = { ...builtin(true), answers: ['3 A', '错误', '20'] }
  assert.equal(analyze([demo]).score, 100)
})

test('历史按题次统计正确率，错题重练达标后移出，AI 与内置题标识彼此独立', () => {
  const first: RecordEntry = { ...builtin(true), time: 1, answers: ['3 A', '正确', '2e1'] }
  const second: RecordEntry = { ...builtin(true), time: 2, answers: ['3 A', '错误', '20'] }
  assert.equal(wrongItems([first]).length, 1)
  assert.equal(wrongItems([second, first]).length, 0)
  const ai: RecordEntry = { ...first, time: 3, items: first.items.map(({ q }) => ({ source: 'ai', q })) }
  assert.equal(wrongItems([ai, first]).length, 2)
  assert.equal(wrongItems([second, ai, first])[0].source, 'ai')
  assert.equal(analyze([]).score, null)
  assert.equal(analyze([first]).score, 67)
  const both = analyze([first, second])
  assert.equal(both.score, 83)
  assert.deepEqual(both.byTopic.get('基尔霍夫定律'), { total: 2, right: 1 })
})
