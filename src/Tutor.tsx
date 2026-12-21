import { useEffect, useRef, useState } from 'react'
import {
  Bot,
  Settings2,
  Send,
  Trash2,
  CircuitBoard,
  ArrowUpRight,
  ShieldCheck,
  ChartNoAxesCombined,
  Calculator,
} from 'lucide-react'
import { solve, type Circuit } from './engine.ts'
import { display, label } from './model.ts'
import { topics } from './topics.ts'
import { Modal, request, type Config } from './shared.tsx'
import type { Sheet } from './Lab.tsx'

export function Settings({
  config,
  close,
  save,
}: {
  config: Config
  close: () => void
  save: (v: Config) => void
}) {
  const [err, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function apply(data?: FormData) {
    setError('')
    setBusy(true)
    try {
      save(await request('config', data ? Object.fromEntries(data) : undefined, data ? 'POST' : 'DELETE'))
      close()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="模型服务设置" close={close}>
      <form
        className="settings"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          apply(new FormData(e.currentTarget))
        }}
      >
        <div className="row green">
          <ShieldCheck />
          {config.configured ? '已配置 · 发送提问时验证连接' : '离线计算模式 · 尚未配置模型'}
        </div>
        <label>
          兼容 OpenAI 的服务地址
          <input required type="url" name="baseUrl" defaultValue={config.baseUrl} />
        </label>
        <label>
          模型名称
          <input required name="model" defaultValue={config.model} />
        </label>
        <label>
          API 密钥
          <input
            required
            name="apiKey"
            autoComplete="new-password"
            type="password"
            placeholder="请输入密钥，保存时需重新填写"
          />
        </label>
        <p className="muted">
          请选择支持 Chat Completions
          和工具调用的服务。密钥仅保存在本机服务进程内存，重启将重新读取环境配置。提问时会将对话与实验数据发送到指定服务。
        </p>
        {err && <p className="warn">{err}</p>}
        <div className="row">
          {config.configured && (
            <button className="btn" type="button" disabled={busy} onClick={() => apply()}>
              切换为离线
            </button>
          )}
          <button disabled={busy} className="btn primary ml-auto">
            保存配置
          </button>
        </div>
      </form>
    </Modal>
  )
}
export const modes = ['从零讲解', '考试冲刺', '错题分析', '故障诊断']
type Call = { name: string; args: unknown; result: unknown }
type Message = { role: 'assistant' | 'user'; content: string; calls?: Call[] }
type Props = {
  config: Config
  open: () => void
  doc: Sheet
  goLab: () => void
  seed: { text: string; mode: number }
  active: boolean
}
function Scan({ c }: { c: Circuit }) {
  const resistors = c.parts.filter((p) => p.kind === 'R')
  const [id, setResistorId] = useState(''),
    p = resistors.find((p) => p.id === id) || resistors[0]
  if (!p) return <p className="muted">添加一个电阻后可扫描参数。</p>
  return (
    <div className="sweep">
      <div className="row">
        <ChartNoAxesCombined />
        电阻参数扫描
        <select
          className="ml-auto"
          aria-label="扫描元件"
          value={p.id}
          onChange={(e) => setResistorId(e.target.value)}
        >
          {resistors.map((r) => (
            <option key={r.id}>{r.id}</option>
          ))}
        </select>
      </div>
      <table className="branches">
        <thead>
          <tr>
            <th>{p.id} 阻值</th>
            <th>支路电压</th>
            <th>支路电流</th>
            <th>总吸收功率</th>
          </tr>
        </thead>
        <tbody>
          {[0.5, 0.75, 1, 1.5, 2].map((k) => {
            const value = p.value * k,
              r = solve({ ...c, parts: c.parts.map((q) => (q === p ? { ...p, value } : q)) }),
              b = r.branches.find((q) => q.id === p.id)
            return (
              <tr key={k} className={k === 1 ? 'sel' : ''}>
                <td>{display(value, 'Ω')}</td>
                {b ? (
                  <>
                    <td>{display(b.u, 'V')}</td>
                    <td>{display(b.i, 'A')}</td>
                    <td>{display(r.power, 'W')}</td>
                  </>
                ) : (
                  <td colSpan={3}>{r.error}</td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
export function Tutor({ config, open, doc, goLab, seed, active }: Props) {
  const [mode, setMode] = useState(0),
    [text, setQuestion] = useState(''),
    [history, setHistory] = useState<Message[]>([]),
    [working, setBusy] = useState(false),
    [error, setError] = useState(''),
    [query, setQuery] = useState('')
  const log = useRef<HTMLDivElement>(null),
    { c } = doc,
    s = solve(c)
  useEffect(() => {
    setMode(seed.mode)
    setQuestion(seed.text)
    setError('')
    setQuery('')
  }, [seed])
  useEffect(() => {
    if (active && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [history, active, working])
  useEffect(() => {
    setHistory([])
    setError('')
  }, [config])
  async function send() {
    if (working || !text.trim() || !config.configured) return
    const question: Message = { role: 'user', content: text.trim() },
      old = history
    const current = [...old, question]
    setHistory(current)
    setQuestion('')
    setBusy(true)
    setError('')
    try {
      const data = await request('chat', {
        mode: modes[mode],
        circuit: c,
        context: '本次电路名称 ' + doc.name,
        messages: current.slice(-23).map(({ role, content }) => ({ role, content })),
      })
      setHistory([...current, { role: 'assistant', content: data.answer, calls: data.calls }])
    } catch (e) {
      setHistory(old)
      setQuestion(question.content)
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const prompts = [
    '按节点解释这个电路的电压与电流。',
    '请对 R1 做参数扫描，比较 100 Ω、200 Ω 和 300 Ω。',
    '检索基尔霍夫定律，用它检查当前电路。',
    '诊断当前接线并给出修改建议。',
  ]
  return (
    <main className="workspace tutor">
      <aside className="scroll">
        <div className="section-heading">
          <CircuitBoard />
          实验上下文
        </div>
        <div className="context">
          <button className="row" onClick={goLab}>
            {doc.name}
            <ArrowUpRight />
          </button>
          <p className="tiny">
            {c.parts.length} 个元件　{c.wires.length} 条导线
          </p>
          {c.parts.map((p) => (
            <div className="row" key={p.id}>
              <span className="mono">{p.id}</span>
              <span className="ml-auto">{label(p)}</span>
            </div>
          ))}
          <details>
            <summary>端点连接关系</summary>
            {c.wires.map(({ a, b }, i) => (
              <p className="mono" key={i}>
                {a} ↔ {b}
              </p>
            ))}
          </details>
        </div>
        <div className="section-heading ruled">
          <Bot />
          学习模式
        </div>
        <div className="cases">
          {modes.map((m, i) => (
            <button key={m} className={mode === i ? 'on' : ''} onClick={() => setMode(i)}>
              {m}
              {mode === i && <span className="ml-auto">✓</span>}
            </button>
          ))}
        </div>
        <p className="tiny px-5">
          {config.configured ? '发送时带入当前电路与最近对话。' : '模式将在配置模型后用于讲解。'}
        </p>
        <div className="mt-auto p-5">
          <button onClick={open} className="btn w-full">
            <Settings2 />
            模型服务设置
          </button>
        </div>
      </aside>
      <div className="chat">
        <div className="row bench-title">
          <Bot />
          <strong>AI 智能助教</strong>
          <small>{config.configured ? config.model : '离线计算模式'}</small>
          {config.configured && (
            <button
              className="btn ml-auto"
              disabled={working}
              onClick={() => {
                setHistory([])
                setQuestion('')
                setError('')
              }}
            >
              <Trash2 />
              清空对话
            </button>
          )}
        </div>
        {config.configured ? (
          <>
            <div className="scroll talk" ref={log}>
              {!history.length && (
                <div className="opening">
                  <h2>想了解当前电路的哪一部分？</h2>
                  <p className="muted">模型会先调用电路求解工具。点击调用记录可以查看参数与结果。</p>
                  {prompts.map((t) => (
                    <button key={t} onClick={() => setQuestion(t)}>
                      {t}
                      <ArrowUpRight />
                    </button>
                  ))}
                </div>
              )}
              {history.map((m, i) => (
                <article className={m.role} key={i}>
                  <strong>{m.role === 'user' ? '你' : 'AI 助教'}</strong>
                  {m.calls?.map((call, j) => (
                    <details key={j}>
                      <summary>工具调用　{call.name}</summary>
                      <pre>{JSON.stringify(call, null, 2)}</pre>
                    </details>
                  ))}
                  <p>{m.content}</p>
                </article>
              ))}
              {working && <p className="green">正在等待模型与工具返回结果…</p>}
            </div>
            {error && <div className="notice">{error}</div>}
            <div className="compose">
              <textarea
                placeholder="输入问题，Enter 发送，Shift + Enter 换行"
                value={text}
                maxLength={12000}
                disabled={working}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (!e.nativeEvent.isComposing && e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    send()
                  }
                }}
              />
              <button className="btn primary" disabled={!text.trim() || working} onClick={send}>
                <Send />
                发送
              </button>
              <p className="tiny">AI 生成的讲解和练习需要核验。请勿输入密钥或隐私信息。</p>
            </div>
          </>
        ) : (
          <div className="scroll offline">
            <div className="row">
              <div>
                <h2>本地电路分析</h2>
                <p className="muted">以下数据由本地求解器计算，未调用大语言模型。</p>
              </div>
              <button className="btn primary ml-auto" onClick={open}>
                配置模型
              </button>
            </div>
            {text && <p className="draft">待提问　{text}</p>}
            <h3 className="row">
              <Calculator />
              节点电压法求解
            </h3>
            {s.ok ? (
              <>
                <div className="equations">
                  {s.steps.map((line, i) => (
                    <div className="row" key={i}>
                      <span>{String(i + 1).padStart(2, '0')}</span>
                      {line}
                    </div>
                  ))}
                </div>
                <Scan c={c} />
              </>
            ) : (
              <div className="notice">{s.error}</div>
            )}
            <h3>本地知识检索</h3>
            <input
              placeholder="输入关键词，如 整流"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {topics
              .filter((t) => (t.title + t.summary + t.detail + t.formula).includes(query.trim()))
              .map((t) => (
                <details key={t.id}>
                  <summary>{t.title}</summary>
                  <p>{t.summary}</p>
                  <p className="green">{t.formula}</p>
                  {t.detail}
                </details>
              ))}
            {!topics.some((t) => (t.title + t.summary + t.detail + t.formula).includes(query.trim())) && (
              <p>未匹配到知识点</p>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
