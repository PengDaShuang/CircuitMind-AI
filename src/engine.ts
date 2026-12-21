/**
 * 纯函数电路内核，前端实验台与服务端工具调用共用，不依赖 DOM。
 * 电压为 0 端电势减 1 端电势，电流参考方向为 0 → 1，采用 V、A、Ω、W。
 * 开关值为 0 时断开，为 1 时以零伏电压源建模，以保留支路电流。
 */
export type Kind = 'R' | 'V' | 'I' | 'GND' | 'SW'
export type Part = { id: string; kind: Kind; x: number; y: number; rot: number; value: number }
export type Wire = { a: string; b: string }
export type Circuit = { parts: Part[]; wires: Wire[] }
export type Branch = { id: string; u: number; i: number; p: number }
export type Solution = {
  ok: boolean
  error?: string
  nodes: Record<string, number>
  branches: Branch[]
  steps: string[]
  /** 所有吸收功率的支路之和，包括充电中的电源。 */
  power: number
}

class CircuitError extends Error {}
function requireCircuit(condition: unknown, message: string): asserts condition {
  if (!condition) throw new CircuitError(message)
}

const fmt = (n: number) => String(Number(n.toPrecision(6)))
const precisionError = '参数跨度过大，数值求解未通过校验。请检查电阻和电源的单位。'

// 用并查集合并理想导线以及各接地点，导线的顺序和重复次数不影响解。
function topology(c: Circuit) {
  requireCircuit(Array.isArray(c?.parts) && Array.isArray(c?.wires), '电路缺少元件或连线列表。')
  requireCircuit(
    c.parts.length <= 128 && c.wires.length <= 1024,
    '单个实验最多支持 128 个元件、1024 条连线。',
  )
  const ids = new Set<string>()
  const parent = new Map<string, string>()
  function find(pin: string): string {
    const root = parent.get(pin)!
    if (root === pin) return root
    const top = find(root)
    parent.set(pin, top)
    return top
  }
  const grounds: string[] = []
  for (const p of c.parts) {
    requireCircuit(
      typeof p?.id === 'string' && p.id.trim().length > 0 && p.id.length <= 64 && !ids.has(p.id),
      '元件编号应唯一且长度在 1 至 64 个字符之间。',
    )
    ids.add(p.id)
    requireCircuit(['R', 'V', 'I', 'GND', 'SW'].includes(p.kind), `${p.id} 的类型不受支持。`)
    parent.set(p.id + ':0', p.id + ':0')
    if (p.kind === 'GND') {
      grounds.push(p.id + ':0')
      continue
    }
    parent.set(p.id + ':1', p.id + ':1')
    requireCircuit(Number.isFinite(p.value), `${p.id} 缺少有效数值。`)
    if (p.kind === 'R') requireCircuit(p.value > 0, `${p.id} 的电阻必须大于 0 Ω。短接请使用导线。`)
    if (p.kind === 'SW') requireCircuit(p.value === 1 || p.value === 0, `${p.id} 的状态应为 0 或 1。`)
  }
  const devices = c.parts.filter((p) => p.kind !== 'GND')
  requireCircuit(devices.length, '请先放置电源、电阻等元件。')
  for (const pin of grounds) parent.set(pin, grounds[0])
  for (const wire of c.wires) {
    requireCircuit(
      parent.has(wire?.a) && parent.has(wire?.b),
      '连线指向了不存在的端子。请删除该连线并重新连接。',
    )
    parent.set(find(wire.a), find(wire.b))
  }
  const ref = grounds[0] ?? (devices.find((p) => p.kind === 'V') ?? devices[0]).id + ':1'
  const indices = new Map([[find(ref), 0]])
  const pins = new Map<string, number>()
  for (const pin of parent.keys()) {
    const root = find(pin)
    if (!indices.has(root)) indices.set(root, indices.size)
    pins.set(pin, indices.get(root)!)
  }
  const edges = devices.map(({ id, kind, value }) => ({
    id,
    kind,
    value,
    a: pins.get(id + ':0')!,
    b: pins.get(id + ':1')!,
    ideal: kind === 'V' || (kind === 'SW' && value === 1),
    drop: kind === 'V' ? value : 0,
  }))
  return { ref, grounded: !!grounds.length, pins, edges, count: indices.size }
}

type Network = ReturnType<typeof topology>

// 先检测电压约束闭环、孤岛及恒流源没有回流通路三类拓扑故障，避免误报数值问题。
function checkNetwork({ edges, count }: Network) {
  const links: { to: number; drop: number }[][] = Array.from({ length: count }, () => [])
  function explore(start: number) {
    const potentials = new Map([[start, 0]])
    for (const [from, v] of potentials) {
      for (const { to, drop } of links[from]) {
        if (!potentials.has(to)) potentials.set(to, v - drop)
      }
    }
    return potentials
  }
  for (const { a, b, ideal, drop, id } of edges) {
    if (!ideal) continue
    requireCircuit(
      a !== b,
      drop !== 0
        ? `${id} 两端被导线短接，无法保持 ${fmt(drop)} V。请断开短路线。`
        : `${id} 被导线旁路，理想支路电流不唯一。请删除多余的短路线。`,
    )
    const vb = explore(a).get(b)
    if (vb !== undefined) {
      const same = Math.abs(vb + drop) <= 1e-12 * Math.max(Math.abs(vb), Math.abs(drop))
      throw new CircuitError(
        `${id} 与其他电压源或闭合开关构成理想回路，` +
          (same ? '电压约束重复，支路电流不唯一。' : '电压约束冲突，可能存在短路。') +
          '请移除重复支路或串入电阻。',
      )
    }
    links[a].push({ to: b, drop })
    links[b].push({ to: a, drop: -drop })
  }
  // 此处只取可达性。恒流源与断开的开关均不能固定另一端的电势。
  for (const { a, b, kind } of edges)
    if (kind === 'R') {
      links[a].push({ to: b, drop: 0 })
      links[b].push({ to: a, drop: 0 })
    }
  const connected = explore(0)
  if (connected.size === count) return
  const island = explore(Array.from({ length: count }, (_, n) => n).find((n) => !connected.has(n))!)
  const floating = edges.filter((e) => island.has(e.a) || island.has(e.b))
  const across = floating.filter((e) => e.kind === 'I' && island.has(e.a) !== island.has(e.b))
  const net = across.reduce((v, e) => v + (island.has(e.a) ? e.value : -e.value), 0)
  if (Math.abs(net) > 1e-12 * across.reduce((v, e) => v + Math.abs(e.value), 0)) {
    throw new CircuitError(
      `${across.map((e) => e.id).join('、')} 的净电流没有回流通路。请检查开路或补接负载。`,
    )
  }
  throw new CircuitError(
    `${floating
      .slice(0, 4)
      .map((e) => e.id)
      .join('、')} 存在浮置端，电势不唯一。请连接参考地或检查断线。`,
  )
}

// 增广矩阵先按行归一化，再选取当前列中绝对值最大的主元消元。
function eliminate(matrix: number[][]) {
  const size = matrix.length
  for (const row of matrix) {
    const scale = Math.max(...row.slice(0, size).map(Math.abs))
    requireCircuit(scale > 0 && Number.isFinite(scale), precisionError)
    for (let i = 0; i <= size; i++) row[i] /= scale
  }
  for (let k = 0; k < size; k++) {
    let pivot = k
    for (let i = k + 1; i < size; i++) {
      if (Math.abs(matrix[i][k]) > Math.abs(matrix[pivot][k])) pivot = i
    }
    const row = matrix[pivot]
    requireCircuit(row[k] !== 0 && Number.isFinite(row[k]), precisionError)
    matrix[pivot] = matrix[k]
    matrix[k] = row
    for (let i = k + 1; i < size; i++) {
      if (matrix[i][k] === 0) continue
      const factor = matrix[i][k] / row[k]
      for (let j = k + 1; j <= size; j++) matrix[i][j] -= factor * row[j]
    }
  }
  const x: number[] = []
  for (let i = size - 1; i >= 0; i--) {
    let v = matrix[i][size]
    for (let j = i + 1; j < size; j++) v -= matrix[i][j] * x[j]
    x[i] = v / matrix[i][i]
    requireCircuit(Number.isFinite(x[i]), precisionError)
  }
  return x
}

function calculate(network: Network): Solution {
  checkNetwork(network)
  const { count, pins, edges, grounded, ref } = network
  const ideal = edges.filter((e) => e.ideal)
  const n = count - 1
  const size = n + ideal.length
  // 改进节点电压法 [G B; Bᵀ 0][U; I] = [J; E]，省略参考地所在的行列。
  const matrix: number[][] = Array.from({ length: size }, () => Array(size + 1).fill(0))
  const terms: string[][] = Array.from({ length: count }, () => [])
  const sources = new Map(ideal.map((e, i) => [e.id, n + i]))
  for (const { a, b, kind, value, id, drop } of edges) {
    if (a === b) continue
    const current = sources.get(id)
    for (const [from, to, sign] of [
      [a, b, 1],
      [b, a, -1],
    ]) {
      if (!from) continue
      const row = matrix[from - 1]
      if (kind === 'R') {
        row[from - 1] += 1 / value
        if (to) row[to - 1] -= 1 / value
        terms[from].push(`(U${from} − U${to})/${fmt(value)}`)
      } else if (kind === 'I') {
        row[size] -= sign * value
        terms[from].push(`(${fmt(sign * value)})`)
      } else if (current !== undefined) {
        row[current] = matrix[current][from - 1] = sign
        matrix[current][size] = drop
        terms[from].push(sign > 0 ? `I(${id})` : `(−I(${id}))`)
      }
    }
  }
  const x = eliminate(matrix)
  const volts = [0, ...x.slice(0, n)]
  const nodes = Object.fromEntries([...pins].map(([pin, i]) => [pin, volts[i]]))
  const atNode: string[][] = Array.from({ length: count }, () => [])
  for (const [pin, i] of pins) atNode[i].push(pin)
  const steps = [
    `${grounded ? '接地' : '自动选取参考端'} ${ref}，U0 = 0 V。支路方向为 0 端 → 1 端。`,
    ...terms
      .slice(1)
      .map((items, i) => `节点 ${i + 1}（${atNode[i + 1].join('、')}）KCL（A）  ${items.join(' + ')} = 0`),
    ...ideal.map((e) => `${e.id} 约束  U${e.a} − U${e.b} = ${fmt(e.drop)} V`),
    '消元求得  ' + volts.map((u, i) => `U${i} = ${fmt(u)} V`).join('，'),
  ]
  const balance = Array<number>(count).fill(0)
  let power = 0,
    supplied = 0,
    totalCurrent = 0
  const branches = edges.map(({ a, b, id, kind, value, ideal, drop }) => {
    const u = volts[a] - volts[b]
    const i = ideal ? x[sources.get(id)!] : kind === 'R' ? u / value : kind === 'I' ? value : 0
    const p = u * i
    requireCircuit(Number.isFinite(p), precisionError)
    if (ideal) requireCircuit(Math.abs(u - drop) <= 1e-9 * Math.max(1, Math.abs(drop)), precisionError)
    balance[a] += i
    balance[b] -= i
    totalCurrent += Math.abs(i)
    if (p > 0) power += p
    else supplied -= p
    if (kind === 'R') {
      steps.push(
        `${id}  I = (U${a} − U${b})/R = ${fmt(u)} / ${fmt(value)} = ${fmt(i)} A，P = UI = ${fmt(p)} W`,
      )
    } else if (kind === 'SW') {
      steps.push(`${id} ${ideal ? '闭合' : '断开'}，U = ${fmt(u)} V，I = ${fmt(i)} A`)
    } else {
      steps.push(`${id}  I = ${fmt(i)} A，P = UI = ${fmt(p)} W`)
    }
    return { id, u: u || 0, i: i || 0, p: p || 0 }
  })
  requireCircuit(Number.isFinite(power + supplied + totalCurrent), precisionError)
  requireCircuit(
    balance.every((v) => Math.abs(v) <= 1e-12 + 1e-8 * totalCurrent),
    precisionError,
  )
  requireCircuit(Math.abs(power - supplied) <= 1e-12 + 1e-8 * (power + supplied), precisionError)
  steps.push(`功率校验  总供给 ${fmt(supplied)} W，总吸收 ${fmt(power)} W，ΣP ≈ 0。`)
  return { ok: true, nodes, branches, steps, power }
}

/** 无解时不保留任何上一次成功解的测量数据，调用方应先检查 ok。 */
export function solve(c: Circuit): Solution {
  try {
    return calculate(topology(c))
  } catch (e) {
    if (!(e instanceof CircuitError)) throw e
    return { ok: false, error: e.message, nodes: {}, branches: [], power: 0, steps: [] }
  }
}

export type WaveMode = 'sine' | 'half' | 'full' | 'zener' | 'opamp'
export type WaveParams = {
  mode: WaveMode
  amplitude: number // 输入峰值，V
  frequency: number // 输入频率，Hz
  drop: number // 每个导通二极管的压降，V
  limit: number // 稳压限幅值或运放单侧饱和电压，V
  gain: number // 反相放大倍数的绝对值
}

/** t 以秒计。理想化静态传输模型，不含储能、滤波或频率响应。 */
export function waveAt(p: WaveParams, t: number) {
  const input = p.amplitude * Math.sin(2 * Math.PI * p.frequency * t)
  let output: number
  switch (p.mode) {
    case 'half':
      output = Math.max(0, input - p.drop)
      break
    case 'full':
      output = Math.max(0, Math.abs(input) - 2 * p.drop)
      break
    case 'zener':
      output = Math.min(p.limit, Math.max(0, input - p.drop))
      break
    case 'opamp':
      output = Math.min(p.limit, Math.max(-p.limit, -p.gain * input))
      break
    case 'sine':
      output = input
      break
    default:
      throw new RangeError('不支持的波形类型。')
  }
  return { input, output }
}

/**
 * 在正弦第一象限按截止、导通、限幅三个区间积分。对平滑导通段使用复合
 * Simpson 求积，再按对称性还原平均值与有效值，不依赖屏幕宽度或采样时刻。
 * period 为标称输出周期（秒），零输出时仍表示该模式的重复时间窗。
 */
export function measure(p: WaveParams) {
  const { mode, frequency, amplitude, gain, drop, limit } = p
  if (![frequency, amplitude, gain, drop, limit].every((v) => Number.isFinite(v) && v >= 0) || !frequency) {
    throw new RangeError('频率须为正数，幅值、增益、压降和限幅值须为非负数。')
  }
  const bipolar = mode === 'sine' || mode === 'opamp'
  const period = (mode === 'full' ? 0.5 : 1) / frequency
  const peak = mode === 'opamp' ? amplitude * gain : amplitude
  const offset = bipolar ? 0 : mode === 'full' ? 2 * drop : drop
  const ceiling = mode === 'opamp' || mode === 'zener' ? limit : Infinity
  const max = Math.min(ceiling, Math.max(0, peak - offset))
  const min = bipolar && max ? -max : 0
  if (max === 0) return { min, max, rms: 0, mean: 0, pp: 0, period }

  const start = Math.asin(offset / peak)
  const end = Math.asin(Math.min(1, (ceiling + offset) / peak))
  const slices = 256
  const h = (end - start) / slices
  let sum = 0,
    squares = 0
  for (let k = 0; k <= slices; k++) {
    const w = k === 0 || k === slices ? 1 : k % 2 ? 4 : 2
    const y = (peak * Math.sin(start + k * h) - offset) / max
    sum += w * y
    squares += w * y * y
  }
  const flat = Math.PI / 2 - end
  const factor = (bipolar || mode === 'full' ? 2 : 1) / Math.PI
  const mean = bipolar ? 0 : max * factor * ((sum * h) / 3 + flat)
  const rms = max * Math.sqrt(factor * ((squares * h) / 3 + flat))
  return { min, max, rms, mean, pp: max - min, period }
}
