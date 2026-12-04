import { RiskItem } from '../types';

export interface DiagnosisReportInput {
  id: string;
  name: string;
  stationName: string;
  targetDevice: string;
  scenario: string;
  rootCause: string;
  confidence: number;
  riskScore?: number;
  logFileName?: string;
  logFileSize?: string;
  symptomDetail?: string;
  evidenceMetric?: string;
  evidenceValue?: string;
  evidenceThreshold?: string;
  deviceType?: string;
  componentModel?: string;
  alarmId?: string;
  metricSummary?: string;
  deviceState?: string;
  faultTime?: string;
}

export interface DiagnosisReportContent {
  reportTitle: string;
  componentName: string;
  defectVersion: string;
  fixedVersion: string;
  stationEnv: string;
  faultPhenomenon: string;
  rootCauseCategory: string;
  rootCauseCategoryNote: string;
  rootCauseConclusion: string;
  confidenceLabel: string;
  swimlane: {
    timeLabels: [string, string, string, string];
    laneNames: [string, string, string];
    nodes: [
      { title: string; sub: string },
      { title: string; sub: string },
      { title: string; sub: string },
      { title: string; sub: string },
      { title: string; sub: string }
    ];
    summaryNote: string;
  };
  configTable: Array<{
    item: string;
    current: string;
    baseline: string;
    status: string;
    isAlert?: boolean;
  }>;
  alarmList: Array<{
    alarmId: string;
    alarmName: string;
    severity: '严重' | '重要' | '提示';
    sourceDevice: string;
    occurredAt: string;
    status: string;
    isRootTrigger?: boolean;
  }>;
  logs: Array<{
    text: string;
    isAlert?: boolean;
  }>;
  perfChart: {
    title: string;
    thresholdLabel: string;
    thresholdY: number;
    yTicks: [string, string, string];
    xTicks: [string, string, string, string, string];
    series: [
      { label: string; color: string; points: string; dashed?: boolean },
      { label: string; color: string; points: string; dashed?: boolean },
      { label: string; color: string; points: string; dashed?: boolean }
    ];
  };
  excludedReason: string;
  remediation: {
    temporaryWorkaround: string;
    recoveryAction: string;
    recoveryNote: string;
    upgradeOrVerify: string;
    suggestedTicketAction: string;
  };
}

export function buildDiagnosisReportContent(task: DiagnosisReportInput): DiagnosisReportContent {
  const base = buildDiagnosisReportContentCore(task);
  const extraEnvParts: string[] = [];
  if (task.faultTime) extraEnvParts.push(`故障发生时间：${task.faultTime}`);
  if (task.deviceType) extraEnvParts.push(`设备类型：${task.deviceType}`);
  if (task.componentModel) extraEnvParts.push(`组件型号：${task.componentModel}`);
  if (task.alarmId) extraEnvParts.push(`告警 ID：${task.alarmId}`);
  if (task.deviceState) extraEnvParts.push(`设备状态：${task.deviceState}`);

  const extraPhenomenonParts: string[] = [];
  if (task.symptomDetail && task.symptomDetail.trim()) {
    extraPhenomenonParts.push(task.symptomDetail.trim());
  }
  if (task.metricSummary && task.metricSummary.trim()) {
    extraPhenomenonParts.push(`关键指标情况：${task.metricSummary.trim()}`);
  }

  const updatedAlarmList =
    task.alarmId && task.alarmId.trim()
      ? base.alarmList.map((item, idx) =>
          item.isRootTrigger || (idx === 0 && !base.alarmList.some((a) => a.isRootTrigger))
            ? {
                ...item,
                alarmId: task.alarmId!.trim(),
                sourceDevice: task.targetDevice || item.sourceDevice
              }
            : item
        )
      : base.alarmList;

  if (extraEnvParts.length === 0 && extraPhenomenonParts.length === 0) {
    return {
      ...base,
      alarmList: updatedAlarmList
    };
  }

  return {
    ...base,
    alarmList: updatedAlarmList,
    componentName: task.componentModel ? `${base.componentName}（${task.componentModel}）` : base.componentName,
    stationEnv: extraEnvParts.length > 0 ? `${base.stationEnv} ${extraEnvParts.join(' ｜ ')}。` : base.stationEnv,
    faultPhenomenon:
      extraPhenomenonParts.length > 0
        ? `${extraPhenomenonParts.join('；')}（定界摘要：${base.faultPhenomenon}）`
        : base.faultPhenomenon
  };
}

function buildDiagnosisReportContentCore(task: DiagnosisReportInput): DiagnosisReportContent {
  const combined = `${task.name} ${task.scenario} ${task.rootCause} ${task.targetDevice} ${task.deviceType || ''} ${task.componentModel || ''} ${task.alarmId || ''} ${task.metricSummary || ''} ${task.deviceState || ''} ${task.symptomDetail || ''}`.toLowerCase();
  const logLabel = task.logFileName ? `${task.logFileName}${task.logFileSize ? `（${task.logFileSize}）` : ''}` : '现场高精度录波包（100Hz）';

  // 1. 夜间无功越限跳闸 (PCS 控制器弱网无功调节超调场景)
  if (combined.includes('无功') || combined.includes('过压') || combined.includes('跳闸') || combined.includes('200mwh')) {
    return {
      reportTitle: `【${task.stationName.split(' ')[0]} 200MWh 储能局点】夜间无功电压调节超调导致部分 PCS 保护跳闸`,
      componentName: 'PCS 控制器',
      defectVersion: 'V200R024C10SPC100',
      fixedVersion: 'V200R024C10SPC120',
      stationEnv: `${task.stationName}，共 30 台 PCS，夜间低负荷、弱电网工况；关联组件 PCS 控制器，缺陷版本 V200R024C10SPC100，修复版本 V200R024C10SPC120（日志包：${logLabel}）。`,
      faultPhenomenon: '夜间无功电压调节期间，30 台 PCS 中 18 台报过压/调压振荡保护跳闸，对应子阵退出并网运行。',
      rootCauseCategory: '软件问题 - 变流控制软件 - 控制参数与环路稳定性',
      rootCauseCategoryNote: '弱电网下无功闭环增益偏高引发调节超调与过压跳闸',
      rootCauseConclusion: 'PCS 控制器 V200R024C10SPC100 在夜间弱电网无功调节时，当前无功增益配置偏高且弱网阻尼不足，引起无功调节摆动并抬升交流电压，触发过压保护导致 18/30 台 PCS 跳闸。',
      confidenceLabel: `高（约 ${task.confidence}%）`,
      swimlane: {
        timeLabels: ['T0：夜间调压启动', 'T1：无功指令摆动', 'T2：电压抬升超限', 'T3：18/30 PCS 跳闸'],
        laneNames: ['电网与调压侧', 'PCS 控制器', '交流母线 / 保护'],
        nodes: [
          { title: '1. 夜间弱网调压', sub: '无功/电压闭环投入' },
          { title: '2. 高增益响应偏快', sub: 'Kp=8/10，弱网阻尼不足' },
          { title: '3. 无功调节超调摆动', sub: '无功指令周期性过冲' },
          { title: '4. 交流电压抬升 >115%', sub: '弱网阻抗放大电压波动' },
          { title: '5. 过压保护跳闸', sub: '18/30 台 PCS 退出并网' }
        ],
        summaryNote:
          '说明：上述泳道图按时间轴（T0→T3）跨“电网与调压侧—PCS 控制器—交流母线/保护”三层呈现故障演化路径——T0 夜间弱网投入无功闭环调压后，PCS 控制器因比例增益 Kp=8/10 偏高且阻尼不足引发无功周期性摆动，受弱网阻抗放大效应影响导致交流母线电压抬升超过 115% 保护阈值，最终触发 18/30 台 PCS 过压保护跳闸退网。'
      },
      configTable: [
        { item: 'PCS 软件版本', current: 'V200R024C10SPC100', baseline: 'V200R024C10SPC120', status: '缺陷版本', isAlert: true },
        { item: '无功调节模式', current: '恒电压 / 无功闭环调节', baseline: '弱网稳健调压 / 限幅', status: '需结合弱网评估', isAlert: false },
        { item: '无功比例增益 Kp', current: '8 / 10', baseline: '5 / 10', status: '档位偏高', isAlert: true },
        { item: '弱网阻尼补偿', current: '3 / 10（未强化）', baseline: '随网侧阻抗适配', status: '阻尼偏弱', isAlert: true }
      ],
      alarmList: [
        { alarmId: 'ALM-PCS-3012', alarmName: '弱网无功调节振荡预警', severity: '重要', sourceDevice: task.targetDevice || 'PCS-01~18 控制器', occurredAt: '22:14:15.802', status: '未恢复' },
        { alarmId: 'ALM-SYS-2108', alarmName: '控制核心 CPU 高负载告警 (78%)', severity: '重要', sourceDevice: task.targetDevice || 'PCS-主控板', occurredAt: '22:14:21.319', status: '伴随并发' },
        { alarmId: 'ALM-PCS-1042', alarmName: '交流侧过压保护跳闸 (V_ac > 115%)', severity: '严重', sourceDevice: '18/30 台 PCS 单元', occurredAt: '22:14:23.044', status: '保护动作闭锁（根因关联）', isRootTrigger: true },
        { alarmId: 'ALM-GRID-0405', alarmName: '子阵并网断路器分闸状态变位', severity: '提示', sourceDevice: '35kV 并网柜开关', occurredAt: '22:14:23.190', status: '联动分闸' }
      ],
      logs: [
        { text: '[22:14:02.118] [Q-CTRL] Night reactive voltage regulation enabled; target=Q/V_loop, Kp=8/10' },
        { text: '[22:14:09.450] [Q-CTRL] Q_ref step issued on weak-grid feeder; overshoot detected (+28% Q_cmd)' },
        { text: '[22:14:15.802] [Q-CTRL] Repeated Q_ref oscillation cycle count=16/min during regulation' },
        { text: '[22:14:21.319] [CPU-MON] Control core CPU peak reached 78% amid frequent regulation updates', isAlert: true },
        { text: '[22:14:23.044] [PROT] AC_OVERVOLTAGE_TRIP triggered (V_ac > 115% rated); 18/30 PCS opened', isAlert: true }
      ],
      perfChart: {
        title: '证据 4：性能指标时序曲线图（交流电压 %pu / 无功摆动 / 控制 CPU %）',
        thresholdLabel: '过压保护限值 115%',
        thresholdY: 60,
        yTicks: ['100', '60', '0'],
        xTicks: ['22:13:50', '22:14:05', '22:14:15', '22:14:23 (跳闸)', '22:14:35'],
        series: [
          { label: '交流电压 (%pu，峰值 >115%)', color: '#b91c1c', points: '80,75 275,72 370,64 470,84 565,52 665,46 740,75 845,75' },
          { label: '无功调节超调/摆动曲线', color: '#334155', points: '80,95 275,92 370,58 470,112 565,48 665,68 740,125 845,125' },
          { label: '控制 CPU 占用率 (峰值 ~78%)', color: '#64748b', points: '80,133 275,125 370,112 470,103 565,97 665,97 740,128 845,130', dashed: true }
        ]
      },
      excludedReason: '综合配置状态、告警日志时序及电压/CPU 性能指标，当前优先排除单台 PCS 硬件损坏与静态接线错误，聚焦弱网无功控制环路稳定性问题。',
      remediation: {
        temporaryWorkaround: '夜间调压前适当下调无功比例增益（或临时切换至固定无功/限幅模式），减轻弱网下无功超调；注意观察并网点电压是否在合格范围，避免欠压或无功不足。',
        recoveryAction: '适当下调无功调节增益配置，清除保护告警后分批合闸并网，确认 18 台跳闸 PCS 恢复运行。',
        recoveryNote: '操作提示：修改配置前先记录原值；分批合闸并网，避免在电压未稳态前一次性批量投入全部跳闸单元。',
        upgradeOrVerify: '对受影响 PCS 控制器升级至修复版本 V200R024C10SPC120，升级后核对控制配置及电压、无功与 CPU 指标平稳无振荡。',
        suggestedTicketAction: '1. 临时下调无功比例增益 Kp 至 5/10；2. 清除过压保护告警并分批合闸并网；3. 安排 PCS 控制器升级至 V200R024C10SPC120。'
      }
    };
  }

  // 2. 电芯微短路与自放电异常
  if (combined.includes('微短路') || combined.includes('自放电') || combined.includes('cell#16')) {
    return {
      reportTitle: `【${task.stationName}】${task.targetDevice} 电芯内部微短路与自放电异常诊断报告`,
      componentName: 'BMS 从控与单体电芯',
      defectVersion: 'BMU-V300R023C10',
      fixedVersion: '电芯模组替换 & 均衡基线',
      stationEnv: `${task.stationName}，对象 ${task.targetDevice}，静置与低倍率切换工况；日志包：${logLabel}。`,
      faultPhenomenon: '静置阶段 Cell#16 单体开路电压持续跌落，9 小时压降达 25.2mV，伴随同簇压差散度持续拉大及库仑效率下降 3.1%。',
      rootCauseCategory: '电化学本体故障 - 电芯内部微短路 - 隔膜局部枝晶穿刺/微导电通路',
      rootCauseCategoryNote: '静置自放电 K 值达同簇中位数 9.3 倍，排除采样线接触不良',
      rootCauseConclusion: `${task.targetDevice} 静置自放电速率达到 2.8mV/h（健康基线 ≤ 0.30mV/h），在无外回路电流下持续消耗电荷，判定存在隔膜高阻微短路通道。`,
      confidenceLabel: `高（${task.confidence}%）`,
      swimlane: {
        timeLabels: ['T0：静置期开始', 'T1：OCV 持续跌落', 'T2：K 值异常超限', 'T3：微短路预警触发'],
        laneNames: ['电站运行工况', 'BMS 电压采样侧', '电芯本体 / 保护'],
        nodes: [
          { title: '1. 电池簇进入静置', sub: '外回路电流 = 0A' },
          { title: '2. 单体电压连续监测', sub: '滤波采样无阶跃抖动' },
          { title: '3. 自放电速率 2.8mV/h', sub: '超同簇中位数 9.3 倍' },
          { title: '4. 簇内压差扩至 68mV', sub: '库仑效率下降 3.1%' },
          { title: '5. 微短路二级预警', sub: '建议 24h 内降额换芯' }
        ],
        summaryNote:
          '说明：上述泳道图按时间轴（T0→T3）纵向追踪了电芯微短路故障的静置识别链路——电池簇在 T0 进入 0A 静置期后，BMS 对单体电压执行连续滤波采样（排除采样线虚接抖动），T1~T2 阶段 Cell#16 开路电压呈现 2.8mV/h 线性自放电跌落（达同簇中位数 9.3 倍）并拉大簇内压差至 68mV，最终在 T3 触发微短路二级预警并限流至 0.2C。'
      },
      configTable: [
        { item: '静置自放电率 (K-value)', current: '2.80 mV/h', baseline: '≤ 0.30 mV/h', status: '超标 9.3 倍', isAlert: true },
        { item: '9h 静置开路压降 ΔOCV', current: '25.2 mV', baseline: '≤ 2.7 mV', status: '持续跌落', isAlert: true },
        { item: '充放电库仑效率', current: '96.4%', baseline: '≥ 99.5%', status: '效率偏低 (-3.1%)', isAlert: true },
        { item: '采样线接触压降抖动', current: '< 0.5 mV', baseline: '≤ 1.0 mV', status: '采样回路正常', isAlert: false }
      ],
      alarmList: [
        { alarmId: 'ALM-BMS-4106', alarmName: '单体静置压降斜率越限 (K-value 偏高)', severity: '重要', sourceDevice: task.targetDevice || 'Rack#05 Cell#16', occurredAt: '03:15:40.218', status: '持续告警' },
        { alarmId: 'ALM-BMS-4119', alarmName: '簇内单体开路压差散度超标 (68mV)', severity: '重要', sourceDevice: 'Rack#05 BMU-02', occurredAt: '06:30:11.504', status: '持续告警' },
        { alarmId: 'ALM-BMS-5008', alarmName: '电芯内部微短路二级预警', severity: '严重', sourceDevice: task.targetDevice || 'Rack#05 Cell#16', occurredAt: '09:02:18.880', status: '已限流至 0.2C（根因关联）', isRootTrigger: true }
      ],
      logs: [
        { text: '[00:05:12.040] [BMS-IDLE] Cluster #05 entered rest state; I_bus=0.0A, Cell#16=3.321V' },
        { text: '[03:15:40.218] [K-CALC] Cell#16 OCV dropped by 9.1mV in 3h; slope=3.03mV/h (>0.3mV/h limit)' },
        { text: '[06:30:11.504] [K-CALC] Median cluster K-value=0.29mV/h; Cell#16 deviation factor=9.6x', isAlert: true },
        { text: '[09:00:02.119] [AI-DIAG] Internal micro-short leakage current estimated ~18.5mA', isAlert: true },
        { text: '[09:02:18.880] [PROT] CELL_MICRO_SHORT_WARN triggered on Rack#05 Cell#16; limit rate to 0.2C', isAlert: true }
      ],
      perfChart: {
        title: '证据 4：性能指标时序曲线图（静置 OCV 跌落 mV / K值斜率 / 簇内压差 mV）',
        thresholdLabel: '微短路判定压降阈值 15mV',
        thresholdY: 60,
        yTicks: ['30mV', '15mV', '0mV'],
        xTicks: ['00:00', '02:15', '04:30', '06:45 (越限)', '09:00'],
        series: [
          { label: 'Cell#16 累计静置压降 (mV)', color: '#b91c1c', points: '80,170 220,145 360,115 510,80 665,52 780,40 845,34' },
          { label: '同簇均值压降参考 (mV)', color: '#334155', points: '80,170 220,168 360,166 510,165 665,163 780,162 845,161' },
          { label: '自放电 K 值斜率趋势 (0.1mV/h)', color: '#64748b', points: '80,120 220,98 360,82 510,74 665,70 780,68 845,68', dashed: true }
        ]
      },
      excludedReason: '经连续 10Hz 采样滤波校验，电压曲线呈连续平滑线性跌落，无采样插针虚接导致的跳变毛刺，且极柱红外温差 <1.5℃，排除外部采样线松动及端子焦耳热故障。',
      remediation: {
        temporaryWorkaround: '立即将 05# 电池簇充放电倍率限制在 0.2C 以内，禁止满充至 3.65V 以上，开启舱级气体与气溶胶传感器高频轮询。',
        recoveryAction: '使用高精度毫欧内阻仪复测 Cell#16 交流内阻与 24h 静置压降，确认 K 值 >1.5mV/h 后停簇更换备用同批次模组。',
        recoveryNote: '操作提示：拆装前需断开簇级隔离开关并验电；新模组安装后需采用便携式均衡仪将压差均衡至 ≤15mV 后方可恢复并网。',
        upgradeOrVerify: '更换模组后执行 1 次 0.2C 完整充放电验证，确认静置 4 小时 K 值恢复至 ≤0.30mV/h。',
        suggestedTicketAction: '1. 将 05# 簇限流至 0.2C；2. 现场复测 Cell#16 24h 自放电率并更换同批次备件模组；3. 主动均衡压差至 ≤15mV。'
      }
    };
  }

  // 3. PCS 谐波与 IGBT 热阻异常
  if (combined.includes('谐波') || combined.includes('igbt') || combined.includes('电容') || combined.includes('pcs')) {
    return {
      reportTitle: `【${task.stationName}】${task.targetDevice} 网侧谐波与 IGBT 热阻劣化诊断报告`,
      componentName: 'PCS 功率模组与交流滤波回路',
      defectVersion: '滤波/散热热阻劣变 (+35%)',
      fixedVersion: '滤波电容 & 风道导热维保基线',
      stationEnv: `${task.stationName}，对象 ${task.targetDevice}，并网满功率调峰工况；日志包：${logLabel}。`,
      faultPhenomenon: '高功率输出时段 PCS-01 网侧电压谐波畸变率 THDu 升至 4.8%（逼近 5.0% 国标限值），同步伴随 IGBT 模块壳温偏高 11.2℃。',
      rootCauseCategory: '电力电子硬件劣化 - LC 滤波电容衰减 - 谐振偏移与开关损耗抬升',
      rootCauseCategoryNote: 'C3/C4 滤波电容损耗 28% 导致高频纹波滤除失效，排除外部电网背景谐波',
      rootCauseConclusion: 'C3/C4 交流滤波电容容值衰减约 28%（ESR 同步升高），引起 LCL 滤波谐振点偏移，开关次高频纹波倒灌并抬升 IGBT 结温，热阻 Rth 较基线劣变 35%。',
      confidenceLabel: `高（${task.confidence}%）`,
      swimlane: {
        timeLabels: ['T0：高功率并网运行', 'T1：滤波阻抗失配', 'T2：THDu 逼近 5% 限值', 'T3：IGBT 过温降额'],
        laneNames: ['电网并网端口', 'LC 滤波回路', 'IGBT 功率模组'],
        nodes: [
          { title: '1. 并网满载运行', sub: '有功输出 100% Pn' },
          { title: '2. C3/C4 电容容衰 28%', sub: 'ESR 升高，谐振点偏移' },
          { title: '3. 开关谐波纹波放大', sub: 'THDu 突增至 4.8%' },
          { title: '4. 开关损耗显著抬升', sub: 'IGBT 结温偏高 11.2℃' },
          { title: '5. 热阻告警触发降额', sub: 'PCS 输出功率折减 25%' }
        ],
        summaryNote:
          '说明：上述泳道图按时间轴（T0→T3）跨“电网并网端口—LC 滤波回路—IGBT 功率模组”揭示了硬件劣化传导机制——PCS 满载并网后，C3/C4 滤波电容容衰 28% 引发 LCL 谐振点偏移与开关次谐波倒灌（THDu 逼近 5% 国标限值），高频纹波损耗推高 IGBT 结温（ΔT=+11.2℃），最终在 T3 触发过温保护并自动降额至 75% Pn。'
      },
      configTable: [
        { item: '网侧电压谐波 THDu', current: '4.8%', baseline: '≤ 3.0% (国标限值 5%)', status: '临界超标', isAlert: true },
        { item: 'C3/C4 滤波电容容值', current: '72% Cn (-28%)', baseline: '≥ 90% Cn', status: '容值严重衰减', isAlert: true },
        { item: 'IGBT 模块温升 ΔT', current: '+11.2 ℃', baseline: '≤ +4.0 ℃', status: '热阻劣变 +35%', isAlert: true },
        { item: '同母线电网背景谐波', current: '1.1%', baseline: '≤ 2.0%', status: '电网背景正常', isAlert: false }
      ],
      alarmList: [
        { alarmId: 'ALM-PCS-2204', alarmName: '网侧电压谐波畸变率 THDu 越限预警 (4.8%)', severity: '重要', sourceDevice: task.targetDevice || 'PCS-01', occurredAt: '16:12:19.720', status: '持续告警（根因关联）', isRootTrigger: true },
        { alarmId: 'ALM-PCS-2315', alarmName: 'B 相 IGBT 功率模组散热器过温告警 (79.4℃)', severity: '严重', sourceDevice: `${task.targetDevice || 'PCS-01'} Phase-B`, occurredAt: '16:25:04.018', status: '触发降额保护' },
        { alarmId: 'ALM-EMS-0812', alarmName: '变流器有功输出自动限功率至 75% Pn', severity: '提示', sourceDevice: task.targetDevice || 'PCS-01', occurredAt: '16:28:45.600', status: '策略生效中' }
      ],
      logs: [
        { text: '[15:42:08.112] [PCS-RUN] PCS-01 active power ramp up to 1.0 Pn; grid background THDu=1.1%' },
        { text: '[15:56:33.405] [PQ-MON] Output feeder THDu climbed to 4.1%; 19th/21st switching harmonics elevated' },
        { text: '[16:12:19.720] [PQ-MON] THDu reached 4.8% (warning threshold 4.5%); LCL resonance shift detected', isAlert: true },
        { text: '[16:25:04.018] [THERM-IGBT] Phase-B IGBT heatsink temp=79.4℃ (+11.2℃ vs Phase-A)', isAlert: true },
        { text: '[16:28:45.600] [DERATE] IGBT_OVER_TEMP_DERATING active; power capped at 75% Pn', isAlert: true }
      ],
      perfChart: {
        title: '证据 4：性能指标时序曲线图（网侧 THDu % / IGBT 温度 ℃ / 功率限幅 %）',
        thresholdLabel: 'THDu 告警限值 4.5% / 结温上限',
        thresholdY: 60,
        yTicks: ['100', '60', '0'],
        xTicks: ['15:30', '15:45', '16:00', '16:15 (越限)', '16:30'],
        series: [
          { label: 'IGBT 壳温归一化 (%上限)', color: '#b91c1c', points: '80,108 220,96 360,82 510,64 665,48 780,55 845,62' },
          { label: '网侧 THDu 畸变率 (x15 比例)', color: '#334155', points: '80,150 220,138 360,115 510,85 665,68 780,72 845,74' },
          { label: '输出功率因数 (%)', color: '#64748b', points: '80,78 220,78 360,78 510,78 665,98 780,104 845,104', dashed: true }
        ]
      },
      excludedReason: '对比同 35kV 母线其他正常出线单元波形，电网背景谐波仅为 1.1%，排除电网侧外部畸变注入及控制软件死区参数漂移问题。',
      remediation: {
        temporaryWorkaround: '将 PCS-01 临时限功率至 70% 额定功率运行，降低高频开关电流应力与 IGBT 温升，避免过温跳机。',
        recoveryAction: '停机并充分泄放直流母线及电容残余电荷（确认 <36V）后，使用 LCR 电桥逐相测试更换衰减超 15% 的滤波电容组，清理风道并重涂导热硅脂。',
        recoveryNote: '操作提示：必须成组更换同相金属化薄膜电容，保持三相滤波阻抗对称性 ≥98%。',
        upgradeOrVerify: '恢复并网满载运行 30 分钟，核对网侧 THDu 降至 ≤2.2%、IGBT 温差恢复至 ≤3.5℃。',
        suggestedTicketAction: '1. PCS-01 停机放电至安全电压；2. 检测并更换衰减超 15% 的 C3/C4 滤波电容；3. 清灰风道、补涂导热硅脂后满载复测 THDu。'
      }
    };
  }

  // 4. SOC 容量一致性和均衡评估
  if (combined.includes('soc') || combined.includes('一致性') || combined.includes('soh') || combined.includes('容量') || combined.includes('不均衡')) {
    return {
      reportTitle: `【${task.stationName}】${task.targetDevice} SOC 一致性离散与可用容量校准诊断报告`,
      componentName: 'BMS SOC 估算模块与主动均衡回路',
      defectVersion: '浅充浅放极化累积（未定期满充）',
      fixedVersion: '0.1C 满充校准 & 主动均衡策略',
      stationEnv: `${task.stationName}，对象 ${task.targetDevice}，长期 20%-80% SOC 调峰运行工况；日志包：${logLabel}。`,
      faultPhenomenon: '充放电末端出现单体电压提前触顶/触底保护，整簇实测可用容量分散度达 6.2%，有效吞吐深度缩水 7.8%。',
      rootCauseCategory: '运行策略偏差 - 磷酸铁锂 OCV 平台区安时积分漂移 - 末端极化不一致',
      rootCauseCategoryNote: 'ICA 差分容量主峰完整无衰减，判定为可逆性荷电态离散而非电芯不可逆老化',
      rootCauseConclusion: '连续 45 天在 20%~80% SOC 区间浅充浅放，磷酸铁锂平坦 OCV 区间导致 BMS 安时积分累积偏差，造成电芯间实际 SOC 偏离与木桶短板限幅。',
      confidenceLabel: `高（${task.confidence}%）`,
      swimlane: {
        timeLabels: ['T0：长期浅充浅放', 'T1：OCV 平台区漂移', 'T2：末端压差扩大', 'T3：木桶短板触发限容'],
        laneNames: ['EMS 调度运行侧', 'BMS 估算与均衡', '电池簇末端 / 保护'],
        nodes: [
          { title: '1. 长期 20~80% 浅循环', sub: '连续 45 天未触及满充点' },
          { title: '2. 安时积分误差累积', sub: '平台区缺乏 OCV 校准点' },
          { title: '3. 末端压差扩至 68mV', sub: '短板电芯实际 SOC 偏高' },
          { title: '4. 单体提前触发过压', sub: '充电过程被迫提前截止' },
          { title: '5. 可用容量缩水 7.8%', sub: '需要执行满充主动均衡' }
        ],
        summaryNote:
          '说明：上述泳道图按时间轴（T0→T3）展现了运行策略偏差向木桶短板演化的完整过程——由于 EMS 连续 45 天在 20%~80% SOC 区间浅充浅放，磷酸铁锂平坦 OCV 区间导致 BMS 安时积分累积漂移，至 T2 阶段末端单体压差扩大至 68mV，使短板电芯在 T3 提前触及过压保护阈值并导致整簇可用容量缩水 7.8%。'
      },
      configTable: [
        { item: '簇末端容量分散度', current: '6.2%', baseline: '≤ 2.0%', status: '一致度偏低', isAlert: true },
        { item: '满充末端单体压差 ΔV', current: '68 mV', baseline: '≤ 20 mV', status: '木桶短板明显', isAlert: true },
        { item: '定期满充校准周期', current: '已超 45 天未执行', baseline: '每 30 天执行 1 次', status: '策略缺失', isAlert: true },
        { item: '电芯本体 SOH 评估', current: '95.6%', baseline: '≥ 80.0%', status: '活性物质完好', isAlert: false }
      ],
      alarmList: [
        { alarmId: 'ALM-EMS-1204', alarmName: '电池簇长期未满充校准提示 (已超 45 天)', severity: '提示', sourceDevice: task.targetDevice || 'Rack#02 BMS', occurredAt: '13:12:04.220', status: '待执行校准' },
        { alarmId: 'ALM-BMS-3402', alarmName: '充电末端单体压差超限告警 (ΔV=68mV)', severity: '重要', sourceDevice: task.targetDevice || 'Rack#02 Cell#08', occurredAt: '14:02:11.615', status: '持续告警' },
        { alarmId: 'ALM-BMS-3410', alarmName: '单体过压保护提前截止充电 (SOC=92.2%)', severity: '严重', sourceDevice: task.targetDevice || 'Rack#02 Cell#08', occurredAt: '14:04:00.310', status: '触发充电截止（根因关联）', isRootTrigger: true }
      ],
      logs: [
        { text: '[13:12:04.220] [BMS-CYCLE] Continuous shallow cycling days=45 without 100% SOC calibration point' },
        { text: '[13:45:19.008] [ICA-MODEL] dQ/dV phase shift observed (+3.4% SOC offset); peak height intact' },
        { text: '[14:02:11.615] [VOLT-MON] End-of-charge cell delta-V reached 68mV (Cell#08=3.642V vs avg=3.574V)', isAlert: true },
        { text: '[14:04:00.310] [PROT] CELL_OVER_VOLTAGE_CUTOFF stopped charge early at cluster SOC=92.2%', isAlert: true },
        { text: '[14:06:15.102] [AI-DIAG] Capacity loss is 100% recoverable via 0.1C slow charge & balancing', isAlert: false }
      ],
      perfChart: {
        title: '证据 4：性能指标时序曲线图（末端单体压差 mV / 簇 SOC % / 均衡电流）',
        thresholdLabel: '压差告警基线 40mV',
        thresholdY: 90,
        yTicks: ['80mV', '40mV', '0mV'],
        xTicks: ['13:10', '13:30', '13:50', '14:04 (提前截止)', '14:15'],
        series: [
          { label: '簇内单体最大压差 ΔV (mV)', color: '#b91c1c', points: '80,152 220,144 360,125 510,92 665,50 780,75 845,88' },
          { label: '同簇正常基线压差参考 (mV)', color: '#334155', points: '80,156 220,154 360,150 510,145 665,142 780,148 845,150' },
          { label: '主动均衡补偿进度 (%)', color: '#64748b', points: '80,165 220,165 360,160 510,140 665,125 780,118 845,112', dashed: true }
        ]
      },
      excludedReason: '对比静置恢复后开路电压分布及 dQ/dV 峰高，未检测到锂枝晶析出或活性锂不可逆损耗，排除电芯老化衰减或永久性容量掉队。',
      remediation: {
        temporaryWorkaround: '在 EMS 侧临时下调充电末端功率斜率，在 SOC > 88% 后降流至 0.15C 延缓单体触及 3.65V 保护阈值。',
        recoveryAction: '在夜间谷电时段下发 0.1C 小电流慢充至 100% 满电态并静置 2 小时，触发 BMS 均衡电路消除极化差，并执行 1 次 0.2C 完整放电校准 SOC。',
        recoveryNote: '操作提示：若个别单体经 BMS 自带均衡后仍超差 >25mV，可使用便携式 10A 主动均衡仪进行单点快速补电。',
        upgradeOrVerify: '在 EMS 调度策略中固化「每 30 天自动排程 1 次满充满放自校准」规则，核对末端压差收敛至 ≤20mV。',
        suggestedTicketAction: '1. 谷电时段执行 0.1C 慢充静置触发主动均衡；2. 完成 0.2C 标准放电校准 BMS SOC；3. 开启 EMS 30天周期满充校准策略。'
      }
    };
  }

  // 5. 直流绝缘阻抗骤降 / 对地漏电异常
  if (combined.includes('绝缘') || combined.includes('对地') || combined.includes('漏电')) {
    return {
      reportTitle: `【${task.stationName}】${task.targetDevice} 直流母线对地绝缘阻抗越限骤降诊断报告`,
      componentName: '直流高压母线 & IMD 绝缘监测单元',
      defectVersion: '正极对地绝缘阻抗 45 kΩ（< 50 kΩ 红线）',
      fixedVersion: '≥ 500 kΩ / ≥ 20 MΩ 离线摇测基线',
      stationEnv: `${task.stationName}，对象 ${task.targetDevice}，夜间高湿环境（RH 92%）工况；日志包：${logLabel}。`,
      faultPhenomenon: '夜间环境湿度升高至 92% 后，正极直流母线对地绝缘阻抗由 1200 kΩ 阶跃跌落至 45 kΩ（低于 50 kΩ 保护告警线），伴随汇流柜露点逼近临界值。',
      rootCauseCategory: '高压绝缘异常 - 户外直流汇流与穿舱密封劣化 - 高湿凝露沿面漏电',
      rootCauseCategoryNote: '阻抗跌落与露点变化呈现 0.94 强负相关，判定为穿舱密封受潮沿面漏电',
      rootCauseConclusion: `夜间舱外降温与相对湿度升至 92% 触发直流汇流柜穿舱密封胶圈老化部位凝露，造成正极母线对地等效绝缘电阻骤降至 45 kΩ（标准要求 ≥500 kΩ）。`,
      confidenceLabel: `高（${task.confidence}%）`,
      swimlane: {
        timeLabels: ['T0：夜间湿度攀升', 'T1：密封处结露渗潮', 'T2：绝缘阻抗骤降', 'T3：越限告警与闭锁'],
        laneNames: ['舱内环境 / 湿度侧', '高压直流汇流母线', 'IMD 绝缘监测 / 保护'],
        nodes: [
          { title: '1. 夜间 RH 升至 92%', sub: '温差逼近露点临界值' },
          { title: '2. 穿舱胶条老化结露', sub: '形成微弱沿面导电水膜' },
          { title: '3. 正极绝缘跌至 45kΩ', sub: '负极维持 980kΩ 正常' },
          { title: '4. 绝缘告警越限触发', sub: '低于 50kΩ 国家安全线' },
          { title: '5. 闭锁并网分簇排查', sub: '防止单极接地演化短路' }
        ],
        summaryNote:
          '说明：上述泳道图按时间轴（T0→T3）关联了舱外气象环境与高压直流绝缘保护动作逻辑——夜间相对湿度攀升至 92% 后，直流汇流柜穿舱老化密封胶圈处出现局部凝露水膜，造成正极对地绝缘阻抗阶跃跌落至 45 kΩ（负极维持 980 kΩ 正常），IMD 监测单元在 T3 触发低于 50 kΩ 安全红线告警并闭锁并网。'
      },
      configTable: [
        { item: '正极对地绝缘阻抗 R+', current: '45 kΩ', baseline: '≥ 500 kΩ (告警线 50 kΩ)', status: '严重越限', isAlert: true },
        { item: '负极对地绝缘阻抗 R-', current: '980 kΩ', baseline: '≥ 500 kΩ', status: '负极绝缘正常', isAlert: false },
        { item: '直流汇流柜相对湿度', current: '92% RH', baseline: '≤ 70% RH', status: '高湿凝露风险', isAlert: true },
        { item: '电芯单体采样平衡度', current: 'ΔV = 12 mV', baseline: '≤ 30 mV', status: '电芯本体无漏液', isAlert: false }
      ],
      alarmList: [
        { alarmId: 'ALM-ENV-0903', alarmName: '直流汇流柜环境相对湿度高告警 (92% RH)', severity: '重要', sourceDevice: '直流汇流柜温湿度传感器', occurredAt: '03:40:12.110', status: '持续告警' },
        { alarmId: 'ALM-IMD-1801', alarmName: '正极母线对地绝缘阻抗一级预警 (140 kΩ)', severity: '重要', sourceDevice: task.targetDevice || 'IMD 绝缘监测单元', occurredAt: '04:32:08.512', status: '升级为严重' },
        { alarmId: 'ALM-IMD-1805', alarmName: '直流正极对地绝缘阻抗越限严重告警 (45 kΩ)', severity: '严重', sourceDevice: task.targetDevice || 'Rack#01 直流正极母线', occurredAt: '05:14:22.904', status: '并网闭锁（根因关联）', isRootTrigger: true },
        { alarmId: 'ALM-PCS-0118', alarmName: '直流侧故障闭锁待机保护动作', severity: '提示', sourceDevice: '关联 PCS 并网单元', occurredAt: '05:15:01.008', status: '联动闭锁' }
      ],
      logs: [
        { text: '[03:40:12.110] [ENV-MON] DC combiner cabinet ambient humidity reached 88% RH; dew-point gap=1.2℃' },
        { text: '[04:32:08.512] [IMD-MON] Positive bus R_iso+ dropped rapidly from 1200kΩ to 140kΩ' },
        { text: '[05:14:22.904] [IMD-MON] Positive bus R_iso+ reached 45kΩ (< 50kΩ trip threshold); R_iso-=980kΩ', isAlert: true },
        { text: '[05:15:01.008] [PROT] DC_INSULATION_LOW_ALARM triggered; PCS standby interlock engaged', isAlert: true },
        { text: '[05:16:10.330] [AI-DIAG] Leakage signature matches moisture creepage at Rack#01 entry gland', isAlert: false }
      ],
      perfChart: {
        title: '证据 4：性能指标时序曲线图（正极绝缘阻抗 kΩ / 负极绝缘阻抗 / 柜内湿度 %RH）',
        thresholdLabel: '绝缘安全告警红线 50kΩ',
        thresholdY: 140,
        yTicks: ['1200kΩ', '400kΩ', '50kΩ'],
        xTicks: ['03:00', '04:00', '04:45', '05:15 (越限)', '05:45'],
        series: [
          { label: '正极对地绝缘 R+ (实测跌至 45kΩ)', color: '#b91c1c', points: '80,45 220,52 360,86 510,124 665,154 780,158 845,158' },
          { label: '负极对地绝缘 R- (维持 980kΩ)', color: '#334155', points: '80,48 220,49 360,50 510,52 665,54 780,53 845,52' },
          { label: '汇流柜内相对湿度 (%RH 倒置趋势)', color: '#64748b', points: '80,130 220,118 360,96 510,72 665,58 780,60 845,62', dashed: true }
        ]
      },
      excludedReason: '负极绝缘持续维持在 980 kΩ 以上且电池舱内部冷却液液位与压差稳定无渗漏，排除电芯内部漏液与液冷管路爆裂导致的大面积短路。',
      remediation: {
        temporaryWorkaround: '保持电池舱除湿机与空调强制除湿模式运行，闭锁受影响高压分支合闸指令，严禁带绝缘故障强行并网。',
        recoveryAction: '断开直流总断路器后逐簇分断，使用 1000V 绝缘兆欧表分段摇测锁定受潮分支，使用热风枪烘干密封胶圈并重新施打防潮绝缘密封胶泥。',
        recoveryNote: '操作提示：雨雪或湿度 >85% 时严禁直接敞开户外高压接线盒；修复后须测得 R60 ≥ 20 MΩ 才允许恢复送电。',
        upgradeOrVerify: '检查并更换老化穿舱密封圈，增设柜内自动加热除湿器阈值（RH ≥ 70% 自动启动），连续观察 24 小时绝缘阻值 ≥ 1000 kΩ。',
        suggestedTicketAction: '1. 逐簇分段 1000V 摇测锁定低绝缘支路；2. 清洁烘干穿舱端子并重做防潮绝缘密封；3. 核验 R60 ≥ 20MΩ 后恢复并网。'
      }
    };
  }

  // 6. 液冷系统压力衰减 / 辅控隐患
  if (combined.includes('液冷') || combined.includes('压力') || combined.includes('渗漏') || combined.includes('辅助')) {
    return {
      reportTitle: `【${task.stationName}】${task.targetDevice} 液冷管路稳态压力趋势衰减诊断报告`,
      componentName: '液冷热管理机组 (Chiller) & 管路快插回路',
      defectVersion: '回路稳态压力 0.19 MPa（持续下跌）',
      fixedVersion: '0.25 ± 0.02 MPa 额定保压基线',
      stationEnv: `${task.stationName}，对象 ${task.targetDevice}，全簇恒温液冷循环运行工况；日志包：${logLabel}。`,
      faultPhenomenon: '过去 48 小时液冷闭式循环管路稳态压力线性下跌 0.08 MPa，当前跌至 0.19 MPa（逼近 0.18 MPa 低压停机预警线），膨胀水箱液位同步缓慢下降。',
      rootCauseCategory: '热管理机械辅控故障 - 液冷二次侧管路微渗漏 - 快插接头 O 型圈渗液/微孔排气',
      rootCauseCategoryNote: '压降斜率呈现典型线性微漏特征，排除水泵叶轮气蚀与传感器零点漂移',
      rootCauseConclusion: `经流体压力-温度补偿残差分析，排除环境温度引起的正常热胀冷缩，判定液冷二次侧支路存在约 12 mL/h 微量渗漏，需补液紧固接头。`,
      confidenceLabel: `高（${task.confidence}%）`,
      swimlane: {
        timeLabels: ['T0：压力斜率微降', 'T1：膨胀水箱补液耗尽', 'T2：逼近低压预警线', 'T3：预测流量衰减'],
        laneNames: ['热管理 Chiller 机组', '电池模组液冷板管路', 'BMS / 辅控预警'],
        nodes: [
          { title: '1. 循环泵恒速运转', sub: '泵前扬程稳定' },
          { title: '2. 支路快插微渗漏', sub: '渗漏速率 ~12 mL/h' },
          { title: '3. 48h 压降 0.08 MPa', sub: '水箱液位触及低限' },
          { title: '4. 回路压力 0.19 MPa', sub: '逼近 0.18 MPa 停机线' },
          { title: '5. 提前预警派单处置', sub: '防止 48h 后水冷中断' }
        ],
        summaryNote:
          '说明：上述泳道图按时间轴（T0→T3）描述了液冷二次侧微渗漏的渐进式演进过程——循环泵恒速运行期间，模组液冷板快插接头出现约 12 mL/h 微渗漏，经过 48 小时累计压降达 0.08 MPa 并耗尽膨胀水箱补液裕度，管路压力在 T2 跌至 0.19 MPa（逼近 0.18 MPa 停机线），从而触发辅控提前派单消缺。'
      },
      configTable: [
        { item: '液冷回路稳态压力', current: '0.19 MPa', baseline: '0.24 ~ 0.28 MPa', status: '逼近 0.18 MPa 预警线', isAlert: true },
        { item: '48h 压力衰减速率', current: '-0.04 MPa/24h', baseline: '≤ 0.003 MPa/24h', status: '线性微渗漏', isAlert: true },
        { item: '膨胀水箱液位高度', current: '18% (低液位)', baseline: '50% ~ 80%', status: '急需补液检漏', isAlert: true },
        { item: '循环泵三相驱动电流', current: '4.2 A (平稳)', baseline: '4.0 ~ 4.5 A', status: '泵体运行正常', isAlert: false }
      ],
      alarmList: [
        { alarmId: 'ALM-THM-2408', alarmName: '膨胀水箱液位低于预警下限 (20%)', severity: '重要', sourceDevice: task.targetDevice || '液冷 Chiller 水箱', occurredAt: '02:30:18.204', status: '持续告警' },
        { alarmId: 'ALM-THM-2415', alarmName: '液冷二次侧稳态管压持续下跌趋势告警 (0.19MPa)', severity: '严重', sourceDevice: task.targetDevice || '液冷循环主回路', occurredAt: '04:00:05.112', status: '未恢复（根因关联）', isRootTrigger: true },
        { alarmId: 'ALM-BMS-0612', alarmName: '电池舱单簇出液温差轻微扩大提示 (+1.8℃)', severity: '提示', sourceDevice: 'Pack#03-08 冷却支路', occurredAt: '04:12:40.000', status: '联动监测中' }
      ],
      logs: [
        { text: '[00:10:00.000] [CHILLER] Steady-state supply pressure=0.25MPa, coolant_temp=22.4℃' },
        { text: '[12:00:00.000] [CHILLER] Compensated pressure drifted to 0.22MPa; level sensor=34%' },
        { text: '[02:30:18.204] [COOL-MON] Expansion tank low-level pre-warning triggered (level=20%)', isAlert: true },
        { text: '[04:00:05.112] [PROT] COOLANT_PRESSURE_TREND_ALARM active (P=0.19MPa vs limit 0.18MPa)', isAlert: true }
      ],
      perfChart: {
        title: '证据 4：性能指标时序曲线图（液冷稳态压力 MPa / 膨胀水箱液位 % / 冷却液温 ℃）',
        thresholdLabel: '低压停机保护阈值 0.18 MPa',
        thresholdY: 135,
        yTicks: ['0.30MPa', '0.22MPa', '0.15MPa'],
        xTicks: ['D-2 04:00', 'D-1 04:00', 'D-1 16:00', '今日 04:00 (预警)', '预测 +24h'],
        series: [
          { label: '液冷稳态压力 (当前 0.19MPa)', color: '#b91c1c', points: '80,55 220,74 360,94 510,114 665,129 780,145 845,156' },
          { label: '健康压差参考基线 (0.26MPa)', color: '#334155', points: '80,52 220,53 360,52 510,54 665,53 780,53 845,52' },
          { label: '膨胀水箱液位占比 (%)', color: '#64748b', points: '80,75 220,92 360,110 510,128 665,146 780,158 845,165', dashed: true }
        ]
      },
      excludedReason: '经与同时段冷却液温度波动做热胀冷缩补偿计算，压力下跌与温度变化不相关；水泵电流及直流正负极绝缘（>1000kΩ）正常，暂排除模组内部大规模泄漏。',
      remediation: {
        temporaryWorkaround: '密切监视液冷机出口压差及电芯最高温升，避免连续满功率 1C 工况运行，准备现场应急乙二醇防冻液。',
        recoveryAction: '沿电池舱插箱快插母头与汇流歧管逐一擦拭检漏，更换破损密封 O 型圈并补充 50% 乙二醇冷却液至 70% 视窗刻度，自动排气后保压测试。',
        recoveryNote: '操作提示：补液须采用同型号低电导率（≤5 μS/cm）乙二醇冷却液，严禁混加自来水导致绝缘下降。',
        upgradeOrVerify: '执行 0.35 MPa 静态保压检漏 30 分钟压降 ≤0.005 MPa，恢复运行后复核流量与温度平衡。',
        suggestedTicketAction: '1. 排查液冷快插接头与歧管渗漏点并更换 O 型圈；2. 补充同型号低电导率冷却液并排气；3. 0.35MPa 保压 30 分钟验证无跌落。'
      }
    };
  }

  // 7. 默认/核心场景：极柱过热与接触内阻劣变分析（南通如东 03#模组端子螺栓力矩松动）
  return {
    reportTitle: `【${task.stationName}】${task.targetDevice} 极柱温升异常与接触内阻机理诊断报告`,
    componentName: '电池模组极柱铜排 & BMU 采样从控',
    defectVersion: '实测端子紧固力矩 4.2 N·m（欠力矩）',
    fixedVersion: '8.0 ± 0.5 N·m 紧固工艺基线',
    stationEnv: `${task.stationName}，对象 ${task.targetDevice}，0.5C（150A）持续高峰放电工况；日志包：${logLabel}。`,
    faultPhenomenon: '大电流放电 25 分钟后，03# 模组正极柱局部温度快速攀升至 43.6℃，较同模组邻近电芯高出 ΔT = 9.4℃，触发一级过温预警并伴随末端 68mV 压降跌落。',
    rootCauseCategory: '机械装配缺陷 - 高压直流一次回路 - 端子螺栓力矩衰减与接触热阻劣变',
    rootCauseCategoryNote: '接触阻抗突增 608% 产生局部焦耳热 Q=I²Rt，排除电芯内部微短路',
    rootCauseConclusion: `经多物理场热-电耦合反演，${task.targetDevice} 正极端子紧固力矩衰减至 4.2 N·m（标准值 8.0±0.5 N·m），接触电阻突增至 0.85 mΩ（正常 ≤0.12 mΩ），150A 放电产生 19.1W 局部焦耳热，导致极柱温升超标 9.4℃。`,
    confidenceLabel: `高（${task.confidence}%）`,
    swimlane: {
      timeLabels: ['T0：0.5C 放电启动', 'T1：接触面焦耳热积聚', 'T2：温差散度超限', 'T3：过温预警与限功率'],
      laneNames: ['EMS 放电工况侧', 'BMU 温度/电压采集', '03#模组极柱 / 保护'],
      nodes: [
        { title: '1. 150A 持续高峰放电', sub: 'I=150A，接触电阻 0.85mΩ' },
        { title: '2. 焦耳热功率 Q=19.1W', sub: '螺栓力矩衰减至 4.2N·m' },
        { title: '3. 极柱温升 0.38℃/min', sub: '局部温度快速攀升至 43.6℃' },
        { title: '4. 温差 ΔT=9.4℃ & ΔV=68mV', sub: '红外热斑集中于铜排端子' },
        { title: '5. 一级过温预警限流', sub: '功率折减 40%，需复紧消缺' }
      ],
      summaryNote:
        '说明：上述泳道图按时间轴（T0→T3）刻画了“电气工况诱发—热电耦合放大—保护限幅动作”的故障传播链路——EMS 启动 0.5C（150A）高峰放电后，03#模组正极端子因紧固力矩松动（4.2 N·m）导致接触电阻升至 0.85 mΩ 并持续产生 19.1W 局部焦耳热，BMU 采集到极柱温升斜率达 0.38℃/min、温差 ΔT=9.4℃ 且伴随 68mV IR 压降偏移，最终触发一级过温预警并执行 40% 功率折减。'
    },
    configTable: [
      { item: '正极端子紧固力矩（反演）', current: '4.2 N·m', baseline: '8.0 ± 0.5 N·m', status: '力矩严重衰减', isAlert: true },
      { item: '0.5C 直流接触内阻 (DCR)', current: '0.85 mΩ', baseline: '≤ 0.12 mΩ', status: '突增 +608%', isAlert: true },
      { item: '极柱最高温度 / 温差 ΔT', current: '43.6 ℃ / ΔT=9.4 ℃', baseline: '≤ 36.0 ℃ / ΔT≤3.0 ℃', status: '一级过温预警', isAlert: true },
      { item: '静置自放电速率 (K-value)', current: '0.18 mV/h', baseline: '≤ 0.30 mV/h', status: '排除内部微短路', isAlert: false }
    ],
    alarmList: [
      { alarmId: 'ALM-BMS-2031', alarmName: '模组正极柱温升速率异常预警 (0.38℃/min)', severity: '重要', sourceDevice: task.targetDevice || '03#模组 BMU-04', occurredAt: '10:08:44.910', status: '持续告警' },
      { alarmId: 'ALM-BMS-2045', alarmName: '大电流工况下模组采样压降偏移告警 (ΔV=68mV)', severity: '重要', sourceDevice: task.targetDevice || '03#模组正极端子', occurredAt: '10:12:03.450', status: '伴随并发' },
      { alarmId: 'ALM-BMS-2104', alarmName: '极柱一级过温差保护预警 (T_max=43.6℃, ΔT=9.4℃)', severity: '严重', sourceDevice: task.targetDevice || '03#模组极柱铜排', occurredAt: '10:14:52.018', status: '已降额限流 40%（根因关联）', isRootTrigger: true },
      { alarmId: 'ALM-EMS-0318', alarmName: 'Rack#04 放电功率折减限幅执行通知', severity: '提示', sourceDevice: 'EMS 能量管理系统', occurredAt: '10:14:53.200', status: '策略生效中' }
    ],
    logs: [
      { text: '[09:42:10.105] [EMS-DIS] Rack#04 started 0.5C peak shaving discharge; I_dc=150A, T_mod03=31.2℃' },
      { text: '[09:55:18.332] [THERM-MON] Mod#03 positive terminal temp climbed to 38.4℃ (+4.8℃ vs cluster avg)' },
      { text: '[10:08:44.910] [THERM-MON] dT/dt reached 0.38℃/min; Mod#03 T_max=43.6℃, ΔT=9.4℃', isAlert: true },
      { text: '[10:12:03.450] [VOLT-MON] Additional ohmic IR drop ΔV=68mV detected on Mod#03 under 150A load', isAlert: true },
      { text: '[10:14:52.018] [PROT] TEMP_DIFF_ALARM_L1 triggered; Rack#04 discharge power derated by 40%', isAlert: true }
    ],
    perfChart: {
      title: '证据 4：性能指标时序曲线图（极柱实测温度 ℃ / 同簇基准温度 ℃ / 放电 IR 压降 mV）',
      thresholdLabel: '一级温升预警限值 42℃',
      thresholdY: 60,
      yTicks: ['45℃', '35℃', '25℃'],
      xTicks: ['09:42', '09:50', '10:00', '10:08 (超温预警)', '10:15'],
      series: [
        { label: '03#模组异常极柱温度 (峰值 43.6℃)', color: '#b91c1c', points: '80,148 220,126 360,96 510,66 665,42 780,38 845,44' },
        { label: '同簇其他模组平均温度 (稳定 34.2℃)', color: '#334155', points: '80,148 220,142 360,136 510,128 665,122 780,120 845,119' },
        { label: '额外欧姆 IR 压降偏移 (mV)', color: '#64748b', points: '80,165 220,152 360,134 510,115 665,98 780,104 845,110', dashed: true }
      ]
    },
    excludedReason: '差分容量 dQ/dV 主特征峰与健康基线完全重合，静置自放电速率仅 0.18 mV/h（正常范围），且电芯 SOH 保持率达 96.8%，完全排除电芯内部微短路、析锂或活性材料相变损耗。',
    remediation: {
      temporaryWorkaround: '在未现场复紧前，临时将所在电池簇充放电电流限制在 0.25C 以内（焦耳热功率可下降 75%），防止极柱密封胶圈过温老化。',
      recoveryAction: '断开 02# 电池舱直流断路器并验电挂牌后，使用经校准的数显绝缘力矩扳手，按 8.0 ± 0.5 N·m 标准力矩对角紧固 03# 模组所有正负极端子螺栓。',
      recoveryNote: '操作提示：紧固前需用红外热像仪及目视检查铜排表面是否有氧化发黑，清理氧化层后涂抹薄层导电防氧化膏。',
      upgradeOrVerify: '恢复送电执行 0.2C 试放电 15 分钟，遥测验证 03# 模组与同簇温差稳定收敛至 ΔT ≤ 2.5℃、IR 压降恢复正常后销号归档。',
      suggestedTicketAction: '1. 现场断开直流侧断路器验电挂牌；2. 使用数显绝缘扭力扳手将 03# 模组端子螺栓复紧至 8.0±0.5 N·m 并涂抹导电膏；3. 0.2C 带载试放电复测温差 ΔT ≤ 2.5℃。'
    }
  };
}

export function buildAiTaskInputFromRisk(risk: RiskItem, diagTask?: any) {
  const targetDevice = diagTask?.device || `${risk.stationId}-Rack-01`;
  const combined = `${risk.title} ${risk.category} ${risk.symptomDetail || ''}`.toLowerCase();
  const inferredRootCause =
    diagTask?.rootCause ||
    (combined.includes('绝缘')
      ? `${targetDevice} 夜间高湿环境下直流正极穿舱密封凝露，对地绝缘阻抗骤降至 ${risk.evidence?.value || '45 kΩ'}`
      : combined.includes('pcs') || combined.includes('igbt')
      ? `${targetDevice} 滤波/散热风道阻尼劣化，大功率输出 IGBT 热阻上升 35%`
      : combined.includes('soc') || combined.includes('容量')
      ? `${targetDevice} 连续浅充浅放导致安时积分累积漂移，簇间均衡散度扩大`
      : combined.includes('液冷') || combined.includes('压力')
      ? `${targetDevice} 二次侧液冷管路快插接头微渗漏，回路稳态压力持续衰减`
      : `${targetDevice} 正极端子螺栓紧固力矩衰减（4.2 N·m），接触内阻突增产生局部焦耳热`);

  return {
    id: diagTask?.id || `DIAG-${risk.id}`,
    name: diagTask?.name || risk.title,
    stationName: risk.stationName,
    targetDevice,
    scenario: diagTask?.scenario || risk.category || '储能多物理场故障机理诊断',
    model: diagTask?.model || '电化学机理与多物理场大模型混合分析引擎 V4.2',
    confidence: diagTask?.confidence ?? risk.confidence ?? 96.5,
    riskScore: risk.riskScore,
    rootCause: inferredRootCause,
    logFileName: '现场BMS高频采样录波时序.bms_log',
    logFileSize: '14.8 MB',
    symptomDetail: risk.symptomDetail || risk.title,
    evidenceMetric: risk.evidence?.metric,
    evidenceValue: risk.evidence?.value,
    evidenceThreshold: risk.evidence?.threshold
  };
}

export function buildDiagnosisReportContentFromRisk(risk: RiskItem, diagTask?: any): DiagnosisReportContent {
  return buildDiagnosisReportContent(buildAiTaskInputFromRisk(risk, diagTask));
}

export function generateStandaloneDiagnosisReportHtml(
  task: DiagnosisReportInput,
  report: DiagnosisReportContent
): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>现网诊断报告 | ${report.reportTitle}</title>
  <style>
    :root {
      --bg: #f6f7f9;
      --surface: #ffffff;
      --surface-subtle: #f1f3f5;
      --ink: #18181b;
      --ink-muted: #52525b;
      --line: #e4e4e7;
      --accent: #334155;
      --accent-soft: #eef2f6;
      --alert: #b91c1c;
      --alert-soft: #fef2f2;
      --alert-line: #fecaca;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      line-height: 1.58;
      font-size: 14px;
    }
    .page { max-width: 1020px; margin: 0 auto; }
    .header {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 20px 24px;
    }
    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    h1 { margin: 0 0 6px; font-size: 20px; font-weight: 700; }
    .meta-line { color: var(--ink-muted); font-size: 13px; }
    .btn {
      background: var(--surface);
      color: var(--ink);
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn:hover { background: var(--surface-subtle); }
    .card {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 20px 24px;
      margin-top: 16px;
    }
    .card-title {
      margin: 0 0 14px;
      font-size: 16px;
      font-weight: 700;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--line);
    }
    .sub-title { margin: 18px 0 10px; font-size: 14px; font-weight: 700; color: var(--ink); }
    code {
      font-family: var(--mono);
      font-size: 12.5px;
      background: var(--surface-subtle);
      padding: 1px 5px;
      border-radius: 4px;
    }
    .kv-list { margin: 0; padding-left: 18px; }
    .kv-list li { margin-bottom: 8px; }
    .panel {
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 14px;
      background: #fff;
      overflow-x: auto;
    }
    .panel-caption { font-size: 13px; font-weight: 700; margin-bottom: 8px; }
    .evidence-stack { display: flex; flex-direction: column; gap: 14px; margin-top: 10px; }
    .ev-block { border: 1px solid var(--line); border-radius: 8px; padding: 14px 16px; background: #fff; }
    .ev-title {
      font-size: 13.5px;
      font-weight: 700;
      margin-bottom: 10px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--line);
    }
    table.cfg-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    table.cfg-table th, table.cfg-table td { border: 1px solid var(--line); padding: 8px 10px; text-align: left; }
    table.cfg-table th { background: var(--surface-subtle); font-weight: 700; }
    .flag-alert { color: var(--alert); font-weight: 700; }
    .flag-warn { color: #b45309; font-weight: 600; }
    .tabular-nums { font-variant-numeric: tabular-nums; }
    .log-box {
      background: #fafafa;
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 10px 12px;
      font-family: var(--mono);
      font-size: 12px;
      line-height: 1.65;
      overflow-x: auto;
    }
    .log-line { white-space: nowrap; }
    .log-line.alert { color: var(--alert); font-weight: 600; }
    .plain-note { margin: 6px 0 0; color: var(--ink-muted); font-size: 13px; }
    .swimlane-note {
      margin: 12px 0 0;
      padding-top: 10px;
      border-top: 1px solid var(--line);
      color: var(--ink-muted);
      font-size: 13px;
      line-height: 1.6;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .btn { display: none; }
      .header, .card { border-color: #d4d4d8; break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="page">
    <header class="header">
      <div class="header-top">
        <div>
          <h1>${report.reportTitle}</h1>
          <div class="meta-line">
            任务编号：<code>${task.id}</code> ｜ 组件：<code>${report.componentName}</code> ｜ 缺陷/当前状态：<code>${report.defectVersion}</code> ｜ 修复/参考基线：<code>${report.fixedVersion}</code>
          </div>
        </div>
        <button class="btn" onclick="window.print()">导出 / 打印</button>
      </div>
    </header>

    <section class="card">
      <h2 class="card-title">一、基本信息与故障概览</h2>
      <ul class="kv-list">
        <li><strong>局点与环境：</strong>${report.stationEnv}</li>
        <li><strong>故障现象：</strong>${report.faultPhenomenon}</li>
      </ul>
    </section>

    <section class="card">
      <h2 class="card-title">二、根因分析与定界</h2>
      <ul class="kv-list">
        <li><strong>技术根因分类：</strong><code>${report.rootCauseCategory}</code>（${report.rootCauseCategoryNote}）。</li>
        <li><strong>根因结论：</strong>${report.rootCauseConclusion}</li>
        <li><strong>置信度：</strong><strong>${report.confidenceLabel}</strong>。</li>
      </ul>

      <div class="sub-title">故障传播链（泳道 / 时序链路图）</div>
      <div class="panel">
        <svg viewBox="0 0 960 275" width="100%" height="275" role="img" aria-label="故障传播链泳道时序图">
          <defs>
            <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155" />
            </marker>
            <marker id="arr-r" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#b91c1c" />
            </marker>
          </defs>
          <line x1="150" y1="22" x2="940" y2="22" stroke="#cbd5e1" stroke-width="1" />
          <text x="190" y="15" text-anchor="middle" font-size="11" font-weight="600" fill="#52525b">${report.swimlane.timeLabels[0]}</text>
          <text x="395" y="15" text-anchor="middle" font-size="11" font-weight="600" fill="#52525b">${report.swimlane.timeLabels[1]}</text>
          <text x="605" y="15" text-anchor="middle" font-size="11" font-weight="600" fill="#b91c1c">${report.swimlane.timeLabels[2]}</text>
          <text x="825" y="15" text-anchor="middle" font-size="11" font-weight="600" fill="#b91c1c">${report.swimlane.timeLabels[3]}</text>
          <rect x="10" y="28" width="940" height="76" rx="6" fill="#f8fafc" stroke="#e4e4e7" />
          <rect x="10" y="110" width="940" height="78" rx="6" fill="#ffffff" stroke="#e4e4e7" />
          <rect x="10" y="194" width="940" height="72" rx="6" fill="#f8fafc" stroke="#e4e4e7" />
          <text x="22" y="70" font-size="12.5" font-weight="700" fill="#18181b">${report.swimlane.laneNames[0]}</text>
          <text x="22" y="153" font-size="12.5" font-weight="700" fill="#18181b">${report.swimlane.laneNames[1]}</text>
          <text x="22" y="234" font-size="12.5" font-weight="700" fill="#18181b">${report.swimlane.laneNames[2]}</text>
          <rect x="145" y="40" width="160" height="50" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.3" />
          <text x="225" y="60" text-anchor="middle" font-size="12" font-weight="700" fill="#18181b">${report.swimlane.nodes[0].title}</text>
          <text x="225" y="77" text-anchor="middle" font-size="11" fill="#52525b">${report.swimlane.nodes[0].sub}</text>
          <line x1="225" y1="90" x2="225" y2="122" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)" />
          <rect x="145" y="126" width="165" height="50" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.3" />
          <text x="227" y="146" text-anchor="middle" font-size="12" font-weight="700" fill="#18181b">${report.swimlane.nodes[1].title}</text>
          <text x="227" y="163" text-anchor="middle" font-size="11" fill="#52525b">${report.swimlane.nodes[1].sub}</text>
          <line x1="310" y1="151" x2="345" y2="151" stroke="#b91c1c" stroke-width="1.4" marker-end="url(#arr-r)" />
          <rect x="350" y="126" width="175" height="50" rx="6" fill="#fef2f2" stroke="#b91c1c" stroke-width="1.4" />
          <text x="437" y="146" text-anchor="middle" font-size="12" font-weight="700" fill="#b91c1c">${report.swimlane.nodes[2].title}</text>
          <text x="437" y="163" text-anchor="middle" font-size="11" fill="#7f1d1d">${report.swimlane.nodes[2].sub}</text>
          <path d="M 437 176 L 437 206 L 540 206" fill="none" stroke="#b91c1c" stroke-width="1.4" marker-end="url(#arr-r)" />
          <rect x="545" y="202" width="180" height="52" rx="6" fill="#fef2f2" stroke="#b91c1c" stroke-width="1.5" />
          <text x="635" y="223" text-anchor="middle" font-size="12" font-weight="700" fill="#b91c1c">${report.swimlane.nodes[3].title}</text>
          <text x="635" y="241" text-anchor="middle" font-size="11" fill="#7f1d1d">${report.swimlane.nodes[3].sub}</text>
          <line x1="725" y1="228" x2="755" y2="228" stroke="#b91c1c" stroke-width="1.5" marker-end="url(#arr-r)" />
          <rect x="760" y="200" width="180" height="56" rx="6" fill="#fef2f2" stroke="#b91c1c" stroke-width="1.7" />
          <text x="850" y="222" text-anchor="middle" font-size="12" font-weight="700" fill="#b91c1c">${report.swimlane.nodes[4].title}</text>
          <text x="850" y="240" text-anchor="middle" font-size="11" font-weight="600" fill="#7f1d1d">${report.swimlane.nodes[4].sub}</text>
        </svg>
        <p class="swimlane-note">${report.swimlane.summaryNote}</p>
      </div>

      <div class="sub-title">定界证据（纵向排列：配置 / 告警列表 / 日志 / 性能）</div>
      <div class="evidence-stack">
        <div class="ev-block">
          <div class="ev-title">证据 1：配置参数核对表</div>
          <table class="cfg-table">
            <thead>
              <tr>
                <th>配置项</th>
                <th>当前现网配置</th>
                <th>参考/稳健基线</th>
                <th>定界状态</th>
              </tr>
            </thead>
            <tbody>
              ${report.configTable
                .map(
                  (row) => `
                <tr>
                  <td>${row.item}</td>
                  <td><code>${row.current}</code></td>
                  <td><code>${row.baseline}</code></td>
                  <td class="${row.isAlert ? 'flag-alert' : ''}">${row.status}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="ev-block">
          <div class="ev-title">证据 2：关联告警列表</div>
          <table class="cfg-table">
            <thead>
              <tr>
                <th>告警 ID</th>
                <th>告警名称</th>
                <th>告警级别</th>
                <th>触发设备</th>
                <th>发生时间</th>
                <th>处理状态</th>
              </tr>
            </thead>
            <tbody>
              ${report.alarmList
                .map(
                  (alarm) => `
                <tr>
                  <td><code class="tabular-nums">${alarm.alarmId}</code></td>
                  <td>${alarm.alarmName}</td>
                  <td class="${alarm.severity === '严重' ? 'flag-alert' : alarm.severity === '重要' ? 'flag-warn' : ''}">${alarm.severity}</td>
                  <td>${alarm.sourceDevice}</td>
                  <td><code class="tabular-nums">${alarm.occurredAt}</code></td>
                  <td class="${alarm.isRootTrigger ? 'flag-alert' : ''}">${alarm.status}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="ev-block">
          <div class="ev-title">证据 3：带时间戳的关键操作与告警日志</div>
          <div class="log-box">
            ${report.logs
              .map(
                (l) => `<div class="log-line${l.isAlert ? ' alert' : ''}">${l.text}</div>`
              )
              .join('')}
          </div>
        </div>

        <div class="ev-block">
          <div class="ev-title">${report.perfChart.title}</div>
          <svg viewBox="0 0 900 220" width="100%" height="220" role="img" aria-label="性能指标时序曲线图">
            <line x1="65" y1="25" x2="65" y2="175" stroke="#94a3b8" stroke-width="1" />
            <line x1="65" y1="175" x2="860" y2="175" stroke="#94a3b8" stroke-width="1" />
            <line x1="65" y1="${report.perfChart.thresholdY}" x2="860" y2="${report.perfChart.thresholdY}" stroke="#b91c1c" stroke-dasharray="5 4" />
            <text x="856" y="${report.perfChart.thresholdY - 5}" text-anchor="end" font-size="11" font-weight="700" fill="#b91c1c">${report.perfChart.thresholdLabel}</text>
            <line x1="65" y1="75" x2="860" y2="75" stroke="#e4e4e7" stroke-dasharray="3 3" />
            <text x="58" y="79" text-anchor="end" font-size="11" fill="#52525b">${report.perfChart.yTicks[0]}</text>
            <text x="58" y="119" text-anchor="end" font-size="11" fill="#52525b">${report.perfChart.yTicks[1]}</text>
            <text x="58" y="179" text-anchor="end" font-size="11" fill="#52525b">${report.perfChart.yTicks[2]}</text>
            <text x="80" y="193" font-size="11" fill="#52525b">${report.perfChart.xTicks[0]}</text>
            <text x="275" y="193" font-size="11" fill="#52525b">${report.perfChart.xTicks[1]}</text>
            <text x="470" y="193" font-size="11" fill="#52525b">${report.perfChart.xTicks[2]}</text>
            <text x="665" y="193" font-size="11" fill="#b91c1c">${report.perfChart.xTicks[3]}</text>
            <text x="830" y="193" font-size="11" fill="#52525b">${report.perfChart.xTicks[4]}</text>
            ${report.perfChart.series
              .map(
                (s) =>
                  `<polyline fill="none" stroke="${s.color}" stroke-width="${s.dashed ? '1.8' : '2.2'}" ${
                    s.dashed ? 'stroke-dasharray="6 3"' : ''
                  } points="${s.points}" />`
              )
              .join('')}
            <line x1="70" y1="212" x2="94" y2="212" stroke="${report.perfChart.series[0].color}" stroke-width="2.2" />
            <text x="100" y="216" font-size="11.5" fill="#18181b">${report.perfChart.series[0].label}</text>
            <line x1="330" y1="212" x2="354" y2="212" stroke="${report.perfChart.series[1].color}" stroke-width="2" />
            <text x="360" y="216" font-size="11.5" fill="#18181b">${report.perfChart.series[1].label}</text>
            <line x1="590" y1="212" x2="614" y2="212" stroke="${report.perfChart.series[2].color}" stroke-width="1.8" stroke-dasharray="6 3" />
            <text x="620" y="216" font-size="11.5" fill="#18181b">${report.perfChart.series[2].label}</text>
          </svg>
        </div>
      </div>

      <div class="panel" style="background: #fafafa; margin-top: 14px;">
        <div class="panel-caption">已排除项</div>
        <p style="margin: 0; font-size: 13px;">${report.excludedReason}</p>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">三、现场处置与恢复措施</h2>
      <ul class="kv-list">
        <li><strong>临时规避：</strong>${report.remediation.temporaryWorkaround}</li>
        <li>
          <strong>参数/消缺与并网恢复：</strong>${report.remediation.recoveryAction}
          <p class="plain-note">${report.remediation.recoveryNote}</p>
        </li>
        <li><strong>版本升级与闭环验证：</strong>${report.remediation.upgradeOrVerify}</li>
      </ul>
    </section>
  </div>
</body>
</html>`;
}
