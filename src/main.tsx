import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bot,
  CircuitBoard,
  AudioWaveform,
  Network,
  ClipboardCheck,
  Play,
  Settings,
  ChevronRight,
  X,
  CloudOff,
  Check,
} from 'lucide-react'
import { Lab, useProject, sheet, type Sheet } from './Lab.tsx'
import { Tutor, Settings as ConfigDialog } from './Tutor.tsx'
import { baseWave, Scope } from './Scope.tsx'
import { Graph, Exam } from './Study.tsx'
import { request, type Config } from './shared.tsx'
import { type WaveMode } from './engine.ts'
import './style.css'
const tabs = ['电路实验室', '示波器', 'AI 助教', '考试中心', '知识图谱']
const icons = [CircuitBoard, AudioWaveform, Bot, ClipboardCheck, Network]
const instructions = [
  '打开电路实验室，观察元件、导线与实时读数。',
  '已加载串联分压电路。12 V 电源接 100 Ω 和 200 Ω 电阻。',
  '已将 R1 调至 200 Ω。也可以在右侧手动微调。',
  '查看求解过程，核对两只电阻的分压与供电功率。',
  '核对计算结果。配置模型后点击「发送」查看工具调用与讲解。',
  '观察全波整流，调整单管压降，比较输入和输出。',
  '完成三道题并提交，查看解析与各知识点正确率。',
]
function App() {
  const project = useProject(),
    [page, setPage] = useState(0),
    [wave, setWave] = useState(baseWave),
    [config, setConfig] = useState<Config>({
      configured: false,
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
    }),
    [modal, setSettingsOpen] = useState(false),
    [seed, setPrompt] = useState({ text: '', mode: 0 }),
    [toast, setToast] = useState(''),
    [demo, setDemoStep] = useState(0)
  const timer = useRef(0),
    before = useRef<Sheet | null>(null)
  function notify(msg: string) {
    clearTimeout(timer.current)
    setToast(msg)
    timer.current = window.setTimeout(() => setToast(''), 2600)
  }
  useEffect(() => {
    request('config')
      .then(setConfig)
      .catch(() => notify('本机服务未连接，当前仅可使用离线功能'))
  }, [])
  const open = () => setSettingsOpen(true)
  function discuss(text = '请结合当前电路，逐步解释各支路的电压、电流与功率。', mode = 0) {
    setPrompt({ text, mode })
    setPage(2)
  }
  function finish() {
    setDemoStep(0)
    if (before.current) {
      project.load(before.current)
      before.current = null
    }
    setPage(0)
  }
  function advance() {
    const n = demo + 1
    if (n > 7) {
      finish()
      return
    }
    setDemoStep(n)
    if (n === 1) {
      before.current = project.doc
      setPage(0)
    }
    if (n === 2) project.load(sheet('series'))
    if (n === 3) {
      project.patch('R1', { value: 200 })
      project.select('R1')
    }
    if (n === 4) project.setTab(1)
    if (n === 5) discuss('请调用求解工具，解释电流为何变化。对比 R1 为 100 Ω 和 200 Ω 时的结果。')
    if (n === 6) {
      setWave({ ...baseWave, mode: 'full' })
      setPage(1)
    }
    if (n === 7) setPage(3)
  }
  return (
    <div className="app" style={{ '--demo': demo ? '52px' : '0px' } as React.CSSProperties}>
      <header className="nav row">
        <div className="brand row" title="AI电工电子虚拟实验室">
          <img src="/mark.svg" alt="" />
          CircuitMind <b>AI</b>
        </div>
        <nav>
          {tabs.map((name, i) => {
            const Icon = icons[i]
            return (
              <button
                key={name}
                className={i === page ? 'current' : ''}
                disabled={!!demo && page !== i}
                onClick={() => setPage(i)}
              >
                <Icon />
                {name}
              </button>
            )
          })}
        </nav>
        <div className="ml-auto row nav-end">
          <button className={'status ' + (config.configured ? 'green' : '')} onClick={open}>
            {config.configured ? <Check /> : <CloudOff />}
            {config.configured ? '已配置模型' : '离线计算'}
          </button>
          <button className="icon" aria-label="模型设置" title="模型设置" onClick={open}>
            <Settings />
          </button>
          <button className="btn primary" onClick={demo ? finish : advance}>
            {demo ? <X /> : <Play />}
            {demo ? '退出演示' : '演示模式'}
          </button>
        </div>
      </header>
      {demo > 0 && (
        <div className="demo row">
          <b>答辩演示　{demo} / 7</b>
          <span>{instructions[demo - 1]}</span>
          <button className="btn ml-auto" onClick={advance}>
            {demo === 7 ? '结束演示' : '下一步'}
            <ChevronRight />
          </button>
        </div>
      )}
      {page === 0 && (
        <Lab {...{ project, notify }} ask={() => (demo ? notify('演示第 5 步将进入助教') : discuss())} />
      )}
      {page === 1 && <Scope p={wave} set={setWave} />}
      <div hidden={page !== 2}>
        <Tutor
          key={String(config.configured) + config.baseUrl + config.model}
          {...{ config, open, seed }}
          doc={project.doc}
          active={page === 2}
          goLab={() => (demo ? notify('退出演示后可返回电路实验室') : setPage(0))}
        />
      </div>
      <div hidden={page !== 3}>
        <Exam
          configured={config.configured}
          onConfig={open}
          onDiscuss={(t) => {
            if (demo) {
              setDemoStep(0)
              if (before.current) project.load(before.current)
              before.current = null
            }
            discuss(t, 2)
          }}
          demo={demo === 7}
        />
      </div>
      {page === 4 && (
        <Graph
          onDiscuss={(t) => discuss(t)}
          onLab={(id) => {
            project.load(sheet(id))
            setPage(0)
          }}
          onWave={(id) => {
            setWave({ ...baseWave, mode: id as WaveMode })
            setPage(1)
          }}
        />
      )}
      {modal && (
        <ConfigDialog
          config={config}
          save={(c) => {
            setConfig(c)
            notify(c.configured ? '已保存配置，发送问题时验证连接' : '已切换为离线计算模式')
          }}
          close={() => setSettingsOpen(false)}
        />
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
