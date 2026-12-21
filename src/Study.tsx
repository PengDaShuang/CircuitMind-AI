import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  History,
  RefreshCcw,
  Search,
  X,
} from 'lucide-react'
import {
  analyze,
  asNumber,
  bank,
  builtin,
  correct,
  paperFrom,
  wrongItems,
  type Item,
  type Paper,
  type Question,
  type RecordEntry,
} from './bank.ts'
import { topics } from './topics.ts'
import './study.css'

const code = (n: number) => String(n).padStart(2, '0')
const lines = ['电路基础', '交流与电机', '电子技术']
const ink = ['#55acff', '#44e6af', '#b2a1ff']

// 节点内部用电路符号提示每个主题。箭头表达学习依赖，不是电流方向。
const symbols = [
  'M-15 -6H15M-15 6H-9M-3 6H3M9 6H15',
  'M-22 0H-15V-10H-9V-14H9V-6H-9V-10M-15 0V10H-9V6H9V14H-9V10M15 -10V10M9 -10H15M9 10H15M15 0H22',
  'M-18 0H18M-13 -4L-9 0L-13 4M0 0V-18M-4 -13L0 -17L4 -13M13 -4L17 0L13 4M-2 0A2 2 0 1 0 2 0A2 2 0 1 0 -2 0',
  'M-21 0H-16A8 8 0 1 0 0 0A8 8 0 1 0 -16 0M-11 0H-5M-8 -3V3M0 0H5V-4H16V4H5V0M16 0H21',
  'M-19 0C-14 -18 -5 -18 0 0S14 18 19 0',
  'M-15 11H16V-12ZM10 11V5H16',
  'M0 0V-18M0 0L16 9M0 0L-16 9M-3 -15L0 -18L3 -15M11 10L16 9L14 4M-11 10L-16 9L-14 4',
  'M-19 0H-16A16 16 0 1 0 16 0A16 16 0 1 0 -16 0M16 0H19M-7 7V-7L0 4L7 -7V7',
  'M-18 -12H18V12H-18ZM0 -12V12M-13 0H-5M-9 -4V4M5 0H13',
  'M-20 0H-10V-12L10 0L-10 12V0M10 -12V12M10 0H20',
  'M-18 0H-7M-7 -14V14M-7 -6L8 -14V-19M-7 6L8 14V19M2 14H8L5 8',
  'M-12 -17V17L16 0ZM-20 -8H-12M-20 8H-12M16 0H22M-8 -6H-4M-8 6H-4M-6 4V8',
]

const points = topics.map((_, i) => [130 + (i % 4) * 232, 99 + Math.floor(i / 4) * 182])
function connection(i: number, j: number) {
  const [x, y] = points[i],
    [tx, ty] = points[j]
  if (y === ty) {
    if (j - i > 1) return `M${x + 31} ${y} h26 l12 12 v73 l10 10 h${tx - x - 158} l10 -10 v-73 l12 -12 h20`
    return `M${x + 31} ${y} H${tx - 39}`
  }
  if (x === tx && i === 0) {
    const left = j === 4 ? 65 : 36
    return `M99 99 H${left + 10} l-10 10 V${ty - 10} l10 10 H91`
  }
  const mid = i === 4 ? 246 : 478
  return `M${x + (i === 4 ? 31 : -31)} ${y} H${mid + (i === 4 ? -10 : 10)} L${mid} ${y + 10} V${ty - 10} l10 10 H${tx - 39}`
}
const links = topics.flatMap((t, j) => t.related.map((id) => [topics.findIndex((k) => k.id === id), j]))
type GraphProps = {
  onLab: (id: string) => void
  onWave: (id: string) => void
  onDiscuss: (text: string) => void
}

export function Graph({ onLab, onWave, onDiscuss }: GraphProps) {
  const [selected, pick] = useState(2)
  const [query, setQuery] = useState('')
  const aside = useRef<HTMLElement>(null)
  const current = topics[selected]
  const color = ink[Math.floor(selected / 4)]
  const found = topics.flatMap((t, i) =>
    [t.title, t.summary, t.formula, t.detail, t.id]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase())
      ? [i]
      : [],
  )
  function show(i: number) {
    setQuery('')
    pick(i)
    aside.current?.scrollTo(0, 0)
  }
  return (
    <div className="st-root st-graph">
      <section className="st-map">
        <header className="st-maphead">
          <h2>知识图谱</h2>
          <span className="st-muted">12 个知识点</span>
          <label className="st-search">
            <Search size={16} />
            <input
              value={query}
              onChange={(ev) => setQuery(ev.target.value)}
              aria-label="查找知识点"
              placeholder="查找知识点或公式"
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' && !ev.nativeEvent.isComposing && found.length) show(found[0])
                if (ev.key === 'Escape') setQuery('')
              }}
            />
            {query && (
              <button title="清空搜索" onClick={() => setQuery('')}>
                <X size={14} />
              </button>
            )}
          </label>
        </header>
        <div className="st-paper">
          <svg viewBox="0 0 956 592" className="st-network" aria-label="电工电子学习路径">
            <defs>
              {[...ink, '#465875'].map((c, i) => (
                <marker
                  key={c}
                  id={'st-arrow' + i}
                  markerWidth="8"
                  markerHeight="8"
                  refX="6.5"
                  refY="4"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path fill={c} d="M0 0L8 4L0 8L2 4Z" />
                </marker>
              ))}
            </defs>
            {lines.map((name, i) => (
              <g key={name}>
                <text
                  x="36"
                  y={30 + i * 182}
                  fill={ink[i]}
                  fontSize="14"
                  fontWeight="600"
                  letterSpacing="1"
                >
                  {code(i + 1)}　{name}
                </text>
                <path d={`M185 ${25 + i * 182}H918`} stroke="#203044" strokeDasharray="4 5" />
              </g>
            ))}
            {links.map(([i, j]) => {
              const active = !query && (selected === i || selected === j)
              const c = active ? ink[Math.floor(j / 4)] : '#465875'
              return (
                <g key={i + '-' + j}>
                  <path
                    d={connection(i, j)}
                    fill="none"
                    stroke={c}
                    strokeWidth={active ? 2 : 1.6}
                    markerEnd={`url(#st-arrow${active ? Math.floor(j / 4) : 3})`}
                  />
                  {active && (
                    <path
                      d={connection(i, j)}
                      fill="none"
                      className="st-flow"
                      stroke="#deffff"
                      strokeWidth="2"
                      strokeDasharray="5 70"
                    />
                  )}
                </g>
              )
            })}
            {topics.map((t, i) => {
              const [x, y] = points[i]
              const c = ink[Math.floor(i / 4)]
              const active = selected === i
              return (
                <g
                  key={t.id}
                  style={{ color: c, opacity: found.includes(i) ? 1 : 0.26 }}
                  className={'st-node' + (active ? ' st-picked' : '')}
                  transform={`translate(${x} ${y})`}
                  onClick={() => show(i)}
                  role="button"
                  aria-label={t.title}
                  aria-pressed={active}
                  tabIndex={0}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault()
                      show(i)
                    }
                  }}
                >
                  <rect width="160" height="113" y="-43" x="-80" fill="transparent" />
                  {active && (
                    <>
                      <circle
                        r="40"
                        fill={c}
                        fillOpacity=".075"
                        stroke={c}
                        strokeOpacity=".55"
                        strokeDasharray="3 5"
                      />
                      <circle r="35" stroke={c} strokeWidth="1.5" fill="none" />
                    </>
                  )}
                  <circle
                    className="st-ring"
                    r="30"
                    fill={active ? c : '#101d2d'}
                    stroke={c}
                    strokeOpacity={active ? 1 : 0.65}
                  />
                  <path
                    fill="none"
                    stroke={active ? '#051525' : c}
                    strokeWidth="2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    d={symbols[i]}
                  />
                  <text
                    fontSize="17"
                    fill={active ? c : '#dfeaf8'}
                    textAnchor="middle"
                    y="63"
                    fontWeight={active ? 700 : 500}
                  >
                    {t.title}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
        <footer className="st-mapfoot">
          <span>
            {query
              ? found.length
                ? `匹配 ${found.length} 个知识点，按回车定位首项`
                : '没有匹配项，请尝试其他关键词'
              : '沿箭头查看学习顺序，选择节点查看公式与实验。'}
          </span>
          <span className="st-mono">{code(selected + 1)} / 12</span>
        </footer>
      </section>
      <aside className="st-topic" ref={aside}>
        <div className="st-section" style={{ color }}>
          {lines[Math.floor(selected / 4)]}　/　{code(selected + 1)}
          <span className="st-fill" />
          <button title="上一个知识点" onClick={() => show((selected + 11) % 12)}>
            <ChevronLeft size={18} />
          </button>
          <button title="下一个知识点" onClick={() => show((selected + 1) % 12)}>
            <ChevronRight size={18} />
          </button>
        </div>
        <h1>{current.title}</h1>
        <p>{current.summary}</p>
        <div className="st-formula" style={{ borderColor: color, color }}>
          {current.formula}
        </div>
        <p>{current.detail}</p>
        <h3>例题速算</h3>
        <p>{current.sample}</p>
        <h3>关联实验</h3>
        <div className="st-links">
          {current.experiments.map(([kind, id, title]) => (
            <button key={id} onClick={() => (kind === 'lab' ? onLab(id) : onWave(id))}>
              {title}
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
        <button
          className="st-btn st-wide"
          onClick={() => onDiscuss('请围绕「' + current.title + '」解释公式的适用条件并演算一个例子。')}
        >
          <Bot size={17} />
          向助教提问
        </button>
      </aside>
    </div>
  )
}

type ExamProps = {
  configured: boolean
  onConfig: () => void
  onDiscuss: (text: string) => void
  demo: boolean
}
const typeNames = { choice: '单选题', judge: '判断题', calc: '计算题' }
type Tab = 'practice' | 'wrongs' | 'history'
const tabs: [Tab, string][] = [
  ['practice', '在线练习'],
  ['wrongs', '错题本'],
  ['history', '学情分析'],
]
const textOf = (q: Question, answer: string) => answer + (q.unit ? ' ' + q.unit : '')
const dateOf = (t: number) => new Date(t).toLocaleString('zh-CN', { hour12: false })
function Tag({ item }: { item: Item }) {
  const generated = item.source === 'ai'
  return (
    <span className={generated ? 'st-tag st-ai' : 'st-tag'}>
      {generated ? 'AI 生成 · 未核验' : '内置 · 已核验'}
    </span>
  )
}

function validPaper(p: Paper): boolean {
  return (
    p &&
    typeof p.name === 'string' &&
    Array.isArray(p.items) &&
    p.items.length > 0 &&
    Array.isArray(p.answers) &&
    p.answers.length === p.items.length &&
    p.answers.every((a) => typeof a === 'string') &&
    p.items.every(
      ({ source, q }) =>
        ['ai', 'bank'].includes(source) &&
        q &&
        typeof q.id === 'string' &&
        typeof q.text === 'string' &&
        typeof q.answer === 'string' &&
        typeof q.explanation === 'string' &&
        typeof q.topic === 'string' &&
        (q.type === 'calc'
          ? asNumber(q.answer) !== null
          : ['choice', 'judge'].includes(q.type) &&
            Array.isArray(q.options) &&
            q.options.every((o) => typeof o === 'string') &&
            q.options.includes(q.answer)),
    )
  )
}

function load(key: string, demo: boolean) {
  const fallback = { history: [] as RecordEntry[], paper: builtin(demo) }
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null') as typeof fallback
    if (
      !cached ||
      !Array.isArray(cached.history) ||
      !cached.history.every((p) => validPaper(p) && Number.isFinite(p.time))
    )
      return fallback
    return {
      history: cached.history,
      paper: !demo && validPaper(cached.paper) ? cached.paper : fallback.paper,
    }
  } catch {
    return fallback
  }
}

function Mastery({ papers, label }: { papers: Paper[]; label: string }) {
  const { right, total, score, byTopic } = analyze(papers)
  return (
    <section className="st-box st-mastery">
      <h3>{label}</h3>
      <div className="st-count">
        <strong className="st-mono">
          {score ?? '—'}
          <small>%</small>
        </strong>
        <span>
          答对 {right} / {total} 题
        </span>
      </div>
      <div className="st-bars">
        {[...byTopic.entries()]
          .sort((a, b) => a[1].right / a[1].total - b[1].right / b[1].total)
          .map(([title, s]) => {
            const pct = Math.round((100 * s.right) / s.total)
            return (
              <div className="st-bar" key={title}>
                <div>
                  <span>{title}</span>
                  <span className="st-mono">
                    {s.right}/{s.total}　{pct}%
                  </span>
                </div>
                <div className="st-track">
                  <i style={{ width: pct + '%', background: pct >= 80 ? '#44e6af' : '#429dff' }} />
                </div>
              </div>
            )
          })}
      </div>
      <p className="st-muted">
        各知识点按答对题次占比统计，优先显示正确率较低的知识点。{!total ? '暂无可统计的答题记录。' : ''}
      </p>
    </section>
  )
}

/** 独立 key 防止进入演示模式时复用常规练习状态。 */
export function Exam(props: ExamProps) {
  return <ExamSession key={props.demo ? 'demo' : 'normal'} {...props} />
}
function ExamSession({ configured, onConfig, onDiscuss, demo }: ExamProps) {
  const key = 'cm.study.v1.' + (demo ? 'demo' : 'normal')
  const [initial] = useState(() => load(key, demo))
  const [history, setHistory] = useState(initial.history)
  const [paper, setPaper] = useState(initial.paper)
  const [tab, setTab] = useState<Tab>('practice')
  const [index, setIndex] = useState(0)
  const [review, setReview] = useState<RecordEntry | null>(null)
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [stored, setStored] = useState(true)
  const [aiStats, setAiStats] = useState(false)
  const [page, setPage] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  useEffect(
    () => () => {
      request.current?.abort()
    },
    [],
  )
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify({ history, paper }))
      setStored(true)
    } catch {
      setStored(false)
    }
  }, [history, paper, key])
  const wrong = wrongItems(history)
  const item = paper.items[index],
    q = item.q
  const answer = paper.answers[index]
  const valid = paper.items.map(({ q }, i) =>
    q.type === 'calc' ? asNumber(paper.answers[i]) !== null : !!paper.answers[i],
  )
  const count = valid.filter(Boolean).length
  const ready = count === paper.items.length
  const score = review && analyze([review])
  const completed = history.filter((p) => p.name === '综合练习').length
  const stats = history.filter((p) => p.items.some((i) => i.source === (aiStats ? 'ai' : 'bank')))
  const generated = paper.items.some((i) => i.source === 'ai')
  const aiTopic = topic || q.topic

  function top() {
    root.current?.scrollTo({ top: 0 })
  }
  function change(t: Tab, r: RecordEntry | null = null) {
    setTab(t)
    setReview(r)
    setNotice('')
    setPage(0)
    top()
  }
  function start(p: Paper) {
    if (paper.answers.some(Boolean) && !window.confirm('新练习会替换尚未提交的答案，继续吗？')) return
    setPaper(p)
    setIndex(0)
    change('practice')
  }
  function respond(value: string) {
    setPaper({ ...paper, answers: paper.answers.map((a, i) => (i === index ? value : a)) })
    setNotice('')
  }
  function jump(i: number) {
    setIndex(i)
    setNotice('')
    top()
  }
  function submit() {
    if (!ready) {
      jump(valid.indexOf(false))
      setNotice('请先完成这道题，再提交答卷。')
      return
    }
    const saved = { ...paper, time: Date.now() }
    setHistory([saved, ...history].slice(0, 100))
    setPaper(builtin(demo, '', completed + Number(paper.name === '综合练习')))
    setIndex(0)
    change('practice', saved)
  }
  async function generate() {
    if (!configured) {
      onConfig()
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setNotice('')
    try {
      const r = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: aiTopic }),
        signal: controller.signal,
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || '模型服务暂时不可用。')
      const next = paperFrom(
        aiTopic + ' · AI 专项',
        data.questions.map((q: Question) => ({ source: 'ai', q })),
      )
      if (!validPaper(next)) throw new Error('未获得完整题目，请重试。')
      start(next)
    } catch (e) {
      if (!controller.signal.aborted)
        setNotice(e instanceof Error ? e.message : '生成失败，请检查模型设置。')
    } finally {
      setBusy(false)
      request.current = null
    }
  }
  function retry(items: Item[]) {
    start(paperFrom('错题重练', items))
  }
  function explain(item: Item, a: string) {
    const { q, source } = item
    onDiscuss(
      `请分析这道${source === 'ai' ? 'AI 生成、尚未核验的' : '内置'}题，先独立验算，再讲解解题思路。\n${q.text}\n${q.options?.join(' / ') || ''}\n我的作答为 ${textOf(q, a)}，参考答案为 ${textOf(q, q.answer)}。`,
    )
  }
  function result(i: Item, a: string) {
    const { q } = i,
      ok = correct(q, a)
    return (
      <article key={q.id} className="st-answer">
        <div className="st-row">
          <b className={ok ? 'st-ok' : 'st-bad'}>
            {ok ? <Check size={16} /> : <X size={16} />}
            {ok ? '答对' : '答错'}
          </b>
          <span>
            {q.topic} · {typeNames[q.type]}
          </span>
          <Tag item={i} />
        </div>
        <h3>{q.text}</h3>
        {q.type === 'choice' && (
          <p className="st-muted">{q.options?.map((o, i) => 'ABCD'[i] + '. ' + o).join('　')}</p>
        )}
        <p>
          你的答案　<span className={ok ? 'st-ok' : 'st-bad'}>{textOf(q, a)}</span>　　 参考答案　
          <span className="st-ok">{textOf(q, q.answer)}</span>
        </p>
        <p className="st-expl">{q.explanation}</p>
        <div className="st-row">
          <button className="st-link" onClick={() => explain(i, a)}>
            向助教提问
            <ArrowUpRight size={14} />
          </button>
          {!ok && (
            <button className="st-link" onClick={() => retry([i])}>
              重练此题
              <RefreshCcw size={13} />
            </button>
          )}
        </div>
      </article>
    )
  }
  return (
    <div className="st-root st-exam" ref={root}>
      <div className="st-shell">
        <div className="st-title">
          <h2>智能考试中心</h2>
          <div className="st-tabs">
            {tabs.map(([id, label]) => (
              <button
                disabled={busy}
                key={id}
                className={tab === id ? 'st-active' : ''}
                onClick={() => change(id)}
              >
                {label}
                {id === 'wrongs' && <small>{wrong.length}</small>}
              </button>
            ))}
          </div>
          <span className="st-fill" />
          <span className={stored ? 'st-muted' : 'st-bad'}>
            {!stored
              ? '存储空间不足，仅本次有效'
              : demo
                ? '演示记录与日常练习分开保存'
                : '记录保存在当前浏览器'}
          </span>
        </div>
        {notice && (
          <div className="st-notice" role="alert">
            <CircleAlert size={16} />
            {notice}
          </div>
        )}
        {review && score ? (
          <div className="st-columns">
            <section className="st-box">
              <div className="st-resulthead">
                <div>
                  <h2>{review.name} · 答卷解析</h2>
                  <p className="st-muted">
                    {dateOf(review.time)}　答对 {score.right} / {score.total} 题
                  </p>
                </div>
                <button className="st-btn st-primary" onClick={() => change(tab)}>
                  {tab === 'history' ? '返回历史' : '继续练习'}
                  <ArrowRight size={16} />
                </button>
              </div>
              {review.items.map((q, i) => result(q, review.answers[i]))}
            </section>
            <aside className="st-aside">
              <Mastery papers={[review]} label="本次正确率" />
              <button className="st-btn st-wide" onClick={() => change('history')}>
                <History size={16} />
                查看历史成绩
              </button>
            </aside>
          </div>
        ) : tab === 'practice' ? (
          <div className="st-columns">
            <section className="st-box st-question">
              <div className="st-qhead">
                <span>{paper.name}</span>
                <span className="st-muted">/</span>
                <span className="st-muted">{q.topic}</span>
                <span className="st-fill" />
                <Tag item={item} />
              </div>
              <div className="st-qa">
                <div className="st-order">
                  <strong>{code(index + 1)}</strong> / {code(paper.items.length)}{' '}
                  <span>{typeNames[q.type]}</span>
                </div>
                <h2>{q.text}</h2>
                {q.type === 'calc' ? (
                  <>
                    <label className="st-num">
                      <input
                        autoComplete="off"
                        aria-label="计算结果"
                        value={answer}
                        onChange={(ev) => respond(ev.target.value.slice(0, 64))}
                        placeholder="输入数值"
                      />
                      {q.unit}
                    </label>
                    <p className={answer && !valid[index] ? 'st-bad' : 'st-muted'}>
                      {answer && !valid[index]
                        ? '请输入有效数值，单位不用填写。'
                        : '按题目所给单位作答，允许 1% 相对误差。标准答案为零时需填零。'}
                    </p>
                  </>
                ) : (
                  <div className="st-options">
                    {q.options?.map((o, i) => (
                      <button
                        key={o}
                        className={answer === o ? 'st-selected' : ''}
                        aria-pressed={answer === o}
                        onClick={() => respond(o)}
                      >
                        <span>{String.fromCharCode(65 + i)}</span>
                        {o}
                        {answer === o && <Check size={18} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="st-qfoot">
                <button className="st-btn" disabled={index === 0} onClick={() => jump(index - 1)}>
                  <ArrowLeft size={15} />
                  上一题
                </button>
                <span className="st-fill" />
                {index < paper.items.length - 1 && (
                  <button className="st-btn st-primary" onClick={() => jump(index + 1)}>
                    下一题
                    <ArrowRight size={15} />
                  </button>
                )}
                {(index === paper.items.length - 1 || ready) && (
                  <button className="st-btn st-primary" disabled={busy} onClick={submit}>
                    <ClipboardCheck size={16} />
                    提交答卷
                  </button>
                )}
              </div>
            </section>
            <aside className="st-aside">
              <section className="st-box st-panel">
                <div className="st-row">
                  <h3>答题进度</h3>
                  <span className="st-fill" />
                  <span>
                    已答 {count} / {paper.items.length}
                  </span>
                </div>
                <div className="st-track">
                  <i style={{ width: (100 * count) / paper.items.length + '%' }} />
                </div>
                <div className="st-answersheet">
                  {paper.items.map((it, i) => (
                    <button
                      key={it.q.id}
                      title={i + 1 + ' · ' + it.q.topic}
                      onClick={() => jump(i)}
                      aria-current={i === index}
                      className={valid[i] ? 'st-answered' : ''}
                    >
                      {code(i + 1)}
                    </button>
                  ))}
                </div>
                <p className="st-muted">
                  {generated
                    ? 'AI 题目和答案尚未核验，成绩单独统计。'
                    : '交卷后查看解析。错题将自动收录，重练答对后移出。'}
                </p>
              </section>
              <section className="st-box st-panel">
                <h3>组卷设置</h3>
                <div className="st-select">
                  <select
                    aria-label="练习范围"
                    value={topic}
                    disabled={busy}
                    onChange={(ev) => setTopic(ev.target.value)}
                  >
                    <option value="">{demo ? '答辩演示 · 3 题' : '综合练习 · 6 题'}</option>
                    {topics.map((t) => (
                      <option key={t.id} value={t.title}>
                        {t.title} · 3 题
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} />
                </div>
                <button
                  className="st-btn st-wide"
                  disabled={busy}
                  onClick={() => start(builtin(demo, topic, completed))}
                >
                  开始所选练习
                </button>
                <button className="st-btn st-wide st-ai-btn" disabled={busy} onClick={generate}>
                  <Bot size={16} />
                  {busy ? '正在生成 3 道题…' : configured ? 'AI 生成专项题' : '配置模型以生成专项题'}
                </button>
                {busy && (
                  <button className="st-link" onClick={() => request.current?.abort()}>
                    取消生成
                  </button>
                )}
                <p className="st-muted">
                  内置 {bank.length} 题。AI 专项主题为「{aiTopic}」，生成题目需自行核验。
                </p>
              </section>
            </aside>
          </div>
        ) : tab === 'wrongs' ? (
          <section className="st-box">
            <div className="st-resulthead">
              <div>
                <h2>待巩固 · {wrong.length} 题</h2>
                <p className="st-muted">按最近 100 份答卷中每题的最后一次作答更新。</p>
              </div>
              {wrong.length > 0 && (
                <button
                  className="st-btn st-primary"
                  onClick={() => retry(wrong.filter((i) => i.source === wrong[0].source).slice(0, 6))}
                >
                  重练最近{wrong[0].source === 'ai' ? ' AI ' : '内置'}错题（至多 6 题）
                  <ArrowRight size={16} />
                </button>
              )}
            </div>
            {wrong.length ? (
              wrong.slice(page * 6, page * 6 + 6).map((it) => {
                const h = history.find((p) => p.items.includes(it))!
                return result(it, h.answers[h.items.indexOf(it)])
              })
            ) : (
              <div className="st-empty">
                <h3>暂无待巩固题目</h3>
                <button className="st-btn" onClick={() => change('practice')}>
                  进入练习
                  <ArrowRight size={15} />
                </button>
              </div>
            )}
            {wrong.length > 6 && (
              <div className="st-qfoot">
                <button
                  className="st-btn"
                  disabled={page === 0}
                  onClick={() => {
                    setPage(page - 1)
                    top()
                  }}
                >
                  上一页
                </button>
                <span className="st-fill" />
                {page + 1} / {Math.ceil(wrong.length / 6)}
                <span className="st-fill" />
                <button
                  className="st-btn"
                  disabled={(page + 1) * 6 >= wrong.length}
                  onClick={() => {
                    setPage(page + 1)
                    top()
                  }}
                >
                  下一页
                </button>
              </div>
            )}
          </section>
        ) : (
          <div className="st-columns">
            <section className="st-box">
              <div className="st-resulthead">
                <div>
                  <h2>历史成绩</h2>
                  <p className="st-muted">保留最近 100 份答卷，内置与 AI 题分开统计。</p>
                </div>
                <div className="st-toggle">
                  <button className={aiStats ? '' : 'st-tab-on'} onClick={() => setAiStats(false)}>
                    内置题
                  </button>
                  <button className={aiStats ? 'st-tab-on' : ''} onClick={() => setAiStats(true)}>
                    AI 题 · 未核验
                  </button>
                </div>
              </div>
              {stats.length ? (
                <table className="st-history">
                  <thead>
                    <tr>
                      <th>提交时间</th>
                      <th>练习</th>
                      <th>答对</th>
                      <th>百分制</th>
                      <th>答卷</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.map((p) => {
                      const s = analyze([p])
                      return (
                        <tr key={p.time}>
                          <td>{dateOf(p.time)}</td>
                          <td>{p.name}</td>
                          <td>
                            {s.right} / {s.total}
                          </td>
                          <td className="st-ok">{s.score}</td>
                          <td>
                            <button className="st-link" onClick={() => change('history', p)}>
                              解析
                              <ChevronRight size={13} />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              ) : (
                <div className="st-empty">
                  <h3>暂无{aiStats ? ' AI ' : '内置'}练习记录</h3>
                  <button className="st-btn" onClick={() => change('practice')}>
                    进入练习
                    <ArrowRight size={15} />
                  </button>
                </div>
              )}
            </section>
            <Mastery papers={stats} label="知识点掌握度" />
          </div>
        )}
      </div>
    </div>
  )
}
