import { topics } from './topics.ts'

export type Question = {
  id: string
  topic: string
  type: 'choice' | 'judge' | 'calc'
  text: string
  options?: string[]
  answer: string
  unit?: string
  explanation: string
}

function chapter(id: string) {
  const topic = topics.find((t) => t.id === id)!
  return {
    choice(text: string, options: string[], correct: number, explanation: string): Question {
      return {
        id: id + '-1',
        topic: topic.title,
        type: 'choice',
        text,
        options,
        answer: options[correct],
        explanation,
      }
    },
    judge(text: string, correct: boolean, explanation: string): Question {
      return {
        id: id + '-2',
        topic: topic.title,
        type: 'judge',
        text,
        options: ['正确', '错误'],
        answer: correct ? '正确' : '错误',
        explanation,
      }
    },
    calc(text: string, expected: number, unit: string, explanation: string): Question {
      return {
        id: id + '-3',
        topic: topic.title,
        type: 'calc',
        text,
        answer: String(expected),
        unit,
        explanation,
      }
    },
  }
}

const dc = chapter('dc')
const resistors = chapter('resistors')
const kcl = chapter('kirchhoff')
const th = chapter('thevenin')
const ac = chapter('ac')
const power = chapter('power')
const three = chapter('three')
const motor = chapter('motor')
const semi = chapter('semi')
const diode = chapter('diode')
const amp = chapter('amp')
const opamp = chapter('opamp')

export const bank: Question[] = [
  dc.choice(
    '12 V 直流电源接 4 Ω 电阻，电流多大？',
    ['0.33 A', '3 A', '8 A', '48 A'],
    1,
    '欧姆定律给出 I = U/R。代入 12 V ÷ 4 Ω = 3 A。选择 48 A 混淆了乘法与除法。',
  ),
  dc.judge(
    '在关联参考方向下，元件吸收功率为负，表示它正在向外供能。',
    true,
    '电流参考方向指向电压正端时，P = UI 表示吸收功率。若 P < 0，元件对外输出能量。',
  ),
  dc.calc(
    '一个 2 kΩ 电阻两端的直流电压为 6 V，电阻消耗的功率为多少毫瓦？',
    18,
    'mW',
    'P = U²/R = 36 ÷ 2 000 W = 0.018 W。把瓦换算成毫瓦，得到 18 mW。',
  ),

  resistors.choice(
    '把 6 Ω 和 3 Ω 两个电阻并联，等效电阻是多少？',
    ['9 Ω', '4.5 Ω', '3 Ω', '2 Ω'],
    3,
    '并联电阻的倒数相加。R = 6 × 3 ÷ (6 + 3) Ω = 2 Ω，小于任一支路电阻。',
  ),
  resistors.judge(
    '两只阻值不同的电阻串联，通过它们的电流大小相同。',
    true,
    '串联电路中的电流只有一条路径。两电阻电流相同，较大电阻分得的电压较高。',
  ),
  resistors.calc(
    '2 kΩ 与 4 kΩ 两只电阻串联，接在 12 V 电源两端。4 kΩ 电阻分得多少伏电压？',
    8,
    'V',
    '由串联分压公式，U₂ = 12 × 4 ÷ (2 + 4) V = 8 V。剩余 4 V 落在 2 kΩ 电阻上。',
  ),

  kcl.choice(
    '在集中参数电路中，沿任一闭合回路绕行一周，所有电压的代数和是多少？',
    ['0 V', '由最大电阻决定', '等于电源电压的绝对值', '等于元件功率之和'],
    0,
    '沿闭合回路回到起始点，电位净变化为零。元件的电压升和电压降应分别取相反符号。',
  ),
  kcl.judge(
    '在稳恒直流电路的节点处，流入电流之和大于流出电流之和。',
    false,
    '稳恒条件下节点不积累电荷，按基尔霍夫电流定律，流入总电流等于流出总电流。',
  ),
  kcl.calc(
    '一个节点只有三条支路，分别流入 1.5 mA 和 4 mA。第三支路流出的电流为多少毫安？',
    5.5,
    'mA',
    '节点流入电流之和等于流出电流之和。I出 = 1.5 + 4 = 5.5 mA。',
  ),

  th.choice(
    '用戴维南定理分析线性有源电阻网络时，等效电压源的电压取自哪里？',
    ['负载短路时的端电压', '任意负载上的电压', '端口开路电压', '电阻上最大的电压降'],
    2,
    '断开负载后，串联等效电阻中没有电流，端口电压即等效电压源的电压。',
  ),
  th.judge(
    '在仅含电阻和独立源的线性网络中，求端口等效电阻时，理想独立电流源应短路。',
    false,
    '独立电流源置零意味着该支路电流为零，等效为开路。理想独立电压源置零才是短路。',
  ),
  th.calc(
    '某网络等效电压为 9 V，等效电阻为 1 kΩ。接入 2 kΩ 负载后，负载电流为多少毫安？',
    3,
    'mA',
    '等效电阻和负载串联。I = 9 V ÷ (1 + 2) kΩ = 3 mA。',
  ),

  ac.choice(
    '无直流偏置的正弦电压峰值为 10 V，有效值约为多少？',
    ['5.00 V', '7.07 V', '10.00 V', '14.14 V'],
    1,
    '纯正弦电压的有效值等于峰值除以 √2，即 10/√2 V，约为 7.07 V。',
  ),
  ac.judge(
    '同一正弦信号的频率越高，一个完整周期所用的时间越短。',
    true,
    '由 T = 1/f 可知，频率增大到两倍，周期就会缩短为原来的一半。',
  ),
  ac.calc(
    '频率为 50 Hz 的正弦交流电，其周期为多少毫秒？',
    20,
    'ms',
    '周期为频率的倒数。T = 1/50 s = 0.02 s = 20 ms。',
  ),

  power.choice(
    '理想电感在正弦稳态下，吸收的平均有功功率是多少？',
    ['0 W', '等于视在功率', '始终大于 0 W', '由初相决定'],
    0,
    '理想电感的正弦电压超前电流 90°，功率因数为零。磁场储能与释能在一周期中相抵。',
  ),
  power.judge(
    '只要电压有效值和电流有效值相同，不同单相正弦负载的有功功率就必定相同。',
    false,
    '单相正弦有功功率 P = UI cos φ。功率因数不同，即使 U 和 I 相同，P 也可以不同。',
  ),
  power.calc(
    '单相正弦负载电压有效值为 100 V，电流有效值为 2 A，功率因数为 0.8。求有功功率。',
    160,
    'W',
    'P = UI cos φ = 100 × 2 × 0.8 W = 160 W。UI = 200 VA 是视在功率。',
  ),

  three.choice(
    '对称三相正弦电源中，相邻两相电压的相位间隔为多少？',
    ['30°', '60°', '90°', '120°'],
    3,
    '正弦相量沿一个完整周期均匀分为三份，相邻两相的间隔为 360° ÷ 3 = 120°。',
  ),
  three.judge(
    '对称三相星形负载的线电流等于对应相电流。',
    true,
    '在星形连接中，每根相线与对应的负载相串联。线电压有效值则为相电压有效值的 √3 倍。',
  ),
  three.calc(
    '对称星形负载的相电压有效值为 220 V。求线电压有效值，结果取整数。',
    381,
    'V',
    '线电压是两相电压的相量差，其有效值为 √3 × 220 V ≈ 381.05 V，取整为 381 V。',
  ),

  motor.choice(
    '工频 50 Hz 供电的 4 极三相异步电动机，同步转速为多少？',
    ['750 r/min', '1 000 r/min', '1 500 r/min', '3 000 r/min'],
    2,
    '4 极即 2 对磁极。nₛ = 60 f/p = 60 × 50 ÷ 2 r/min = 1 500 r/min。',
  ),
  motor.judge(
    '三相异步电动机带负载稳定电动运行时，转子转速与旋转磁场的同步转速相同。',
    false,
    '异步电动机需要转差才能感应转子电流并产生电磁转矩。稳定带载电动时，转速低于同步转速。',
  ),
  motor.calc(
    '某异步电动机的同步转速为 1 500 r/min，转子转速为 1 440 r/min。求百分数形式的转差率。',
    4,
    '%',
    's = (1 500 − 1 440) ÷ 1 500 = 0.04 = 4%。填百分数时应写 4。',
  ),

  semi.choice(
    '在 N 型半导体中，多数载流子是什么？',
    ['空穴', '自由电子', '固定的施主离子', '光子'],
    1,
    '施主杂质提供额外电子，使自由电子成为多数载流子。固定在晶格位置的离子不随外加电场迁移。',
  ),
  semi.judge(
    'P 型半导体以空穴为多数载流子，材料整体仍可保持电中性。',
    true,
    '载流子和固定杂质离子的电荷可以相互平衡。P 型描述载流子构成，不表示整块材料带正电。',
  ),
  semi.calc(
    '均匀半导体在低电场下，电子对电导率的贡献为 3 S/m，空穴贡献为 0.5 S/m。求总电导率。',
    3.5,
    'S/m',
    '载流子带不同电荷，漂移方向也相反，因此二者对常规电流的贡献相加。总电导率为 3 + 0.5 = 3.5 S/m。',
  ),

  diode.choice(
    '50 Hz 正弦电源经无滤波的理想桥式全波整流后，电阻负载上的脉动频率是多少？',
    ['25 Hz', '50 Hz', '100 Hz', '200 Hz'],
    2,
    '整流桥将负半周翻为正向。原信号每个周期出现两个相同的半波，因此脉动频率为 100 Hz。',
  ),
  diode.judge(
    '桥式整流电路每个导通半周的负载电流路径都要经过两只二极管。',
    true,
    '正、负半周各有一对二极管导通。采用固定压降模型时，导通路径的总压降为单管压降的两倍。',
  ),
  diode.calc(
    '正弦输入峰值为 10 V，桥式整流中单管固定压降为 0.7 V，负载为纯电阻。输出峰值为多少伏？',
    8.6,
    'V',
    '每半周有两只二极管串联导通。峰值为 10 − 2 × 0.7 = 8.6 V。',
  ),

  amp.choice(
    '典型共射放大电路在线性区、中频小信号条件下，输出电压与输入电压有怎样的相位关系？',
    ['反相', '同相', '输出超前 90°', '输出滞后 90°'],
    0,
    '输入增大时，集电极电流增大，集电极电阻上的压降增加，集电极电位降低，因此输出反相。',
  ),
  amp.judge(
    '只要静态工作点合适，放大器就可以无失真地放大任意幅值的信号。',
    false,
    '静态工作点只能在给定的供电与器件条件下提供一定的线性范围。输入过大时可能引起饱和或截止。',
  ),
  amp.calc(
    '输入电压变化量为 +10 mV，输出电压变化量为 −200 mV。求带正负号的电压增益。',
    -20,
    'V/V',
    '电压增益为输出变化量与输入变化量的比值。−200 mV ÷ 10 mV = −20，负号表示反相。',
  ),

  opamp.choice(
    '理想运放在深度负反馈且线性工作时，哪一项正确？',
    ['两输入端都一定接地', '输出恒为零', '两输入端电流必须很大', '两输入端电位近似相等'],
    3,
    '深度负反馈下线性工作所需的差模输入电压很小，这称为虚短。两端实际并未用导线相连。',
  ),
  opamp.judge(
    '即使运放已经输出饱和，也可以无条件使用虚短来计算输出。',
    false,
    '输出达到限幅时，运放离开线性区。此时两输入端的电压差不再保证接近零。',
  ),
  opamp.calc(
    '理想反相比例运放的输入电阻为 2 kΩ，反馈电阻为 10 kΩ，同相端接地。在线性区输入 0.4 V，求输出电压。',
    -2,
    'V',
    'Aᵤ = −Rf/Rin = −10/2 = −5，输出为 −5 × 0.4 V = −2 V。',
  ),
]

export type Item = { source: 'bank' | 'ai'; q: Question }
export type Paper = { name: string; items: Item[]; answers: string[] }
export type RecordEntry = Paper & { time: number }

export function asNumber(text: string): number | null {
  const raw = text.trim().replace('−', '-')
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

export function correct(q: Question, answer: string) {
  if (q.type !== 'calc') return q.answer === answer
  const n = asNumber(answer)
  const key = asNumber(q.answer)
  if (n === null || key === null) return false
  // 允许 1% 相对误差。零值题要求数值等于零，边界留出浮点舍入量。
  return Math.abs(n - key) <= (0.01 + Number.EPSILON) * Math.abs(key)
}

export function builtin(demo: boolean, topic = '', round = 0): Paper {
  const ids = ['dc-1', 'kirchhoff-2', 'ac-3']
  // 每轮跨六个章节，轮换题型，六轮不重复。
  const questions =
    demo && !topic
      ? ids.map((id) => bank.find((q) => q.id === id)!)
      : topic
        ? bank.filter((q) => q.topic === topic)
        : Array.from(
            { length: 6 },
            (_, i) => bank[((round % 2) * 6 + i) * 3 + ((i + Math.floor(round / 2)) % 3)],
          )
  return paperFrom(
    demo && !topic ? '答辩演示' : topic || '综合练习',
    questions.map((q) => ({ source: 'bank', q })),
  )
}

export function paperFrom(name: string, items: Item[]): Paper {
  return { name, items, answers: items.map(() => '') }
}

export function analyze(papers: Paper[]) {
  const byTopic = new Map<string, { total: number; right: number }>()
  let right = 0,
    total = 0
  for (const p of papers)
    p.items.forEach(({ q }, i) => {
      const mark = Number(correct(q, p.answers[i]))
      const s = byTopic.get(q.topic) || { total: 0, right: 0 }
      byTopic.set(q.topic, { total: s.total + 1, right: s.right + mark })
      total++
      right += mark
    })
  return { right, total, byTopic, score: total ? Math.round((100 * right) / total) : null }
}

/** 最近一次交卷决定每道题的错题状态。历史记录按新到旧排列。 */
export function wrongItems(history: RecordEntry[]) {
  const seen = new Set<string>()
  const wrong: Item[] = []
  for (const paper of history)
    paper.items.forEach((item, i) => {
      const key = item.source + ':' + item.q.id
      if (seen.has(key)) return
      if (!correct(item.q, paper.answers[i])) wrong.push(item)
      seen.add(key)
    })
  return wrong
}
