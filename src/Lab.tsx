import { useRef, useState, type ReactNode } from 'react'
import {
  Box,
  BookOpen,
  ChevronRight,
  CircleHelp,
  Save,
  RotateCcw,
  FolderOpen,
  FilePlus2,
  Download,
  Upload,
  Trash2,
  Cpu,
  SlidersHorizontal,
  Activity,
  Power,
  Zap,
  ArrowUpRight,
  Bot,
  CircuitBoard,
  TriangleAlert,
  Radio,
  Split,
  GitFork,
  Shuffle,
} from 'lucide-react'
import { solve, type Kind, type Circuit, type Part } from './engine.ts'
import {
  display,
  names,
  units,
  defaultValues,
  presets,
  preset,
  label,
  scale,
  fmt,
  valid,
  deletePart,
  thevenin,
  type Point,
} from './model.ts'
import { Board, IconPart } from './Board.tsx'
import { Modal, download } from './shared.tsx'
export type Sheet = { c: Circuit; id: string; name: string }
export function sheet(id: string): Sheet {
  return { id, name: presets.find((x) => x[0] === id)?.[1] || '自定义电路', c: preset(id) }
}
export function useProject() {
  const [doc, set] = useState<Sheet>(() => {
    try {
      const data = JSON.parse(localStorage.getItem('cm-live') || 'null')
      if (valid(data?.c)) return data
    } catch {}
    return sheet('mixed')
  })
  const [prev, setPast] = useState<Sheet[]>([]),
    [next, setFuture] = useState<Sheet[]>([]),
    [selection, select] = useState('R1'),
    [resetKey, setKey] = useState(0),
    [tab, setTab] = useState(0)
  const merge = useRef('')
  function save(d: Sheet) {
    set(d)
    try {
      localStorage.setItem('cm-live', JSON.stringify(d))
    } catch {}
  }
  function commit(d: Sheet, token = '') {
    if (!token || merge.current !== token) setPast([...prev.slice(-79), doc])
    merge.current = token
    setFuture([])
    save(d)
  }
  function change(c: Circuit, token = '') {
    commit({ ...doc, c }, token)
  }
  function load(d: Sheet) {
    commit(d)
    select(d.c.parts.find((p) => p.kind === 'R')?.id || '')
    setTab(d.id === 'thevenin' ? 1 : 0)
    setKey((x) => x + 1)
  }
  function back(forward: boolean) {
    const a = forward ? next : prev,
      b = forward ? prev : next
    if (!a.length) return
    ;(forward ? setFuture : setPast)(a.slice(0, -1))
    ;(forward ? setPast : setFuture)([...b, doc])
    merge.current = ''
    save(a.at(-1)!)
    select('')
  }
  const selected = (
    selection.startsWith('#')
      ? doc.c.wires[+selection.slice(1)]
      : doc.c.parts.some((p) => p.id === selection)
  )
    ? selection
    : ''
  function patch(id: string, obj: Partial<Part>, merge = '') {
    change({ ...doc.c, parts: doc.c.parts.map((p) => (p.id === id ? { ...p, ...obj } : p)) }, merge)
  }
  return {
    doc,
    load,
    change,
    patch,
    select,
    selected,
    tab,
    setTab,
    resetKey,
    undo: prev.length ? () => back(false) : undefined,
    redo: next.length ? () => back(true) : undefined,
  }
}
function Readout({
  color,
  icon,
  name,
  value,
  unit,
}: {
  color: string
  icon: ReactNode
  name: string
  value?: number
  unit: string
}) {
  const [v, u] = scale(value ?? 0, unit)
  return (
    <div className="readout" style={{ color }}>
      <span>{icon}</span>
      <label>{name}</label>
      <strong>
        {value === undefined
          ? '—'
          : (Math.abs(v) >= 0.01 && Math.abs(v) < 1e4) || v === 0
            ? v.toFixed(2)
            : fmt(v)}{' '}
        <small>{u}</small>
      </strong>
    </div>
  )
}
function EditValue({ part, update }: { part: Part; update: (v: number, token?: string) => void }) {
  const [temp, setDraftValue] = useState<string | null>(null),
    v = part.value,
    kind = part.kind,
    positive = kind === 'R'
  const key = useRef(''),
    min = positive ? 1 : kind === 'I' ? -0.1 : -24,
    max = positive ? 1000 : kind === 'I' ? 0.1 : 24
  const input = (text: string) => {
    setDraftValue(text)
    const n = Number(text)
    if (text && Number.isFinite(n) && Math.abs(n) <= 1e9 && (!positive || n > 0)) update(n, key.current)
  }
  if (kind === 'GND') return <p className="muted">全局参考电位 0 V</p>
  if (kind === 'SW')
    return (
      <button className="btn primary w-full" onClick={() => update(+!v)}>
        切换为{v ? '断开' : '闭合'}
      </button>
    )
  return (
    <>
      <div className="value-field row">
        <label htmlFor="part-value">{positive ? '阻值' : kind === 'V' ? '电压' : '电流'}</label>
        <div>
          <input
            type="number"
            step="any"
            id="part-value"
            value={temp ?? v}
            onFocus={(e) => {
              key.current = String(performance.now())
              e.target.select()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            onChange={(e) => input(e.target.value)}
            onBlur={() => setDraftValue(null)}
          />
          <span>{units[kind]}</span>
        </div>
      </div>
      {temp !== null && (!temp || +temp !== v) && (
        <small className="warn">请输入有效{positive ? '正' : ''}数值，绝对值不超过 10⁹</small>
      )}
      <input
        className="range"
        type="range"
        aria-label="快速调节"
        min={min}
        max={max}
        value={v}
        step={positive ? 1 : kind === 'I' ? 0.001 : 0.1}
        onPointerDown={() => (key.current = String(performance.now()))}
        onChange={(e) => update(+e.target.value, key.current)}
      />
      <div className="row justify-between tiny">
        <span>{display(min, units[kind])}</span>
        <span>{display(max, units[kind])}</span>
      </div>
    </>
  )
}
const store = 'cm-saved',
  colors = ['#409aff', '#37d9b0', '#f4b960', '#b297ff', '#ef7db7']
function list(): Sheet[] {
  try {
    return JSON.parse(localStorage.getItem(store) || '[]').filter((d: Sheet) => valid(d.c))
  } catch {
    return []
  }
}
export function Lab({
  project,
  notify,
  ask,
}: {
  project: ReturnType<typeof useProject>
  notify: (msg: string) => void
  ask: () => void
}) {
  const { doc, change, selected, select, undo, redo, load, patch, resetKey, tab, setTab } = project
  const { c, id, name } = doc,
    s = solve(c),
    part = c.parts.find((p) => p.id === selected),
    supply = s.branches.find((b) => c.parts.find((p) => p.id === b.id)?.kind === 'V') || s.branches[0],
    absorb = s.branches.filter((b) => b.p > 0),
    eq = id === 'thevenin' ? thevenin(c) : null
  const [dialog, setDialog] = useState(''),
    [saved, setSaved] = useState(list),
    [title, setTitle] = useState('')
  const file = useRef<HTMLInputElement>(null)
  function add(kind: Kind, pos?: Point) {
    if (c.parts.length >= 128) return notify('已达元件数量上限')
    let i = 1
    while (c.parts.some((p) => p.id === kind + i)) i++
    let at = pos
    if (!at)
      for (const y of [208, 88, 328])
        for (const x of [272, 128, 416, 624, 520])
          if (!at && !c.parts.some((p) => Math.abs(p.x - x) < 98 && Math.abs(p.y - y) < 96)) at = { x, y }
    const p = {
      kind,
      id: kind + i,
      rot: kind === 'V' || kind === 'I' ? 90 : 0,
      x: Math.round((at?.x ?? 368) / 8) * 8,
      y: Math.round((at?.y ?? 208) / 8) * 8,
      value: defaultValues[kind],
    }
    change({ ...c, parts: [...c.parts, p] })
    select(p.id)
  }
  function del() {
    if (!selected) return
    change(part ? deletePart(c, part.id) : { ...c, wires: c.wires.filter((_, i) => '#' + i !== selected) })
    select('')
  }
  function write(data: Sheet[]) {
    try {
      localStorage.setItem(store, JSON.stringify(data))
      setSaved(data)
      return true
    } catch {
      notify('存储空间不足，请导出 JSON')
      return false
    }
  }
  return (
    <main className="lab workspace">
      <aside className="library scroll">
        <div className="section-heading">
          <Box />
          元件库
          <button className="icon ml-auto" title="使用说明" onClick={() => setDialog('实验台操作说明')}>
            <CircleHelp />
          </button>
        </div>
        <div className="parts-grid">
          {(['R', 'V', 'I', 'SW', 'GND'] as Kind[]).map((k) => (
            <button
              key={k}
              draggable
              title={'点击或拖入' + names[k]}
              onDragStart={(e) => e.dataTransfer.setData('text/x-kind', k)}
              onClick={() => add(k)}
            >
              <IconPart kind={k} />
              {names[k]}
            </button>
          ))}
          <button onClick={() => load(sheet('blank'))} title="创建空白电路，可撤销">
            <FilePlus2 size={22} />
            新建电路
          </button>
        </div>
        <div className="helper">点击添加或拖入画布</div>
        <div className="section-heading ruled">
          <BookOpen />
          实验案例
        </div>
        <div className="cases">
          {presets.slice(0, -1).map(([k, n, t], i) => {
            const I = [CircuitBoard, Radio, Split, GitFork, Shuffle][i]
            return (
              <button key={k} title={t} className={id === k ? 'on' : ''} onClick={() => load(sheet(k))}>
                <I />
                {n}
                <ChevronRight className="ml-auto" />
              </button>
            )
          })}
        </div>
        <div className="mt-auto files">
          <button onClick={() => setDialog('我的电路')}>
            <FolderOpen />
            我的电路<span className="ml-auto mono">{saved.length}</span>
          </button>
        </div>
      </aside>
      <div className="bench">
        <div className="bench-title row">
          <strong>{name}</strong>
          <small>DC</small>
          <div className="ml-auto row gap-2">
            <button className="btn plain" onClick={() => setDialog('重置电路')}>
              <RotateCcw />
              重置
            </button>
            <button
              className="btn"
              title="保存电路"
              onClick={() => {
                setTitle(name)
                setDialog('保存电路')
              }}
            >
              <Save />
              保存
            </button>
          </div>
        </div>
        <Board
          key={resetKey}
          {...{ c, s, change, selected, select, undo, redo, add, del, notify }}
          rotate={() => part && patch(part.id, { rot: (part.rot + 90) % 360 })}
        />
        <section className="results">
          <div className="row tabs">
            {['支路数据', '求解过程', '端点电位'].map((n, i) => (
              <button key={n} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>
                {n}
              </button>
            ))}
            <button
              className="ml-auto export"
              disabled={!s.ok}
              title="导出支路数据 CSV"
              onClick={() =>
                download(
                  name + '.csv',
                  '\uFEFF元件,电压(V),电流(A),功率(W)\n' +
                    s.branches.map((b) => [b.id, b.u, b.i, b.p].join(',')).join('\n'),
                  'text/csv',
                )
              }
            >
              <Download />
              导出数据
            </button>
          </div>
          <div className="scroll">
            {!s.ok ? (
              <div className="notice">
                <TriangleAlert size={18} />
                {s.error}
              </div>
            ) : tab === 1 ? (
              <div className="steps">
                {eq && (
                  <div className="green">
                    R3 开路时 Uoc = {display(eq.u, 'V')}，电压源置零得 Rth = R1 ∥ R2 = {display(eq.r, 'Ω')}
                    。接回 R3，IL = Uoc / (Rth + R3) = {display(eq.i, 'A')}。
                  </div>
                )}
                {s.steps.map((line, i) => (
                  <p key={i}>
                    {i + 1}. {line}
                  </p>
                ))}
              </div>
            ) : tab === 2 ? (
              <div className="terminal-list">
                {Object.entries(s.nodes).map(([key, value]) => (
                  <div key={key}>
                    {key}
                    <span>{display(value, 'V')}</span>
                  </div>
                ))}
              </div>
            ) : (
              <table className="branches">
                <thead>
                  <tr>
                    <th>元件</th>
                    <th>参数</th>
                    <th>电压 U</th>
                    <th>电流 I</th>
                    <th>功率 P</th>
                  </tr>
                </thead>
                <tbody>
                  {s.branches.map((b) => {
                    const q = c.parts.find((p) => p.id === b.id)!
                    return (
                      <tr
                        key={b.id}
                        className={b.id === selected ? 'sel' : ''}
                        onClick={() => select(b.id)}
                      >
                        <td>
                          {b.id} <span>{names[q.kind]}</span>
                        </td>
                        <td>{label(q)}</td>
                        <td>{display(b.u, 'V')}</td>
                        <td>{display(b.i, 'A')}</td>
                        <td>{display(b.p, 'W')}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>
      <aside className="inspect scroll">
        <div className="section-heading">
          <Activity />
          实时测量
        </div>
        <div className="meters">
          <Readout
            color="#53adff"
            icon={<Zap />}
            name={(supply?.id || '电源') + ' 电压'}
            value={supply?.u}
            unit="V"
          />
          <Readout
            color="#44e6af"
            icon={<Activity />}
            name={(supply?.id || '电源') + ' 电流幅值'}
            value={supply ? Math.abs(supply.i) : undefined}
            unit="A"
          />
          <Readout
            color="#ffc16b"
            icon={<Power />}
            name="总吸收功率"
            value={s.ok ? s.power : undefined}
            unit="W"
          />
        </div>
        {absorb.length > 0 && (
          <div className="distribution">
            <label>功率分布</label>
            <div className="stack">
              {absorb.map((b, i) => (
                <div
                  title={b.id + ' ' + display(b.p, 'W')}
                  key={b.id}
                  style={{ width: (b.p / s.power) * 100 + '%', background: colors[i % 5] }}
                />
              ))}
            </div>
            <div className="legend">
              {absorb.map((b, i) => (
                <button key={b.id} onClick={() => select(b.id)}>
                  <i style={{ background: colors[i % 5] }} />
                  {b.id} <em>{fmt((b.p / s.power) * 100, 3)}%</em>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="section-heading ruled">
          <SlidersHorizontal />
          元件属性
          {selected && (
            <button title="删除" className="ml-auto icon" onClick={del}>
              <Trash2 />
            </button>
          )}
        </div>
        <div className="props">
          {part ? (
            <>
              <div className="row part-descr">
                <IconPart kind={part.kind} />
                <b>{part.id}</b>
                {names[part.kind]}
              </div>
              <EditValue
                key={part.id + ':' + resetKey}
                part={part}
                update={(value, token) => patch(part.id, { value }, token)}
              />
            </>
          ) : selected ? (
            <div>
              导线 {c.wires[+selected.slice(1)]?.a} ↔ {c.wires[+selected.slice(1)]?.b}
            </div>
          ) : (
            '选中画布中的元件即可编辑参数。'
          )}
        </div>
        <div className="assist-cta mt-auto">
          <button onClick={ask}>
            <Bot />
            分析当前电路
            <ArrowUpRight className="ml-auto" />
          </button>
        </div>
      </aside>
      <div className="lab-status row">
        <Cpu />
        改进节点电压法
        <span /> {c.parts.length} 个元件
        <span />
        {c.wires.length} 条导线<div className="ml-auto">电流参考方向 0 → 1 · 负功率表示供电</div>
      </div>
      {dialog && (
        <Modal title={dialog} close={() => setDialog('')}>
          {dialog === '实验台操作说明' ? (
            <div className="help">
              <p>
                单击或拖入元件。点击两个圆形端点即可连线，端点允许分支。导线交叉或重叠不会自动连接，只有共用端点才算连接。所有地端相通。
              </p>
              <p>
                水平元件默认左侧为 0 端，竖直元件默认上侧为 0
                端。旋转时端号随之旋转，悬停查看编号。蓝色亮点沿电流方向移动，速度只作示意。端电压 U = φ₀ −
                φ₁。
              </p>
              <p>
                滚轮缩放，手形工具平移。选中元件或导线后按 Delete 删除。按 Esc 取消接线，Ctrl / ⌘ + Z
                撤销。重置、切换预设和新建均可撤销。
              </p>
              <p>
                当前画布自动缓存在本浏览器。使用「保存」另存电路，或在「我的电路」中导入、导出 JSON 文件。
              </p>
            </div>
          ) : dialog === '重置电路' ? (
            <>
              <p>恢复到当前案例的初始电路？此操作可以撤销。</p>
              <button
                className="btn primary"
                onClick={() => {
                  load(sheet(id))
                  setDialog('')
                }}
              >
                确认重置
              </button>
            </>
          ) : dialog === '保存电路' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (
                  title.trim() &&
                  write([{ ...doc, name: title.trim() }, ...saved.filter((q) => q.name !== title.trim())])
                ) {
                  setDialog('')
                  notify('已保存至「我的电路」')
                }
              }}
            >
              <label>
                电路名称
                <input
                  autoFocus
                  maxLength={32}
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <p className="muted">
                {saved.some((q) => q.name === title.trim())
                  ? '已有同名电路，保存将覆盖。'
                  : '保存在当前浏览器，可从「我的电路」导出。'}
              </p>
              <button disabled={!title.trim()} className="btn primary">
                确认保存
              </button>
            </form>
          ) : (
            <>
              <div className="row gap-3">
                <button className="btn" onClick={() => file.current?.click()}>
                  <Upload />
                  导入 JSON
                </button>
                <button
                  className="btn"
                  onClick={() => download(name + '.json', JSON.stringify(doc, null, 2))}
                >
                  <Download />
                  导出当前电路
                </button>
              </div>
              <input
                hidden
                type="file"
                accept=".json"
                ref={file}
                onChange={async (e) => {
                  const f = e.currentTarget.files?.[0]
                  if (!f) return
                  try {
                    if (f.size > 300000) throw Error()
                    const d = JSON.parse(await f.text())
                    if (!valid(d.c) || typeof d.name !== 'string' || !presets.some(([k]) => k === d.id))
                      throw Error()
                    load({ c: d.c, id: d.id, name: d.name.slice(0, 32) })
                    setDialog('')
                  } catch {
                    setDialog('')
                    notify('文件格式无效或超过 300 KB')
                  }
                }}
              />
              {!saved.length && <p className="muted">尚无已保存的电路。</p>}
              {saved.map((d) => (
                <div key={d.name} className="row saved">
                  <button
                    onClick={() => {
                      load(d)
                      setDialog('')
                    }}
                  >
                    {d.name}
                  </button>
                  <button
                    className="icon ml-auto"
                    title="删除存档"
                    onClick={() => {
                      if (confirm('确定删除存档「' + d.name + '」？'))
                        write(saved.filter((q) => q.name !== d.name))
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </>
          )}
        </Modal>
      )}
    </main>
  )
}
