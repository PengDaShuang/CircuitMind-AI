import { test } from 'node:test'
import assert from 'node:assert/strict'
import { solve, waveAt, measure } from '../src/engine.ts'
import type { Circuit, Kind, WaveParams } from '../src/engine.ts'

// 每一组字符串给出同一节点的全部端子。元件位置不应改变电气计算。
function circuit(parts: Record<string, number>, ...nets: string[]): Circuit {
  return {
    parts: Object.entries(parts).map(([id, value]) => ({
      id,
      kind: id.replace(/\d+$/, '') as Kind,
      value,
      x: 0,
      y: 0,
      rot: 0,
    })),
    wires: nets.flatMap((net) => {
      const [a, ...pins] = net.split(' ')
      return pins.map((b) => ({ a, b }))
    }),
  }
}

function near(actual: number, expected: number, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} 与 ${expected} 的差超过 ${tolerance}`)
}

function verified(c: Circuit) {
  const s = solve(c)
  assert.equal(s.ok, true, s.error)
  near(
    s.branches.reduce((sum, branch) => sum + branch.p, 0),
    0,
  )
  return { ...s, at: (id: string) => s.branches.find((b) => b.id === id)! }
}

test('串联分压，自动选择电压源负端为参考，供电支路功率为负', () => {
  const s = verified(circuit({ V1: 12, R1: 1000, R2: 2000 }, 'V1:0 R1:0', 'R1:1 R2:0', 'R2:1 V1:1'))
  near(s.nodes['V1:1'], 0)
  near(s.nodes['R2:0'], 8)
  near(s.at('R1').u, 4)
  near(s.at('R2').i, 0.004)
  near(s.at('V1').p, -0.048)
  near(s.power, 0.048)
  assert.ok(s.steps.some((line) => line.includes('KCL')))
  assert.ok(s.steps.some((line) => line.includes('1000') && line.includes('0.004')))
})

test('并联分流，不同接地点和重复导线属于同一节点', () => {
  const s = verified(
    circuit(
      { V1: 9, R1: 300, R2: 900, GND1: 0, GND2: 0 },
      'V1:0 R1:0 R2:0',
      'R2:0 V1:0',
      'GND1:0 V1:1 R1:1',
      'GND2:0 R2:1',
    ),
  )
  near(s.at('R1').i, 0.03)
  near(s.at('R2').i, 0.01)
  near(s.at('V1').i, -0.04)
  near(s.power, 0.36)
  assert.equal(s.branches.length, 3)
})

test('混合源节点方程，同时校验 KCL、KVL 与被充电电源的正功率', () => {
  // (10-U)/1000 + 0.001 = U/1000 + (U-4)/2000
  const s = verified(
    circuit(
      { V1: 10, V2: 4, R1: 1000, R2: 2000, R3: 1000, I1: 0.001 },
      'V1:0 R1:0',
      'V2:0 R2:1',
      'R1:1 R2:0 R3:0 I1:1',
      'V1:1 V2:1 R3:1 I1:0',
    ),
  )
  near(s.at('R3').u, 5.2)
  near(s.at('R1').i + s.at('I1').i, s.at('R2').i + s.at('R3').i)
  near(s.at('V1').u - s.at('R1').u - s.at('R2').u - s.at('V2').u, 0)
  near(s.at('V2').p, 0.0024)
  near(s.power, 0.0532)
})

test('独立电流源按 0 端至 1 端流动，电阻方向相反', () => {
  const s = verified(circuit({ I1: 0.002, R1: 1500 }, 'I1:0 R1:0', 'I1:1 R1:1'))
  near(s.at('R1').i, -0.002)
  near(s.at('I1').u, -3)
  near(s.power, 0.006)
})

test('开关断开时测得开路电压，闭合时求出开关实际电流', () => {
  const c = circuit({ V1: 5, SW1: 0, R1: 200 }, 'V1:0 SW1:0', 'SW1:1 R1:0', 'R1:1 V1:1')
  const open = verified(c)
  near(open.at('SW1').u, 5)
  near(open.at('R1').i, 0)
  c.parts[1].value = 1
  const closed = verified(c)
  near(closed.at('SW1').i, 0.025)
  near(closed.at('SW1').u, 0)
  near(closed.power, 0.125)
})

test('等臂电桥横支路零电流，平移、旋转元件与交换连线顺序不改变解', () => {
  const c = circuit(
    { V1: 9, R1: 100, R2: 100, R3: 100, R4: 100, R5: 50 },
    'V1:0 R1:0 R3:0',
    'R1:1 R2:0 R5:0',
    'R3:1 R4:0 R5:1',
    'V1:1 R2:1 R4:1',
  )
  const s = verified(c)
  near(s.at('R5').i, 0)
  near(s.at('V1').i, -0.09)
  c.parts[2].x = 400
  c.parts[2].rot = 90
  c.wires.reverse()
  assert.deepEqual(s.branches, verified(c).branches)
})

test('被导线旁路的电阻功率为零，允许电压源空载', () => {
  const s = verified(circuit({ V1: 6, R1: 100 }, 'V1:0 R1:0 R1:1'))
  near(s.at('R1').u, 0)
  near(s.at('V1').i, 0)
  near(s.power, 0)
})

test('短路、理想电压约束冲突和电流不唯一分别给出诊断', () => {
  assert.match(solve(circuit({ V1: 5 }, 'V1:0 V1:1')).error!, /短接/)
  const parallel = ['V1:0 V2:0', 'V1:1 V2:1']
  assert.match(solve(circuit({ V1: 5, V2: 9 }, ...parallel)).error!, /冲突/)
  assert.match(solve(circuit({ V1: 5, V2: 5 }, ...parallel)).error!, /不唯一/)
  assert.match(solve(circuit({ V1: 5, SW1: 1 }, 'V1:0 SW1:0', 'V1:1 SW1:1')).error!, /短路/)
})

test('电流源无回路与浮置孤岛分开提示，错误解不含支路数据', () => {
  assert.match(solve(circuit({ I1: 0.1 })).error!, /回流/)
  const bad = solve(circuit({ V1: 5, R1: 100 }))
  assert.equal(bad.ok, false)
  assert.match(bad.error!, /浮置/)
  assert.deepEqual(bad.nodes, {})
  assert.deepEqual(bad.branches, [])
})

test('拒绝无效电阻、非有限值、错误端子和重复元件名', () => {
  assert.equal(solve(circuit({})).ok, false)
  for (const value of [-10, 0, NaN, Infinity]) assert.equal(solve(circuit({ R1: value })).ok, false)
  assert.match(solve(circuit({ SW1: 2 })).error!, /状态/)
  assert.match(solve(circuit({ R1: 5 }, 'R1:1 R2:0')).error!, /端子/)
  const c = circuit({ V1: 3 })
  c.parts.push({ ...c.parts[0] })
  assert.match(solve(c).error!, /唯一/)
})

const wave: WaveParams = { mode: 'sine', amplitude: 10, frequency: 50, drop: 0, limit: 5.1, gain: 2 }

test('正弦、理想半波、理想全波的周期、平均值和有效值与闭式解一致', () => {
  const s = measure(wave)
  near(s.period, 0.02)
  near(s.pp, 20)
  near(s.mean, 0)
  near(s.rms, 10 / Math.SQRT2)
  const h = measure({ ...wave, mode: 'half' })
  near(h.period, 0.02)
  near(h.pp, 10)
  near(h.mean, 10 / Math.PI)
  near(h.rms, 5)
  const f = measure({ ...wave, mode: 'full' })
  near(f.period, 0.01)
  near(f.mean, 20 / Math.PI)
  near(f.rms, 10 / Math.SQRT2)
})

test('半波单管与全波桥式双管压降，输入不足时全程截止', () => {
  const full: WaveParams = { ...wave, mode: 'full', drop: 0.7 }
  const half: WaveParams = { ...full, mode: 'half' }
  near(waveAt(half, 0.005).output, 9.3)
  near(waveAt(half, 0.015).output, 0)
  near(waveAt(full, 0.015).output, 8.6)
  near(measure(full).max, 8.6)
  near(measure({ ...full, amplitude: 1.3 }).rms, 0)
})

test('稳压正半周限幅，反相运放的线性区与正负饱和', () => {
  const zen: WaveParams = { ...wave, mode: 'zener', drop: 0.7 }
  const op: WaveParams = { ...wave, mode: 'opamp' }
  near(waveAt(zen, 0.005).output, 5.1)
  near(waveAt(zen, 0.015).output, 0)
  near(waveAt(op, 0.005).output, -5.1)
  near(waveAt(op, 0.015).output, 5.1)
  near(waveAt({ ...op, amplitude: 2 }, 0.005).output, -4)
  near(measure(op).mean, 0)
  near(measure(op).pp, 10.2)
})

test('各模式分段积分与独立的整周期密集采样相符', () => {
  for (const mode of ['sine', 'half', 'full', 'zener', 'opamp'] as const) {
    const p = { ...wave, mode, drop: 0.7, frequency: 173.25 }
    const stats = measure(p)
    const samples = 50000
    let sum = 0,
      squares = 0
    for (let k = 0; k < samples; k++) {
      const y = waveAt(p, k / (samples * p.frequency)).output
      sum += y
      squares += y * y
    }
    near(stats.mean, sum / samples, 2e-7)
    near(stats.rms, Math.sqrt(squares / samples), 2e-7)
  }
})

test('零幅值测量为零，拒绝非正频率', () => {
  near(measure({ ...wave, amplitude: 0 }).rms, 0)
  assert.throws(() => measure({ ...wave, frequency: 0 }), RangeError)
})
