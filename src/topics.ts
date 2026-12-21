/** 图谱与助教检索共用的教材条目。related 是学习依赖，不能作为电路连线。 */
export type Topic = {
  id: string
  title: string
  summary: string
  formula: string
  detail: string
  sample: string
  related: string[]
  experiments: ['lab' | 'wave', string, string][]
}

export const topics: Topic[] = [
  {
    id: 'dc',
    title: '直流电路',
    summary: '稳恒直流电路的电压和电流不随时间改变。分析支路前，先标明电压极性与电流参考方向。',
    formula: 'U = IR     P = UI',
    detail:
      '线性电阻取关联参考方向，即参考电流流入电压正端。此时功率为正表示吸收能量，为负表示输出能量。电阻消耗的功率还可写成 I²R。',
    sample: '6 V 加在 2 kΩ 电阻两端，电流为 3 mA，功率为 18 mW。',
    related: [],
    experiments: [
      ['lab', 'series', '串联分压'],
      ['lab', 'parallel', '并联分流'],
    ],
  },
  {
    id: 'resistors',
    title: '串联与并联',
    summary: '串联元件通过同一电流，电压按电阻值分配。并联元件两端电压相同，电流按电导分配。',
    formula: 'R串 = R₁ + R₂\nR并 = R₁R₂ / (R₁ + R₂)',
    detail:
      '串联的公共节点没有其他支路。并联的两个电阻必须跨接在同一对节点之间。求并联等效电阻时，正电阻的结果应小于最小的支路电阻。',
    sample: '2 kΩ 和 4 kΩ 串联接 12 V，4 kΩ 分得 8 V。将二者改为并联，等效电阻约为 1.33 kΩ。',
    related: ['dc'],
    experiments: [
      ['lab', 'series', '串联分压'],
      ['lab', 'parallel', '并联分流'],
    ],
  },
  {
    id: 'kirchhoff',
    title: '基尔霍夫定律',
    summary: 'KCL 用电荷守恒约束节点电流，KVL 用电压的代数和约束闭合回路。两者可用于检查求解结果。',
    formula: 'Σ I入 = Σ I出     Σ U回路 = 0',
    detail:
      '选定节点后，将流入与流出的电流分别求和。在集中参数电路中沿闭合路径绕行，经过各元件时，按统一的电位升降约定给电压加上正负号。',
    sample: '若 5 mA 流入节点，第一支路流出 2 mA，且只有另一条流出支路，则其电流为 3 mA。',
    related: ['resistors'],
    experiments: [['lab', 'kcl', '节点电流验证']],
  },
  {
    id: 'thevenin',
    title: '戴维南等效',
    summary: '从指定负载端口观察，具有有限等效电阻的线性有源电阻网络可化为一个理想电压源与一个电阻串联。',
    formula: 'Uₜₕ = U开路\nI负载 = Uₜₕ / (Rₜₕ + R负载)',
    detail:
      '先断开负载求开路电压。对于只有独立源的电阻网络，将独立电压源短路、独立电流源开路，再从端口看入求等效电阻。含受控源时保留受控源，可用外加测试源。',
    sample: '开路电压为 6 V，端口等效电阻为 1 kΩ，接上 2 kΩ 负载后电流为 2 mA。',
    related: ['kirchhoff'],
    experiments: [['lab', 'thevenin', '戴维南等效']],
  },
  {
    id: 'ac',
    title: '正弦交流电路',
    summary: '用幅值、频率和初相位描述正弦量。有效值对应在相同电阻上产生相同平均功率的直流量。',
    formula: 'u(t) = Uₘ sin(2πft + φ)\nU = Uₘ / √2     T = 1 / f',
    detail:
      'Uₘ 是相对零电平的峰值，f 用 Hz 表示，T 的单位为秒。峰值除以 √2 的关系只适用于无直流偏置的纯正弦波。整流后需重新计算有效值。',
    sample: '10 V 峰值、50 Hz 的正弦电压，周期为 20 ms，峰峰值为 20 V，有效值约为 7.07 V。',
    related: ['dc'],
    experiments: [
      ['wave', 'sine', '正弦波测量'],
      ['wave', 'half', '半波整流'],
    ],
  },
  {
    id: 'power',
    title: '交流功率',
    summary: '正弦稳态下，有功功率表示平均能量转换速率。视在功率是电压有效值与电流有效值的乘积。',
    formula: 'S = UI     P = UI cos φ\nQ = UI sin φ',
    detail:
      '这里采用单相公式，φ 是电压相位减去电流相位。P、Q、S 的单位分别为 W、var、VA。示波器可核对电压有效值，功率仍需结合电流和相位差计算。',
    sample: '电压为 100 V、电流为 2 A（均为有效值），功率因数为 0.8，视在功率为 200 VA，有功功率为 160 W。',
    related: ['ac'],
    experiments: [['wave', 'sine', '关联 · 电压有效值']],
  },
  {
    id: 'three',
    title: '三相电路',
    summary: '对称三相电源的三个相电压同频、等幅，彼此相差 120°。区分相量和线量是计算的第一步。',
    formula: 'P = √3 U线 I线 cos φ',
    detail:
      '平衡星形负载的线电压有效值是相电压的 √3 倍，线电流等于相电流。平衡三角形负载的线电压等于相电压，线电流为相电流的 √3 倍。关联实验只展示单相正弦量。',
    sample:
      '平衡星形负载相电压为 220 V，则线电压约为 381 V。求三相有功功率时，φ 取每相电压与该相电流的相位差。',
    related: ['power'],
    experiments: [['wave', 'sine', '关联 · 单相正弦波']],
  },
  {
    id: 'motor',
    title: '电动机',
    summary: '三相异步电动机依靠定子旋转磁场与转子之间的相对运动产生感应电流和电磁转矩。',
    formula: 'nₛ = 60f / p     s = (nₛ − n) / nₛ',
    detail:
      'f 是电源频率，p 是磁极对数，nₛ 是同步转速，n 是转子转速，单位为 r/min。稳态电动运行时转差率 s 在 0 与 1 之间。关联实验可改变电源频率，未建模转子运动。',
    sample: '50 Hz、4 极对应 2 对磁极，同步转速为 1 500 r/min。若转子为 1 440 r/min，则转差率为 4%。',
    related: ['three'],
    experiments: [['wave', 'sine', '关联 · 电源频率']],
  },
  {
    id: 'semi',
    title: '半导体',
    summary:
      '半导体中自由电子和空穴均能参与导电。掺入施主杂质可形成 N 型半导体，掺入受主杂质可形成 P 型半导体。',
    formula: 'σ = q (nμₙ + pμₚ)',
    detail:
      '在低电场、均匀材料中，电导率 σ 取决于元电荷量 q、电子和空穴浓度 n、p 以及相应迁移率 μ。多数载流子类型不代表材料整体带电。关联实验仅展示 PN 结的单向导电近似。',
    sample: '保持迁移率与空穴浓度不变，电子浓度加倍时，电子对电导率的贡献加倍。',
    related: ['dc'],
    experiments: [['wave', 'half', '关联 · PN 结整流']],
  },
  {
    id: 'diode',
    title: '二极管',
    summary:
      '二极管正向偏置时容易导电，反向偏置且未击穿时电流很小。这种不对称性可把交流转换为单向脉动电压。',
    formula: 'u半 = max(0, u − Uᴅ)\nu桥 = max(0, |u| − 2Uᴅ)',
    detail:
      '电阻负载且无滤波时，半波整流每周期导通一次，桥式整流每半周经两只二极管导通。式中 Uᴅ 为每只管的固定正向压降，省略了漏电、动态电阻及恢复过程。',
    sample: '输入峰值 10 V，单管压降 0.7 V，则半波整流峰值为 9.3 V，桥式整流峰值为 8.6 V。',
    related: ['semi', 'ac'],
    experiments: [
      ['wave', 'half', '半波整流'],
      ['wave', 'full', '全波整流'],
      ['wave', 'zener', '稳压限幅'],
    ],
  },
  {
    id: 'amp',
    title: '基本放大电路',
    summary: '放大电路由直流电源提供能量。合适的静态工作点让小信号引起的电压和电流变化保持近似线性。',
    formula: 'Aᵤ = Δu出 / Δu入',
    detail:
      '在中频小信号模型中，典型共射放大电路的输出与输入反相。输入过大时可能进入截止或饱和区，引起削顶失真。关联实验用反相运放观察相位与削顶，未求解晶体管偏置。',
    sample: '输入变化 +10 mV，输出变化 −200 mV，电压增益为 −20。负号表示输出变化方向与输入相反。',
    related: ['semi', 'kirchhoff'],
    experiments: [['wave', 'opamp', '关联 · 反相与削顶']],
  },
  {
    id: 'opamp',
    title: '集成运算放大器',
    summary: '理想运放在深度负反馈且线性工作的条件下，两输入端电压近似相等，输入电流近似为零。',
    formula: 'Aᵤ = −Rf / Rin',
    detail:
      '反相比例电路的同相端接地时，反相端近似为虚地。输入电阻与反馈电阻的电流大小相等。线性计算值越过输出摆幅后会发生削顶，不能继续套用虚短条件。',
    sample: 'Rin = 2 kΩ，Rf = 10 kΩ，输入为 0.4 V，在线性区的输出为 −2 V。把幅值调大，可观察输出限幅。',
    related: ['amp'],
    experiments: [['wave', 'opamp', '反相运算与限幅']],
  },
]
