import { useRef, useState, useEffect, type PointerEvent } from 'react'
import {
  MousePointer2,
  Hand,
  Waypoints,
  Undo2,
  Redo2,
  Trash2,
  Minus,
  Plus,
  Scan,
  Eye,
  EyeOff,
  RotateCw,
} from 'lucide-react'
import type { Circuit, Kind, Part, Solution } from './engine.ts'
import { pin, label, route, currents, fmt, type Point } from './model.ts'
export function SymbolShape({ kind, closed = true }: { kind: Kind; closed?: boolean }) {
  const stroke = {
    stroke: 'currentColor',
    strokeWidth: 3,
    fill: 'none',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const
  if (kind === 'GND') return <path {...stroke} d="M0 0V19 M-19 19H19 M-12 27H12 M-5 35H5" />
  if (kind === 'R')
    return <path {...stroke} d="M-56 0H-35L-29 -12 -17 12 -5 -12 7 12 19 -12 31 12 36 0H56" />
  if (kind === 'SW')
    return (
      <g {...stroke}>
        <path d={'M-56 0H-24L' + (closed ? '24 0' : '19 -24') + 'M24 0H56'} />
        <circle cx={-24} r="4" />
        <circle cx={24} r="4" />
      </g>
    )
  return (
    <g {...stroke}>
      <circle r={27} fill="var(--disc,#101f32)" />
      <path d="M-56 0H-27M27 0H56" />
      <path d={kind === 'V' ? 'M-12 -6V6M-18 0H-6M12 -6V6' : 'M-14 0H14L4 -9M14 0L4 9'} />
    </g>
  )
}
export function IconPart({ kind }: { kind: Kind }) {
  return (
    <svg width="54" height="30" viewBox="-60 -33 120 66" className="sym">
      <g
        transform={
          kind === 'GND'
            ? 'translate(0 -22) scale(1.25)'
            : kind === 'V' || kind === 'I'
              ? 'rotate(90) scale(.69)'
              : ''
        }
      >
        <SymbolShape kind={kind} closed={false} />
      </g>
    </svg>
  )
}
export type BoardProps = {
  c: Circuit
  s: Solution
  selected: string
  select: (v: string) => void
  change: (c: Circuit, merge?: string) => void
  add: (k: Kind, pos: Point) => void
  del: () => void
  rotate: () => void
  undo?: () => void
  redo?: () => void
  notify: (msg: string) => void
}
export function Board({
  c,
  s,
  selected,
  select,
  change,
  add,
  del,
  rotate,
  undo,
  redo,
  notify,
}: BoardProps) {
  const svg = useRef<SVGSVGElement>(null)
  const [tool, setTool] = useState(0),
    [from, setFrom] = useState(''),
    [cursor, setCursor] = useState({ x: 0, y: 0 }),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 }),
    [show, setShow] = useState(true)
  const drag = useRef<{ id?: string; start: Point; origin: Point; token: string }>(null)
  const flow = currents(c, s)
  const local = (x: number, y: number) =>
    new DOMPoint(x, y).matrixTransform(svg.current!.getScreenCTM()!.inverse())
  function point(x: number, y: number) {
    const pt = local(x, y)
    return { x: (pt.x - 376 - pan.x) / zoom + 376, y: (pt.y - 208 - pan.y) / zoom + 208 }
  }
  function move(e: PointerEvent) {
    const pos = point(e.clientX, e.clientY)
    setCursor(pos)
    const d = drag.current
    if (!d) return
    const pt = local(e.clientX, e.clientY),
      x = d.origin.x + (pt.x - d.start.x) / (d.id ? zoom : 1),
      y = d.origin.y + (pt.y - d.start.y) / (d.id ? zoom : 1)
    if (!d.id) {
      setPan({ x, y })
      return
    }
    const snap = (v: number) => Math.round(v / 8) * 8
    if (c.parts.some((p) => p.id === d.id && (snap(x) !== p.x || snap(y) !== p.y)))
      change(
        { ...c, parts: c.parts.map((p) => (p.id === d.id ? { ...p, x: snap(x), y: snap(y) } : p)) },
        d.token,
      )
  }
  function start(e: PointerEvent, part?: Part) {
    e.stopPropagation()
    if (tool === 1 || e.button === 1) part = undefined
    else if (!part) {
      select('')
      setFrom('')
      return
    } else if (tool === 2 || from) {
      notify('请点击元件两端的圆形接线点')
      return
    } else select(part.id)
    svg.current!.setPointerCapture(e.pointerId)
    drag.current = {
      id: part?.id,
      origin: part || pan,
      start: local(e.clientX, e.clientY),
      token: String(performance.now()),
    }
  }
  function connect(k: string) {
    if (!from) {
      setFrom(k)
      return
    }
    if (k !== from) {
      if (c.wires.some((w) => (w.a === from && w.b === k) || (w.b === from && w.a === k)))
        notify('这两个端点已连接')
      else if (c.wires.length >= 1024) notify('已达连线上限')
      else change({ ...c, wires: [...c.wires, { a: from, b: k }] })
    }
    setFrom('')
  }
  useEffect(() => {
    if (from && !c.parts.some((p) => from.startsWith(p.id + ':'))) setFrom('')
  }, [c, from])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        document.querySelector('dialog[open]') ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return
      if (e.key === 'Escape') {
        setFrom('')
        setTool(0)
        select('')
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault()
        del()
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        ;(e.shiftKey ? redo : undo)?.()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function fit() {
    const x = c.parts.map((p) => p.x),
      y = c.parts.map((p) => p.y)
    if (!x.length) {
      setPan({ x: 0, y: 0 })
      setZoom(1)
      return
    }
    const z = Math.min(
      1.3,
      736 / (Math.max(...x) - Math.min(...x) + 240),
      416 / (Math.max(...y) - Math.min(...y) + 176),
    )
    setZoom(z)
    setPan({
      x: (376 - (Math.max(...x) + Math.min(...x)) / 2) * z,
      y: (208 - (Math.max(...y) + Math.min(...y)) / 2) * z,
    })
  }
  function scale(f: number) {
    const z = Math.max(0.1, Math.min(3, zoom * f))
    setZoom(z)
    setPan({ x: (pan.x * z) / zoom, y: (pan.y * z) / zoom })
  }
  const now = from && c.parts.some((p) => from.startsWith(p.id + ':')) ? pin(c, from) : null
  return (
    <div
      className="board"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const k = e.dataTransfer.getData('text/x-kind') as Kind
        if (['R', 'V', 'I', 'GND', 'SW'].includes(k)) add(k, point(e.clientX, e.clientY))
      }}
    >
      <div className="float topbar">
        {[MousePointer2, Hand, Waypoints].map((I, i) => (
          <button
            key={i}
            className={tool === i ? 'active' : ''}
            title={['选择与拖动', '平移画布', '连接端点'][i]}
            onClick={() => {
              setTool(i)
              setFrom('')
            }}
          >
            <I />
          </button>
        ))}
        <i />
        <button title="撤销" disabled={!undo} onClick={undo}>
          <Undo2 />
        </button>
        <button title="重做" disabled={!redo} onClick={redo}>
          <Redo2 />
        </button>
        <i />
        <button
          disabled={!c.parts.some((p) => p.id === selected && p.kind !== 'GND')}
          title="旋转元件"
          onClick={rotate}
        >
          <RotateCw />
        </button>
        <button title="删除所选" disabled={!selected} onClick={del}>
          <Trash2 />
        </button>
      </div>
      <span className={'solve-state ' + (!s.ok ? 'warn' : '')}>
        <b />
        {s.ok ? '实时仿真' : c.parts.length ? '检查电路' : '等待接线'}
      </span>
      <svg
        ref={svg}
        className="drawing"
        style={{ cursor: tool === 1 ? 'grab' : tool === 2 || from ? 'crosshair' : 'default' }}
        viewBox="0 0 752 416"
        onPointerDown={(e) => start(e)}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onWheel={(e) => scale(e.deltaY > 0 ? 0.92 : 1.08)}
      >
        <g
          transform={
            'translate(' +
            (376 + pan.x) +
            ' ' +
            (208 + pan.y) +
            ') scale(' +
            zoom +
            ') translate(-376 -208)'
          }
        >
          {c.wires.map((w, i) => {
            const pts = route(c, w),
              d = 'M' + pts.map((p) => p.x + ' ' + p.y).join(' L'),
              f = flow.get(w) || 0
            return (
              <g
                key={i}
                className={'wire ' + (selected === '#' + i ? 'chosen' : '')}
                onPointerDown={(e) => {
                  if (tool !== 1) {
                    e.stopPropagation()
                    select('#' + i)
                  }
                }}
              >
                <path d={d} strokeWidth={15} stroke="transparent" fill="none" />
                <path className="trace" d={d} />
                {Math.abs(f) > 1e-10 && show && (
                  <path
                    d={d}
                    className="flow"
                    style={{ animationDirection: f > 0 ? 'normal' : 'reverse' }}
                  />
                )}
              </g>
            )
          })}
          {c.parts.map((part) => {
            const { x, y, id, kind, rot } = part,
              vertical = rot % 180 !== 0,
              sign = x < 220 ? -1 : 1,
              gnd = kind === 'GND'
            const branch = s.branches.find((b) => b.id === id),
              isSel = id === selected
            const tx = gnd ? 0 : vertical ? sign * 43 : 0,
              ty = gnd ? 57 : vertical ? -5 : -49
            return (
              <g key={id} className={'part ' + (isSel ? 'picked' : '')} data-id={id}>
                <g
                  transform={'translate(' + x + ' ' + y + ')'}
                  onPointerDown={(e) => start(e, part)}
                  style={{ cursor: tool === 1 ? 'grab' : 'move' }}
                  onDoubleClick={() => {
                    if (kind === 'SW')
                      change({
                        ...c,
                        parts: c.parts.map((p) => (p === part ? { ...p, value: +!p.value } : p)),
                      })
                  }}
                >
                  <g transform={'rotate(' + rot + ')'}>
                    <rect
                      x={gnd ? -23 : -46}
                      y={gnd ? 5 : kind === 'R' ? -24 : -34}
                      height={gnd ? 38 : kind === 'R' ? 48 : 68}
                      width={gnd ? 46 : 92}
                      rx={5}
                      className="part-bg"
                    />
                    <SymbolShape kind={kind} closed={!!part.value} />
                  </g>
                  <text x={tx} y={ty} textAnchor={vertical ? (sign === 1 ? 'start' : 'end') : 'middle'}>
                    {gnd ? 'GND' : id}
                    <tspan x={tx} dy="22" fill="#9eb8d5" fontWeight={500}>
                      {!gnd && label(part)}
                    </tspan>
                  </text>
                  {show && branch && kind === 'R' && (
                    <text
                      x={vertical ? -30 : 0}
                      y={vertical ? 5 : 47}
                      textAnchor={vertical ? 'end' : 'middle'}
                      className="read"
                    >
                      {fmt(branch.u)} V
                    </text>
                  )}
                </g>
                {(gnd ? [0] : [0, 1]).map((n) => {
                  const k = id + ':' + n,
                    pt = pin(c, k),
                    linked = c.wires.some((w) => w.a === k || w.b === k)
                  return (
                    <g
                      className={'port ' + (from === k ? 'pending' : '')}
                      key={k}
                      data-pin={k}
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        connect(k)
                      }}
                    >
                      <circle cx={pt.x} cy={pt.y} r={13} fill="transparent" />
                      <circle
                        className="contact"
                        cx={pt.x}
                        cy={pt.y}
                        r={linked ? 4 : 6}
                        fill={linked ? '#6bb6ff' : '#101d2c'}
                      />
                      <title>
                        {k}
                        {s.ok ? ' · ' + fmt(s.nodes[k]) + ' V' : ''}
                      </title>
                    </g>
                  )
                })}
              </g>
            )
          })}
          {now && (
            <path
              d={'M' + now.x + ' ' + now.y + 'H' + cursor.x + 'V' + cursor.y}
              stroke="#44e6af"
              strokeWidth="2"
              strokeDasharray="5 4"
              fill="none"
              pointerEvents="none"
            />
          )}
        </g>
      </svg>
      <div className="board-hint">
        {from
          ? '已选 ' + from + '，点击另一端连接 · Esc 取消'
          : tool === 1
            ? '拖动画布平移'
            : tool === 2
              ? '依次点击两个圆形端点连线'
              : '拖动元件移动 · 点击端点连线'}
      </div>
      <div className="float zoom">
        <button title="切换电压与电流动画" className={show ? 'lit' : ''} onClick={() => setShow(!show)}>
          {show ? <Eye /> : <EyeOff />}
        </button>
        <i />
        <button title="缩小" onClick={() => scale(0.85)}>
          <Minus />
        </button>
        <button
          title="恢复 100%"
          onClick={() => {
            setZoom(1)
            setPan({ x: 0, y: 0 })
          }}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button title="放大" onClick={() => scale(1 / 0.85)}>
          <Plus />
        </button>
        <i />
        <button title="适应画布" onClick={fit}>
          <Scan />
        </button>
      </div>
    </div>
  )
}
