import test from 'node:test'
import assert from 'node:assert/strict'
import { solve } from '../src/engine.ts'
import { preset, thevenin, valid, currents } from '../src/model.ts'
for (const [id, expected] of Object.entries({
  series: 0.04,
  parallel: 0.18,
  mixed: 0.06,
  kcl: 0.048,
  thevenin: ((8 / (400 + 200 / 3)) * 2) / 3 + 0.04,
})) {
  test('预设 ' + id + ' 供电电流及功率平衡', () => {
    const c = preset(id),
      s = solve(c)
    assert.ok(valid(c))
    assert.ok(s.ok, s.error)
    assert.ok(Math.abs(s.branches.find((x) => x.id === 'V1')!.i + expected) < 1e-9)
    assert.ok(Math.abs(s.branches.reduce((a, x) => a + x.p, 0)) < 1e-9)
    assert.ok(Math.abs(currents(c, s).get(c.wires[0])! - expected) < 1e-9)
    if (id === 'thevenin')
      assert.ok(Math.abs(thevenin(c)!.i - s.branches.find((b) => b.id === 'R3')!.i) < 1e-9)
  })
}
test('导入时拒绝悬空引用', () =>
  assert.equal(valid({ parts: [], wires: [{ a: 'R2:0', b: 'V1:1' }] }), false))
