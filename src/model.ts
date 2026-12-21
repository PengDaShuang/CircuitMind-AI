import { solve, type Circuit, type Part, type Kind, type Wire } from './engine.ts'
export const names: Record<Kind, string> = {
  V: '直流电压源',
  I: '直流电流源',
  R: '电阻',
  SW: '开关',
  GND: '接地',
}
export const units: Record<Kind, string> = { V: 'V', I: 'A', R: 'Ω', SW: '', GND: '' }
export const defaultValues: Record<Kind, number> = { V: 12, I: 0.01, R: 100, SW: 1, GND: 0 }
export const presets = [
  ['mixed', '串并联混合电路', '观察串联分压与并联分流'],
  ['series', '串联分压电路', '验证电压之和与电源电压相等'],
  ['parallel', '并联分流电路', '比较各支路电流与电阻的关系'],
  ['kcl', '基尔霍夫定律', '用两个电源验证节点电流守恒'],
  ['thevenin', '戴维南等效', '比较原网络与等效电源下的负载电流'],
  ['blank', '空白实验台', '从元件库拖入元件，点击端点连线'],
]
export const p = (id: string, x: number, y: number, rot = 0, value = 0): Part => ({
  id,
  x,
  y,
  rot,
  value,
  kind: id.replace(/\d+$/, '') as Kind,
})
export function preset(id: string): Circuit {
  const parts: Part[] = [],
    wires: Wire[] = []
  const link = (...ids: string[]) => ids.slice(1).forEach((b, i) => wires.push({ a: ids[i], b }))
  const v = p('V1', 128, 208, 90, 12),
    r1 = p('R1', 272, 88, 0, 100),
    r2 = p('R2', 416, 208, 90, 200),
    r3 = p('R3', 624, 208, 90, 200),
    g = p('GND1', 416, 328)
  switch (id) {
    case 'series':
      parts.push({ ...v, x: 176 }, { ...r1, x: 368 }, { ...r2, x: 576 }, { ...g, x: 368 })
      link('V1:0', 'R1:0')
      link('R1:1', 'R2:0')
      link('V1:1', 'GND1:0', 'R2:1')
      break
    case 'parallel':
      parts.push(v, { ...r2, x: 368, id: 'R1', value: 100 }, { ...r3, id: 'R2' }, { ...g, x: 368 })
      link('V1:0', 'R1:0', 'R2:0')
      link('V1:1', 'GND1:0', 'R2:1')
      link('GND1:0', 'R1:1')
      break
    case 'kcl':
      parts.push(
        v,
        { ...r1, x: 248 },
        { ...r2, x: 376 },
        p('R3', 504, 88, 0, 100),
        p('V2', 624, 208, 90, 6),
        { ...g, x: 376 },
      )
      link('V1:0', 'R1:0')
      link('R1:1', 'R2:0')
      link('R1:1', 'R3:0')
      link('R3:1', 'V2:0')
      link('V1:1', 'GND1:0', 'V2:1')
      link('R2:1', 'GND1:0')
      break
    case 'mixed':
    case 'thevenin':
      parts.push(v, r1, r2, { ...r3, value: id === 'thevenin' ? 400 : 200 }, g)
      link('V1:0', 'R1:0')
      link('R1:1', 'R2:0')
      link('R2:0', 'R3:0')
      link('V1:1', 'GND1:0', 'R3:1')
      link('R2:1', 'GND1:0')
      break
  }
  return { parts, wires }
}
export function fmt(n: number, prec = 4) {
  if (!Number.isFinite(n)) return '—'
  return String(+n.toPrecision(prec))
}
export function scale(v: number, unit: string): [number, string] {
  const n = Math.abs(v)
  if (n >= 1e6) return [v / 1e6, 'M' + unit]
  if (n >= 1000) return [v / 1000, 'k' + unit]
  if (n && n < 1e-3) return [v * 1e6, 'μ' + unit]
  if (n && n < 1) return [v * 1000, 'm' + unit]
  return [v, unit]
}
export function display(v: number, unit: string, prec = 4) {
  const [n, u] = scale(v, unit)
  return fmt(n, prec) + ' ' + u
}
export function label(part: Part) {
  return part.kind === 'SW'
    ? part.value
      ? '闭合'
      : '断开'
    : part.kind === 'GND'
      ? 'GND'
      : display(part.value, units[part.kind])
}
export function getPart(c: Circuit, key: string) {
  return c.parts.find((p) => p.id === key.split(':')[0])!
}
export type Point = { x: number; y: number }
export function pin(c: Circuit, key: string) {
  const part = getPart(c, key),
    s = key.endsWith(':0') ? -1 : 1,
    theta = (part.rot * Math.PI) / 180
  const dx = Math.round(Math.cos(theta)) * s,
    dy = Math.round(Math.sin(theta)) * s
  return part.kind === 'GND'
    ? { x: part.x, y: part.y, dx: 0, dy: -1, ground: true }
    : { x: part.x + dx * 56, y: part.y + dy * 56, dx, dy, ground: false }
}
// Orthogonal wiring. Junctions are made only by shared terminal ids.
export function route(c: Circuit, w: Wire): Point[] {
  const a = pin(c, w.a),
    b = pin(c, w.b)
  if (a.x === b.x || a.y === b.y) return [a, b]
  if (a.ground || b.ground) return [a, a.ground ? { x: b.x, y: a.y } : { x: a.x, y: b.y }, b]
  if (a.dx !== 0 && b.dy !== 0) return [a, { x: b.x, y: a.y }, b]
  if (a.dy !== 0 && b.dx !== 0) return [a, { x: a.x, y: b.y }, b]
  if (a.dx !== 0) {
    const x =
      a.dx === b.dx ? (a.dx > 0 ? Math.max(a.x, b.x) + 64 : Math.min(a.x, b.x) - 64) : (a.x + b.x) / 2
    return [a, { x, y: a.y }, { x, y: b.y }, b]
  }
  const y = a.dy === b.dy ? (a.dy > 0 ? Math.max(a.y, b.y) + 64 : Math.min(a.y, b.y) - 64) : (a.y + b.y) / 2
  return [a, { x: a.x, y }, { x: b.x, y }, b]
}
// KCL leaf elimination gives direction on tree edges. Cyclic ideal-wire currents are indeterminate.
export function currents(c: Circuit, s: ReturnType<typeof solve>) {
  const remaining = new Set(c.wires),
    map = new Map<Wire, number>(),
    load: Record<string, number> = {}
  if (!s.ok) return map
  for (const br of s.branches) {
    load[br.id + ':0'] = br.i
    load[br.id + ':1'] = -br.i
  }
  while (remaining.size) {
    const degree: Record<string, number> = {}
    for (const { a, b } of remaining) {
      degree[a] = (degree[a] || 0) + 1
      degree[b] = (degree[b] || 0) + 1
    }
    const size = remaining.size
    for (const w of remaining) {
      const { a, b } = w
      const leaf = [a, b].find((k) => degree[k] === 1 && load[k] !== undefined)
      if (!leaf) continue
      const other = leaf === a ? b : a
      map.set(w, leaf === a ? -load[a] : load[b])
      if (load[other] !== undefined) load[other] += load[leaf]
      remaining.delete(w)
    }
    if (size === remaining.size) break
  }
  return map
}
export function deletePart(c: Circuit, id: string): Circuit {
  return {
    parts: c.parts.filter((p) => p.id !== id),
    wires: c.wires.filter((w) => ![w.a, w.b].some((k) => k.startsWith(id + ':'))),
  }
}
export function thevenin(c: Circuit) {
  // Validate against the preset topology and solve its open circuit with R3 removed.
  const ref = preset('thevenin')
  if (
    JSON.stringify(c.wires) !== JSON.stringify(ref.wires) ||
    c.parts.length !== 5 ||
    ref.parts.some((p) => !c.parts.some((q) => q.id === p.id))
  )
    return
  const [r1, r2, r3] = ['R1', 'R2', 'R3'].map((k) => getPart(c, k).value)
  const oc = solve(deletePart(c, 'R3'))
  if (!oc.ok) return
  const u = oc.nodes['R2:0'] - oc.nodes['R2:1'],
    r = 1 / (1 / r1 + 1 / r2)
  return { u, r, i: u / (r + r3) }
}
export function valid(c: Circuit) {
  if (
    !c ||
    !Array.isArray(c.parts) ||
    !Array.isArray(c.wires) ||
    c.parts.length > 128 ||
    c.wires.length > 1024
  )
    return false
  const ids = new Set<string>()
  for (const p of c.parts) {
    if (
      !p ||
      typeof p.kind !== 'string' ||
      !Object.hasOwn(names, p.kind) ||
      typeof p.id !== 'string' ||
      !new RegExp('^' + p.kind + '[1-9][0-9]{0,4}$').test(p.id) ||
      ids.has(p.id) ||
      ![p.x, p.y, p.value].every((v) => Number.isFinite(v) && Math.abs(v) <= 1e9) ||
      ![0, 90, 180, 270].includes(p.rot) ||
      (p.kind === 'R' && p.value <= 0) ||
      (p.kind === 'SW' && ![0, 1].includes(p.value))
    )
      return false
    ids.add(p.id)
  }
  return c.wires.every(
    (w) =>
      w &&
      [w.a, w.b].every(
        (k) =>
          typeof k === 'string' &&
          /^[A-Z]+\d+:[01]$/.test(k) &&
          ids.has(k.split(':')[0]) &&
          !(k.startsWith('GND') && k.endsWith(':1')),
      ),
  )
}
