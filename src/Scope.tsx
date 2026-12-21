import { useEffect, useRef, useState } from 'react'
import { Activity, Download, Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { measure, waveAt, type WaveParams, type WaveMode } from './engine.ts'
import { fmt } from './model.ts'
import { download } from './shared.tsx'
export const baseWave: WaveParams = {
  mode: 'sine',
  amplitude: 10,
  frequency: 50,
  drop: 0.7,
  limit: 5.1,
  gain: 2,
}
export const waveNames = {
  sine: '正弦交流',
  half: '半波整流',
  full: '全波桥式整流',
  zener: '稳压限幅',
  opamp: '反相运放',
}
const formula = {
  sine: 'u = A sin(2πft)',
  half: 'u = max(0, uᵢ − Vd)',
  full: 'u = max(0, |uᵢ| − 2Vd)',
  zener: 'u = min(Uz, max(0, uᵢ − Vd))',
  opamp: 'u = clip(−G·uᵢ, −Us, Us)',
}
function Dial({
  name,
  v,
  unit,
  min,
  max,
  step,
  set,
}: {
  name: string
  v: number
  unit: string
  min: number
  max: number
  step: number
  set: (n: number) => void
}) {
  const [raw, setRawValue] = useState<string>()
  return (
    <div className="dial">
      <div className="row">
        <label>{name}</label>
        <div className="ml-auto">
          <input
            aria-label={name}
            type="number"
            value={raw ?? v}
            step={step}
            min={min}
            max={max}
            onChange={(e) => {
              const n = e.target.value
              setRawValue(n)
              if (n && +n >= min && +n <= max) set(+n)
            }}
            onBlur={() => setRawValue(undefined)}
          />
          {unit}
        </div>
      </div>
      <input
        aria-label={name + '滑块'}
        className="range"
        type="range"
        {...{ min, max, step }}
        value={v}
        onChange={(e) => set(+e.target.value)}
      />
    </div>
  )
}
export function Scope({ p, set }: { p: WaveParams; set: (p: WaveParams) => void }) {
  const [run, setRunning] = useState(true),
    [input, setShowInput] = useState(true),
    [timebase, setTimebase] = useState(0),
    [marker, setMarker] = useState<number>(),
    canvas = useRef<HTMLCanvasElement>(null),
    phase = useRef(0)
  const m = measure(p),
    mode = p.mode,
    windowMs = timebase || 3000 / p.frequency,
    range = Math.max(1, p.amplitude, m.max) * 1.25
  const dial = (
    k: Exclude<keyof WaveParams, 'mode'>,
    name: string,
    unit: string,
    min: number,
    max: number,
    step: number,
  ) => <Dial key={k} {...{ min, max, step, name, unit }} v={p[k]} set={(n) => set({ ...p, [k]: n })} />
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext('2d')!
    let raf = 0,
      start = performance.now()
    function draw(now: number) {
      const W = el.clientWidth,
        H = el.clientHeight,
        dpr = window.devicePixelRatio || 1
      if (W < 90 || H < 90) return
      if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
        el.width = Math.round(W * dpr)
        el.height = Math.round(H * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      const w = W - 78,
        h = H - 56,
        x0 = 52,
        y0 = 22
      ctx.font = '12px Menlo, monospace'
      for (let i = 0; i <= 50; i++) {
        const x = x0 + (w * i) / 50,
          y = y0 + (h * i) / 50
        ctx.beginPath()
        ctx.moveTo(x, y0)
        ctx.lineTo(x, y0 + h)
        ctx.moveTo(x0, y)
        ctx.lineTo(x0 + w, y)
        ctx.strokeStyle = i % 5 === 0 ? '#293e51' : '#152231'
        ctx.stroke()
        if (i % 10 === 0) {
          ctx.fillStyle = '#92a9c1'
          ctx.textAlign = 'center'
          ctx.fillText(fmt((i / 50) * windowMs, 3), x, y0 + h + 21)
        }
        if (i % 5 === 0) {
          ctx.fillStyle = '#97adc3'
          ctx.textAlign = 'right'
          ctx.fillText(fmt(((25 - i) / 25) * range, 3), x0 - 9, y + 4)
        }
      }
      ctx.strokeStyle = '#53708c'
      ctx.beginPath()
      ctx.moveTo(x0, y0 + h / 2)
      ctx.lineTo(x0 + w, y0 + h / 2)
      ctx.stroke()
      if (run) phase.current = (phase.current + (now - start) / 6000) % 1
      start = now
      for (const key of ['input', 'output'] as const) {
        if (key === 'input' && (!input || mode === 'sine')) continue
        ctx.save()
        ctx.strokeStyle = key === 'input' ? '#459cff' : '#40edb6'
        ctx.lineWidth = key === 'input' ? 1.6 : 2.25
        ctx.shadowColor = ctx.strokeStyle
        ctx.shadowBlur = 6
        ctx.beginPath()
        const N = Math.max(Math.ceil(w * 2), Math.ceil(p.frequency * windowMs * 0.12))
        for (let i = 0; i <= N; i++) {
          const t = ((i / N) * windowMs) / 1000 + phase.current / p.frequency
          ctx.lineTo(x0 + (i / N) * w, y0 + (h / 2) * (1 - waveAt(p, t)[key] / range))
        }
        ctx.stroke()
        ctx.restore()
      }
      if (marker != null) {
        const t = (marker * windowMs) / 1000,
          u = waveAt(p, t + phase.current / p.frequency),
          x = marker * w + x0
        ctx.strokeStyle = '#97adc3'
        ctx.beginPath()
        ctx.moveTo(x, y0)
        ctx.lineTo(x, y0 + h)
        ctx.stroke()
        ctx.fillStyle = '#ecf6ff'
        ctx.textAlign = x > W / 2 ? 'right' : 'left'
        ctx.fillText(fmt(1000 * t) + ' ms   ' + fmt(u.output) + ' V', x + (x > W / 2 ? -8 : 8), y0 + 16)
      }
      if (run) raf = requestAnimationFrame(draw)
    }
    const obs = new ResizeObserver(() => {
      cancelAnimationFrame(raf)
      draw(performance.now())
    })
    obs.observe(el)
    return () => {
      cancelAnimationFrame(raf)
      obs.disconnect()
    }
  }, [p, run, marker, input, timebase])
  const csv = () => {
    const N = 4096
    download(
      mode + '.csv',
      't_ms,input_V,output_V\n' +
        Array.from({ length: N + 1 }, (_, i) => {
          const t = (i / N) * windowMs,
            y = waveAt(p, t / 1000 + phase.current / p.frequency)
          return [t, y.input, y.output].join(',')
        }).join('\n'),
      'text/csv',
    )
  }
  return (
    <main className="workspace scope">
      <div className="scope-main">
        <div className="row scope-title">
          <Activity />
          虚拟示波器
          <button className="btn ml-auto" onClick={csv}>
            <Download />
            导出波形
          </button>
          <button className="btn primary" onClick={() => setRunning(!run)}>
            {run ? <Pause /> : <Play />}
            {run ? '暂停' : '运行'}
          </button>
        </div>
        <div className="scope-screen">
          <div className="row trace-labels">
            <span className="green">━ 输出电压 (V)</span>
            {mode !== 'sine' && (
              <label>
                <input type="checkbox" checked={input} onChange={(e) => setShowInput(e.target.checked)} />{' '}
                输入参考
              </label>
            )}
            <span className="ml-auto mono">
              {fmt(range / 5)} V/div　{fmt(windowMs / 10)} ms/div
            </span>
          </div>
          <canvas
            ref={canvas}
            onPointerLeave={() => setMarker(undefined)}
            onPointerMove={(e) =>
              setMarker(
                Math.max(0, Math.min(1, (e.nativeEvent.offsetX - 52) / (e.currentTarget.clientWidth - 78))),
              )
            }
          />
          <div className="row tiny justify-between">
            <span>{run ? '慢速滚动显示' : '波形已冻结'} · 横轴为相对时间 (ms)</span>
            <span>悬停读取输出</span>
          </div>
        </div>
        <div className="measurements">
          {[
            ['峰峰值', m.pp],
            ['有效值', m.rms],
            ['平均值', m.mean],
            ['最大值', m.max],
            ['标称周期', m.period * 1000],
          ].map(([l, v], i) => (
            <div key={l}>
              {l}
              <b>
                {fmt(+v, 5)} <small>{i === 4 ? 'ms' : 'V'}</small>
              </b>
            </div>
          ))}
        </div>
      </div>
      <aside className="scroll">
        <div className="section-heading">
          <SlidersHorizontal />
          信号参数
          <button
            title="恢复默认信号"
            className="icon ml-auto"
            onClick={() => {
              set(baseWave)
              setTimebase(0)
              phase.current = 0
              setShowInput(true)
            }}
          >
            <RotateCcw />
          </button>
        </div>
        <div className="scope-controls">
          <label>
            仿真实验
            <select value={mode} onChange={(e) => set({ ...p, mode: e.target.value as WaveMode })}>
              {Object.entries(waveNames).map(([v, name]) => (
                <option value={v} key={v}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {dial('amplitude', '输入峰值', 'V', 0.1, 30, 0.1)}
          {dial('frequency', '频率', 'Hz', 1, 1000, 1)}
          {mode !== 'sine' && mode !== 'opamp' && dial('drop', '单管压降', 'V', 0, 1.5, 0.05)}
          {mode === 'opamp' && dial('gain', '反相增益幅值', '倍', 0.1, 10, 0.1)}
          {(mode === 'zener' || mode === 'opamp') &&
            dial('limit', mode === 'opamp' ? '饱和限值' : '稳压值', 'V', 0.1, 24, 0.1)}
          <label>
            水平时基
            <select value={timebase} onChange={(e) => setTimebase(+e.target.value)}>
              {[0, 1, 5, 10, 20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n ? n / 10 + ' ms/div' : '自动 · 3 个输入周期'}
                </option>
              ))}
            </select>
          </label>
          <p className="mono green">{formula[mode]}</p>
          <p className="tiny">
            采用理想化静态传输模型。未模拟储能、负载变化、滤波和器件频率响应。示波器独立于直流画布。
          </p>
        </div>
      </aside>
    </main>
  )
}
