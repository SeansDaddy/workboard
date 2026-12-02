import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileCode,
  FileText,
  History,
  MessageSquarePlus,
  Paperclip,
  Play,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  UploadCloud,
  Wrench,
  X
} from 'lucide-react';
import { ActiveView } from '../../types';
import { StructuredDiagnosisReportView } from '../diagnosis/StructuredDiagnosisReportView';
import { buildDiagnosisReportContent } from '../../utils/diagnosisReportBuilder';

interface AiDiagnosisPageProps {
  onReturnToWorkbench: () => void;
  onNavigate?: (view: ActiveView) => void;
  onConvertToTicket?: (ticketData: any) => void;
}

export interface DiagnosisTask {
  id: string;
  name: string;
  stationName: string;
  targetDevice: string;
  scenario: string;
  model: string;
  status: '分析中' | '已完成' | '已失败';
  progress: number;
  stageText: string;
  confidence: number;
  riskScore: number;
  rootCause: string;
  createdAt: string;
  duration: string;
  logFileName: string;
  logFileSize: string;
  hasReport: boolean;
  symptomDetail?: string;
}

interface LogAttachment {
  name: string;
  size: string;
  samplingRate: string;
  frames: string;
  timeRange: string;
  stationHint?: string;
  deviceHint?: string;
  scenarioHint?: string;
}

interface SampleLogPreset extends LogAttachment {
  scenarioHint: string;
  defaultSymptom: string;
}

interface QuickActionOption {
  label: string;
  value: string;
  action: 'fill_symptom' | 'trigger_diagnosis' | 'ask_followup';
}

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  timestamp: string;
  content: string;
  attachment?: LogAttachment;
  kind?: 'greeting' | 'log_parsed' | 'symptom_guide' | 'pipeline' | 'result' | 'followup_answer' | 'text';
  showUploadDropzone?: boolean;
  showSamplePresets?: boolean;
  quickOptions?: QuickActionOption[];
  canTriggerDiagnosis?: boolean;
  pipelineTaskId?: string;
  resultTaskId?: string;
}

interface DiagnosisSession {
  id: string;
  title: string;
  stationName: string;
  targetDevice: string;
  scenario: string;
  model: string;
  status: '待输入' | '分析中' | '已完成' | '已失败';
  progress: number;
  stageText: string;
  confidence: number;
  riskScore: number;
  rootCause: string;
  createdAt: string;
  duration: string;
  uploadedLog?: LogAttachment;
  symptomDescription: string;
  clarifiedDetail: boolean;
  hasReport: boolean;
  messages: ChatMessage[];
}

const SAMPLE_LOG_PRESETS: SampleLogPreset[] = [
  {
    name: '某200MWh储能局点_夜间无功调压跳闸录波.zip',
    size: '19.4 MB',
    samplingRate: '1 kHz',
    frames: '380,000 帧故障录波',
    timeRange: '2026-08-25 22:13:50 ~ 22:15:00',
    stationHint: '某 200MWh 储能示范站',
    deviceHint: 'PCS 控制器阵列 (30 台 PCS)',
    scenarioHint: '弱电网无功电压调节超调与过压跳闸分析',
    defaultSymptom: '夜间低负荷无功电压调节期间，30 台 PCS 中有 18 台突发过压/调压振荡保护跳闸退出并网'
  },
  {
    name: '南通如东站_02舱Rack04_单体温差与极化阻抗异常.bms_log',
    size: '14.8 MB',
    samplingRate: '100 Hz',
    frames: '128,000 帧时序数据',
    timeRange: '2026-08-25 08:00:00 ~ 10:30:00',
    stationHint: '南通如东 50MW/100MWh 储能电站',
    deviceHint: '02#舱 - Rack 04 - 03#电池插箱',
    scenarioHint: '极柱过热与接触内阻劣变分析',
    defaultSymptom: '0.5C 大电流放电 25 分钟后，03#模组正极柱温度升至 43.6℃，同簇温差 ΔT=9.4℃ 且末端压降偏大 68mV'
  },
  {
    name: '盐城大丰共享储能站_05簇_电芯微短路低压自放电时序.csv',
    size: '8.6 MB',
    samplingRate: '10 Hz',
    frames: '24,000 帧时序数据',
    timeRange: '2026-08-25 00:00:00 ~ 09:00:00 (静置期)',
    stationHint: '盐城大丰 30MW/60MWh 共享储能电站',
    deviceHint: '02#舱 - 05#电池簇 - Cell#16',
    scenarioHint: '电芯微短路与绝缘劣变分析',
    defaultSymptom: '电池簇夜间静置 9 小时期间，Cell#16 开路电压持续跌落 25.2mV，同簇压差扩大至 68mV'
  },
  {
    name: '无锡高新用户侧站_PCS01_网侧谐波与IGBT温升波动.zip',
    size: '22.4 MB',
    samplingRate: '1 kHz',
    frames: '520,000 帧高频波形',
    timeRange: '2026-08-24 15:30:00 ~ 16:30:00',
    stationHint: '无锡高新 20MW/40MWh 用户侧电站',
    deviceHint: 'PCS-01 储能变流器机柜',
    scenarioHint: '变流器电气谐波与热阻分析',
    defaultSymptom: '满功率调峰期间 PCS-01 网侧电压谐波 THDu 升至 4.8%，B 相 IGBT 散热器温度偏高 11.2℃ 触发降额'
  }
];

const GUIDED_SYMPTOM_OPTIONS: QuickActionOption[] = [
  {
    label: '夜间无功调压过压跳闸',
    value: '夜间低负荷无功电压调节期间，部分 PCS 报过压/调压振荡保护跳闸退出并网',
    action: 'fill_symptom'
  },
  {
    label: '放电时极柱/模组温升偏高',
    value: '0.5C 大电流放电工况下，模组局部极柱温升异常达 9℃ 以上并伴随压降增大',
    action: 'fill_symptom'
  },
  {
    label: '静置期单体电压持续跌落',
    value: '电池簇夜间静置阶段个别单体电压持续线性跌落，同簇压差不断拉大',
    action: 'fill_symptom'
  },
  {
    label: '并网谐波超标与 IGBT 过温',
    value: '高功率并网输出时网侧 THDu 逼近 5% 限值，伴随 IGBT 壳温偏高触发降额',
    action: 'fill_symptom'
  },
  {
    label: '高湿环境直流绝缘阻抗骤降',
    value: '夜间高湿环境后直流正极对地绝缘阻抗骤降至 50kΩ 以下触发告警闭锁',
    action: 'fill_symptom'
  }
];

function nowTimeStr(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function nowDateTimeStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function inferDiagnosisOutcome(
  log: LogAttachment | undefined,
  symptom: string
): {
  title: string;
  stationName: string;
  targetDevice: string;
  scenario: string;
  model: string;
  rootCause: string;
  confidence: number;
  riskScore: number;
} {
  const text = `${log?.name || ''} ${log?.stationHint || ''} ${log?.deviceHint || ''} ${log?.scenarioHint || ''} ${symptom}`.toLowerCase();

  if (text.includes('无功') || text.includes('过压') || text.includes('跳闸') || text.includes('200mwh')) {
    return {
      title: `${log?.stationHint || '某 200MWh 储能局点'} 夜间无功电压调节超调跳闸诊断`,
      stationName: log?.stationHint || '某 200MWh 储能示范站',
      targetDevice: log?.deviceHint || 'PCS 控制器阵列 (30 台 PCS)',
      scenario: '弱电网无功电压调节超调与过压跳闸分析',
      model: '电力电子高频开关与无功环路稳定性仿真引擎 V3.1',
      rootCause:
        'PCS 控制器 V200R024C10SPC100 夜间弱电网无功增益 Kp=8/10 偏高且阻尼不足，引起无功摆动并抬升交流电压 >115% 导致部分 PCS 过压跳闸',
      confidence: 96.8,
      riskScore: 95
    };
  }

  if (text.includes('微短路') || text.includes('自放电') || text.includes('静置') || text.includes('cell#16')) {
    return {
      title: `${log?.stationHint || '盐城大丰共享储能站'} 电芯微短路自放电特征诊断`,
      stationName: log?.stationHint || '盐城大丰 30MW/60MWh 共享储能电站',
      targetDevice: log?.deviceHint || '02#舱 - 05#电池簇 - Cell#16',
      scenario: '电芯微短路与绝缘劣变分析',
      model: '伏安特性与自放电时序时相大模型 V3.8',
      rootCause:
        '单体电芯静置自放电速率达 2.8mV/h（健康基线 ≤0.30mV/h），在无外回路电流下持续消耗电荷，判定存在微观内短路通道',
      confidence: 95.4,
      riskScore: 88
    };
  }

  if (text.includes('谐波') || text.includes('igbt') || text.includes('电容') || text.includes('pcs')) {
    return {
      title: `${log?.stationHint || '无锡高新用户侧站'} PCS 谐波超标与 IGBT 热阻诊断`,
      stationName: log?.stationHint || '无锡高新 20MW/40MWh 用户侧电站',
      targetDevice: log?.deviceHint || 'PCS-01 储能变流器机柜',
      scenario: '变流器电气谐波与热阻分析',
      model: '电力电子高频开关动态仿真模型 V2.5',
      rootCause:
        'C3/C4 交流滤波电容容值衰减约 28%，引起 LCL 滤波谐振点偏移，THDu 升至 4.8% 并抬升 IGBT 结温，热阻较基线劣变 35%',
      confidence: 94.2,
      riskScore: 76
    };
  }

  if (text.includes('绝缘') || text.includes('对地') || text.includes('漏电') || text.includes('高湿')) {
    return {
      title: `${log?.stationHint || '储能示范站'} 直流母线对地绝缘阻抗骤降诊断`,
      stationName: log?.stationHint || '南通如东 50MW/100MWh 储能电站',
      targetDevice: log?.deviceHint || '01#舱直流汇流母线 & IMD 单元',
      scenario: '直流母线绝缘阻抗骤降与微漏电排查',
      model: '高压绝缘与湿热凝露多物理场关联引擎 V4.0',
      rootCause:
        '夜间相对湿度升至 92% 触发直流汇流柜穿舱密封胶圈老化部位凝露，造成正极母线对地等效绝缘电阻骤降至 45 kΩ（低于 50 kΩ 告警红线）',
      confidence: 96.1,
      riskScore: 91
    };
  }

  if (text.includes('soc') || text.includes('一致性') || text.includes('soh') || text.includes('容量') || text.includes('不均衡')) {
    return {
      title: `${log?.stationHint || '常州金坛站'} SOC 一致性离散与容量校准诊断`,
      stationName: log?.stationHint || '常州金坛 100MW/200MWh 储能电站',
      targetDevice: log?.deviceHint || '01#储能舱 - 全簇一致性',
      scenario: 'SOC容量跳水与SOH评估',
      model: '容量增量分析(ICA)与差分电压(DVA)模型 V4.0',
      rootCause:
        '连续浅充浅放导致磷酸铁锂平坦 OCV 平台区安时积分漂移，末端容量分散度达 6.2%，属可逆性荷电态离散',
      confidence: 98.1,
      riskScore: 65
    };
  }

  if (text.includes('液冷') || text.includes('压力') || text.includes('渗漏')) {
    return {
      title: `${log?.stationHint || '储能电站'} 液冷管路稳态压力衰减诊断`,
      stationName: log?.stationHint || '南通如东 50MW/100MWh 储能电站',
      targetDevice: log?.deviceHint || '02#舱液冷热管理机组 (Chiller)',
      scenario: '液冷系统压力衰减与微渗漏排查',
      model: '流体压力-温度残差仿真引擎 V3.4',
      rootCause:
        '排除环境温变热胀冷缩后，液冷二次侧快插接头存在约 12 mL/h 微量渗漏，导致 48h 管路稳态压力跌落 0.08 MPa',
      confidence: 94.9,
      riskScore: 82
    };
  }

  return {
    title: `${log?.stationHint || '南通如东站'} ${log?.deviceHint || '02#舱-03模组'} 温升与接触内阻诊断`,
    stationName: log?.stationHint || '南通如东 50MW/100MWh 储能电站',
    targetDevice: log?.deviceHint || '02#舱 - Rack 04 - 03#电池插箱',
    scenario: '极柱过热与接触内阻劣变分析',
    model: '电化学机理与多物理场大模型混合分析引擎 V4.2',
    rootCause:
      '03#模组正极端子螺栓力矩松动（实测 4.2N·m），大电流放电接触电阻突增至 0.85mΩ 导致局部焦耳热（ΔT=9.4℃）',
    confidence: 97.8,
    riskScore: 92
  };
}

function sessionToTask(s: DiagnosisSession): DiagnosisTask {
  return {
    id: s.id,
    name: s.title,
    stationName: s.stationName,
    targetDevice: s.targetDevice,
    scenario: s.scenario,
    model: s.model,
    status: s.status === '待输入' ? '分析中' : s.status,
    progress: s.progress,
    stageText: s.stageText,
    confidence: s.confidence,
    riskScore: s.riskScore,
    rootCause: s.rootCause,
    createdAt: s.createdAt,
    duration: s.duration,
    logFileName: s.uploadedLog?.name || '现场时序录波包.bms_log',
    logFileSize: s.uploadedLog?.size || '14.8 MB',
    hasReport: s.hasReport,
    symptomDetail: s.symptomDescription
  };
}

function buildInitialHistoricalSessions(): DiagnosisSession[] {
  const seeds: Array<{
    id: string;
    title: string;
    stationName: string;
    targetDevice: string;
    scenario: string;
    model: string;
    confidence: number;
    riskScore: number;
    rootCause: string;
    createdAt: string;
    duration: string;
    log: LogAttachment;
    symptom: string;
  }> = [
    {
      id: 'DIAG-2026-0825-00',
      title: '某 200MWh 储能局点夜间无功电压调节超调跳闸',
      stationName: '某 200MWh 储能示范站',
      targetDevice: 'PCS 控制器阵列 (30 台 PCS)',
      scenario: '弱电网无功电压调节超调与过压跳闸分析',
      model: '电力电子高频开关与无功环路稳定性仿真引擎 V3.1',
      confidence: 96.8,
      riskScore: 95,
      rootCause:
        'PCS 控制器 V200R024C10SPC100 夜间弱电网无功增益 Kp=8/10 偏高且阻尼不足，引起无功摆动并抬升交流电压 >115% 导致 18/30 台 PCS 过压跳闸',
      createdAt: '2026-08-25 22:18:40',
      duration: '1.6 秒',
      log: SAMPLE_LOG_PRESETS[0],
      symptom: '夜间低负荷无功电压调节期间，30 台 PCS 中 18 台报过压/调压振荡保护跳闸，对应子阵退出并网运行。'
    },
    {
      id: 'DIAG-2026-0825-01',
      title: '南通如东站 02#舱-03模组 温升异常与接触内阻诊断',
      stationName: '南通如东 50MW/100MWh 储能电站',
      targetDevice: '02#舱 - Rack 04 - 03#电池插箱',
      scenario: '极柱过热与接触内阻劣变分析',
      model: '电化学机理与多物理场大模型混合分析引擎 V4.2',
      confidence: 97.8,
      riskScore: 92,
      rootCause:
        '03#模组正极端子螺栓力矩松动（实测 4.2N·m），大电流放电接触电阻剧增导致局部焦耳热（ΔT=9.4℃）',
      createdAt: '2026-08-25 10:15:20',
      duration: '1.4 秒',
      log: SAMPLE_LOG_PRESETS[1],
      symptom: '0.5C 高峰放电 25 分钟后，03#模组正极柱局部温度攀升至 43.6℃，较同簇高出 9.4℃ 并伴随 68mV 压降。'
    },
    {
      id: 'DIAG-2026-0825-02',
      title: '盐城大丰共享储能站 05#簇微短路自放电特征识别',
      stationName: '盐城大丰 30MW/60MWh 共享储能电站',
      targetDevice: '02#舱 - 05#电池簇 - Cell#16',
      scenario: '电芯微短路与绝缘劣变分析',
      model: '伏安特性与自放电时序时相大模型 V3.8',
      confidence: 95.4,
      riskScore: 88,
      rootCause:
        '16#单体电芯静置自放电速率达 2.8mV/h (正常<0.3mV/h)，判定存在微观内短路低阻通路',
      createdAt: '2026-08-25 09:30:11',
      duration: '2.1 秒',
      log: SAMPLE_LOG_PRESETS[2],
      symptom: '夜间静置 9 小时期间 Cell#16 开路电压持续跌落 25.2mV，簇内压差扩至 68mV。'
    },
    {
      id: 'DIAG-2026-0824-03',
      title: '无锡高新用户侧站 PCS-01 网侧谐波超标与IGBT热阻分析',
      stationName: '无锡高新 20MW/40MWh 用户侧电站',
      targetDevice: 'PCS-01 储能变流器机柜',
      scenario: '变流器电气谐波与热阻分析',
      model: '电力电子高频开关动态仿真模型 V2.5',
      confidence: 94.2,
      riskScore: 76,
      rootCause:
        'C3/C4 滤波电容组容量损耗约 28%，导致 THDu 畸变突增至 4.8% 并抬升 IGBT 损耗',
      createdAt: '2026-08-24 16:30:00',
      duration: '3.2 秒',
      log: SAMPLE_LOG_PRESETS[3],
      symptom: '高功率并网输出时网侧 THDu 升至 4.8%，B 相 IGBT 散热器温度偏高 11.2℃。'
    },
    {
      id: 'DIAG-2026-0824-04',
      title: '常州金坛站 01#簇 SOC 一致性离散与可用容量评估',
      stationName: '常州金坛 100MW/200MWh 储能电站',
      targetDevice: '01#储能舱 - 全簇一致性',
      scenario: 'SOC容量跳水与SOH评估',
      model: '容量增量分析(ICA)与差分电压(DVA)模型 V4.0',
      confidence: 98.1,
      riskScore: 65,
      rootCause:
        '末端电芯容量分散度达 6.2%，主要系长期浅充浅放引起累积极化偏差，建议执行满充满放主动均衡标定',
      createdAt: '2026-08-24 14:10:45',
      duration: '1.8 秒',
      log: {
        name: '常州金坛_01簇_充放电ICA完整循环数据.log',
        size: '31.2 MB',
        samplingRate: '50 Hz',
        frames: '240,000 帧循环数据',
        timeRange: '2026-08-24 06:00:00 ~ 14:00:00'
      },
      symptom: '充放电末端出现单体电压提前触顶截止，整簇可用容量吞吐深度缩水 7.8%。'
    }
  ];

  return seeds.map((item) => {
    const tShort = item.createdAt.slice(11, 19);
    return {
      id: item.id,
      title: item.title,
      stationName: item.stationName,
      targetDevice: item.targetDevice,
      scenario: item.scenario,
      model: item.model,
      status: '已完成',
      progress: 100,
      stageText: '根因定界与现网离线诊断报告已生成',
      confidence: item.confidence,
      riskScore: item.riskScore,
      rootCause: item.rootCause,
      createdAt: item.createdAt,
      duration: item.duration,
      uploadedLog: item.log,
      symptomDescription: item.symptom,
      clarifiedDetail: true,
      hasReport: true,
      messages: [
        {
          id: `${item.id}-m1`,
          role: 'assistant',
          timestamp: tShort,
          kind: 'greeting',
          content: '您好，我是储能 AI 机理诊断助手。请上传离线录波/运行日志，并描述现场故障现象，我将引导您完成定位分析并生成诊断报告。'
        },
        {
          id: `${item.id}-m2`,
          role: 'user',
          timestamp: tShort,
          kind: 'text',
          content: `已上传离线日志并反馈现象：${item.symptom}`,
          attachment: item.log
        },
        {
          id: `${item.id}-m3`,
          role: 'assistant',
          timestamp: tShort,
          kind: 'pipeline',
          content: `已完成多物理场机理反演与时序证据对齐（耗时 ${item.duration}）。`,
          pipelineTaskId: item.id
        },
        {
          id: `${item.id}-m4`,
          role: 'assistant',
          timestamp: tShort,
          kind: 'result',
          content: `诊断已完成，综合置信度 ${item.confidence}%。核心根因结论及现场恢复策略如下，您可以随时在对话中继续追问细节或查看完整诊断报告。`,
          resultTaskId: item.id,
          quickOptions: [
            { label: '为什么排除其他类似故障？', value: '为什么排除了其他类似故障？', action: 'ask_followup' },
            { label: '现场消缺步骤与注意事项', value: '请说明现场处置与恢复的具体步骤和注意事项', action: 'ask_followup' }
          ]
        }
      ]
    };
  });
}

function createFreshSession(seqNum: number): DiagnosisSession {
  const id = `DIAG-2026-0825-${String(seqNum).padStart(2, '0')}`;
  const t = nowTimeStr();
  return {
    id,
    title: `新建故障诊断对话 #${seqNum}`,
    stationName: '待识别局点',
    targetDevice: '待定界设备',
    scenario: '待匹配诊断场景',
    model: '电化学机理与多物理场大模型混合分析引擎 V4.2',
    status: '待输入',
    progress: 0,
    stageText: '等待上传离线日志与故障现象',
    confidence: 0,
    riskScore: 0,
    rootCause: '',
    createdAt: nowDateTimeStr(),
    duration: '—',
    symptomDescription: '',
    clarifiedDetail: false,
    hasReport: false,
    messages: [
      {
        id: `${id}-welcome`,
        role: 'assistant',
        timestamp: t,
        kind: 'greeting',
        content:
          '已为您创建新的诊断对话。请先上传现场离线日志（支持 .bms_log / .csv / .zip / .dat / .log），或直接选择典型故障日志包；随后我将引导您确认故障现象并启动机理诊断。',
        showUploadDropzone: true,
        showSamplePresets: true,
        quickOptions: GUIDED_SYMPTOM_OPTIONS
      }
    ]
  };
}

export const AiDiagnosisPage: React.FC<AiDiagnosisPageProps> = ({
  onReturnToWorkbench,
  onConvertToTicket
}) => {
  const [sessions, setSessions] = useState<DiagnosisSession[]>(() => {
    const fresh = createFreshSession(5);
    const historical = buildInitialHistoricalSessions();
    return [fresh, ...historical];
  });
  const [activeSessionId, setActiveSessionId] = useState<string>('DIAG-2026-0825-05');

  // 历史任务查询与过滤
  const [searchKeyword, setSearchKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | '已完成' | '进行中'>('all');
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);

  // 对话输入区状态
  const [composerText, setComposerText] = useState('');
  const [isDragOverChat, setIsDragOverChat] = useState(false);

  // 报告预览控制（弹窗 & 对话内展开）
  const [activeReportTask, setActiveReportTask] = useState<DiagnosisTask | null>(null);
  const [expandedInlineReports, setExpandedInlineReports] = useState<Record<string, boolean>>({});

  // 顶部轻提示
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

  // 自动滚动至最新消息
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [activeSession?.id, activeSession?.messages.length, activeSession?.progress]);

  // 过滤历史对话任务列表
  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === '已完成' && s.status === '已完成') ||
        (statusFilter === '进行中' && s.status !== '已完成');

      const q = searchKeyword.trim().toLowerCase();
      const matchQuery =
        !q ||
        s.id.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.stationName.toLowerCase().includes(q) ||
        s.targetDevice.toLowerCase().includes(q) ||
        s.rootCause.toLowerCase().includes(q) ||
        s.symptomDescription.toLowerCase().includes(q) ||
        (s.uploadedLog?.name || '').toLowerCase().includes(q);

      return matchStatus && matchQuery;
    });
  }, [sessions, statusFilter, searchKeyword]);

  const completedCount = useMemo(
    () => sessions.filter((s) => s.status === '已完成').length,
    [sessions]
  );
  const inProgressCount = useMemo(
    () => sessions.filter((s) => s.status !== '已完成').length,
    [sessions]
  );

  const updateSession = (sessionId: string, updater: (prev: DiagnosisSession) => DiagnosisSession) => {
    setSessions((prev) => prev.map((s) => (s.id === sessionId ? updater(s) : s)));
  };

  // 新建诊断对话
  const handleCreateNewConversation = () => {
    const nextSeq = sessions.length;
    const fresh = createFreshSession(nextSeq);
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setComposerText('');
    setShowMobileSidebar(false);
    setToastMessage(`已新建诊断对话 ${fresh.id}`);
  };

  // 解析本地上传的离线日志
  const parseLocalFileToAttachment = (file: File): LogAttachment => {
    const sizeMb = Math.max(0.1, file.size / (1024 * 1024)).toFixed(1);
    const lower = file.name.toLowerCase();
    const isPcs = lower.includes('pcs') || lower.includes('谐波') || lower.includes('跳闸') || lower.includes('无功');
    return {
      name: file.name,
      size: `${sizeMb} MB`,
      samplingRate: isPcs ? '1 kHz (自动对齐)' : '100 Hz (微秒级解析)',
      frames: isPcs ? '约 240,000 帧高频波形' : '约 115,000 帧时序数据',
      timeRange: '2026-08-25 08:00:00 ~ 10:30:00'
    };
  };

  // 处理在对话中载入离线日志（本地上传或选择示例）
  const handleAttachLogToSession = (sessionId: string, attachment: LogAttachment, autoPromptSymptom = true) => {
    const target = sessions.find((s) => s.id === sessionId);
    if (!target) return;

    const t = nowTimeStr();
    const userMsg: ChatMessage = {
      id: `${sessionId}-u-${Date.now()}`,
      role: 'user',
      timestamp: t,
      kind: 'text',
      content: `上传离线日志文件：${attachment.name}`,
      attachment
    };

    const wasCompleted = target.status === '已完成';
    const alreadyHasSymptom = !wasCompleted && target.symptomDescription.trim().length > 0;
    const presetMatch = SAMPLE_LOG_PRESETS.find((p) => p.name === attachment.name);

    const assistantMsg: ChatMessage = alreadyHasSymptom
      ? {
          id: `${sessionId}-a-${Date.now() + 1}`,
          role: 'assistant',
          timestamp: t,
          kind: 'symptom_guide',
          content: `离线日志【${attachment.name}】已完成解析（${attachment.frames}，采样率 ${attachment.samplingRate}）。结合您刚才描述的现象“${target.symptomDescription}”，当前条件已齐备，您可以立即触发 AI 诊断流程或继续补充细节。`,
          canTriggerDiagnosis: true
        }
      : {
          id: `${sessionId}-a-${Date.now() + 1}`,
          role: 'assistant',
          timestamp: t,
          kind: 'log_parsed',
          content: `已完成离线日志【${attachment.name}】解析（提取 ${attachment.frames}，采样率 ${attachment.samplingRate}，时段 ${attachment.timeRange}）。为了精准锁定故障机理，请告诉我现场观察到的具体故障现象（例如告警名称、发生工况、异常部位或现象持续时间），也可以直接点选下方常见现象模板：`,
          quickOptions: presetMatch
            ? [
                {
                  label: `匹配日志现象：${presetMatch.scenarioHint}`,
                  value: presetMatch.defaultSymptom,
                  action: 'fill_symptom'
                },
                ...GUIDED_SYMPTOM_OPTIONS.slice(0, 3)
              ]
            : GUIDED_SYMPTOM_OPTIONS.slice(0, 4)
        };

    updateSession(sessionId, (prev) => ({
      ...prev,
      uploadedLog: attachment,
      status: wasCompleted ? '待输入' : prev.status,
      progress: wasCompleted ? 0 : prev.progress,
      hasReport: wasCompleted ? false : prev.hasReport,
      symptomDescription: wasCompleted ? '' : prev.symptomDescription,
      clarifiedDetail: wasCompleted ? false : prev.clarifiedDetail,
      stationName: attachment.stationHint || (prev.stationName === '待识别局点' ? '南通如东 50MW/100MWh 储能电站' : prev.stationName),
      targetDevice: attachment.deviceHint || (prev.targetDevice === '待定界设备' ? '02#电池舱 - Rack 04' : prev.targetDevice),
      stageText: alreadyHasSymptom ? '日志与现象已齐备，可启动诊断' : '日志已解析，等待输入故障现象',
      messages: autoPromptSymptom ? [...prev.messages, userMsg, assistantMsg] : [...prev.messages, userMsg]
    }));

    setToastMessage(`已成功载入并解析离线日志：${attachment.name}`);
  };

  // 处理文件选择
  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !activeSession) return;
    const attachment = parseLocalFileToAttachment(files[0]);
    handleAttachLogToSession(activeSession.id, attachment);
    e.target.value = '';
  };

  // 触发诊断推演流程
  const handleTriggerDiagnosis = (sessionId: string) => {
    const target = sessions.find((s) => s.id === sessionId);
    if (!target || target.status === '分析中') return;

    if (!target.uploadedLog && !target.symptomDescription.trim()) {
      setToastMessage('请先上传离线日志或描述故障现象后再启动诊断');
      return;
    }

    const inferred = inferDiagnosisOutcome(target.uploadedLog, target.symptomDescription);
    const t = nowTimeStr();
    const pipelineMsgId = `${sessionId}-pipe-${Date.now()}`;

    const pipelineMessage: ChatMessage = {
      id: pipelineMsgId,
      role: 'assistant',
      timestamp: t,
      kind: 'pipeline',
      content: '已启动多物理场 AI 诊断引擎，正在执行离线时序解析与根因定界...',
      pipelineTaskId: sessionId
    };

    updateSession(sessionId, (prev) => ({
      ...prev,
      title: inferred.title,
      stationName: inferred.stationName,
      targetDevice: inferred.targetDevice,
      scenario: inferred.scenario,
      model: inferred.model,
      status: '分析中',
      progress: 18,
      stageText: '阶段 1/4：离线日志毫秒级时钟对齐与信号去噪...',
      messages: [...prev.messages, pipelineMessage]
    }));

    const t1 = window.setTimeout(() => {
      updateSession(sessionId, (prev) => ({
        ...prev,
        progress: 48,
        stageText: '阶段 2/4：电化学阻抗与电气控制环路机理反演...'
      }));
    }, 900);

    const t2 = window.setTimeout(() => {
      updateSession(sessionId, (prev) => ({
        ...prev,
        progress: 82,
        stageText: '阶段 3/4：多物理场温升/谐波/压降证据链交叉核验...'
      }));
    }, 1800);

    const t3 = window.setTimeout(() => {
      const doneTime = nowTimeStr();
      const resultMsg: ChatMessage = {
        id: `${sessionId}-res-${Date.now()}`,
        role: 'assistant',
        timestamp: doneTime,
        kind: 'result',
        content: `诊断流程执行完成（耗时 1.6 秒，置信度 ${inferred.confidence}%）。已为您生成根因结论与标准化现网离线诊断报告，您可直接展开阅读、导出 HTML/打印或一键派发 pcare 工单。`,
        resultTaskId: sessionId,
        quickOptions: [
          { label: '为什么排除其他类似故障？', value: '为什么排除了其他类似故障？', action: 'ask_followup' },
          { label: '现场消缺需要哪些步骤与注意要点？', value: '请说明现场处置与恢复的具体步骤和注意事项', action: 'ask_followup' },
          { label: '如何验证消缺后系统已恢复正常？', value: '消缺完成后需要做什么验证才能恢复并网？', action: 'ask_followup' }
        ]
      };

      updateSession(sessionId, (prev) => ({
        ...prev,
        status: '已完成',
        progress: 100,
        stageText: '根因定界与标准化诊断报告已生成',
        confidence: inferred.confidence,
        riskScore: inferred.riskScore,
        rootCause: inferred.rootCause,
        duration: '1.6 秒',
        hasReport: true,
        messages: prev.messages
          .map((m) =>
            m.id === pipelineMsgId
              ? { ...m, content: '已完成 4 阶段多物理场机理推演与证据链核验（耗时 1.6 秒）。' }
              : m
          )
          .concat(resultMsg)
      }));

      setToastMessage(`诊断任务 ${sessionId} 已完成，报告已输出至对话区`);
    }, 2800);

    timersRef.current.push(t1, t2, t3);
  };

  // 构建针对已完成报告的追问回答
  const buildFollowupReply = (session: DiagnosisSession, question: string): string => {
    const task = sessionToTask(session);
    const report = buildDiagnosisReportContent(task);
    const q = question.toLowerCase();

    if (q.includes('排除') || q.includes('其他') || q.includes('为什么')) {
      return `关于排除逻辑：${report.excludedReason}`;
    }
    if (q.includes('验证') || q.includes('恢复') || q.includes('并网')) {
      return `恢复验证与闭环标准：${report.remediation.upgradeOrVerify}\n\n操作提示：${report.remediation.recoveryNote}`;
    }
    if (q.includes('步骤') || q.includes('处置') || q.includes('注意') || q.includes('工具') || q.includes('处理')) {
      return `建议现场按以下三步闭环处置：\n1. 临时规避：${report.remediation.temporaryWorkaround}\n2. 现场消缺：${report.remediation.recoveryAction}\n3. 闭环验证：${report.remediation.upgradeOrVerify}`;
    }
    return `结合本任务诊断结果（${report.componentName} · 置信度 ${session.confidence}%）：\n• 核心根因：${report.rootCauseConclusion}\n• 关键异常指标：${report.configTable
      .filter((r) => r.isAlert)
      .map((r) => `${r.item}=${r.current}（基线 ${r.baseline}）`)
      .join('；')}\n• 推荐处置：${report.remediation.suggestedTicketAction}`;
  };

  // 发送用户对话消息（统一驱动：日志上传引导 -> 故障现象引导输入 -> 确认澄清 -> 触发诊断 -> 报告追问）
  const handleSendMessage = (overrideText?: string) => {
    if (!activeSession) return;
    const rawText = (overrideText !== undefined ? overrideText : composerText).trim();

    if (!rawText) return;

    const sessionId = activeSession.id;
    const t = nowTimeStr();

    if (overrideText === undefined) {
      setComposerText('');
    }

    const userMsg: ChatMessage = {
      id: `${sessionId}-u-${Date.now()}`,
      role: 'user',
      timestamp: t,
      kind: 'text',
      content: rawText
    };

    // 情况 1：任务已完成 -> 基于诊断报告进行智能追问解答
    if (activeSession.status === '已完成') {
      const replyContent = buildFollowupReply(activeSession, rawText);
      const replyMsg: ChatMessage = {
        id: `${sessionId}-a-${Date.now() + 1}`,
        role: 'assistant',
        timestamp: t,
        kind: 'followup_answer',
        content: replyContent
      };
      updateSession(sessionId, (prev) => ({
        ...prev,
        messages: [...prev.messages, userMsg, replyMsg]
      }));
      return;
    }

    // 情况 2：用户尚未上传离线日志
    const effectiveLog = activeSession.uploadedLog;
    const combinedSymptom = activeSession.symptomDescription
      ? `${activeSession.symptomDescription}；${rawText}`
      : rawText;

    if (!effectiveLog) {
      const guideUploadMsg: ChatMessage = {
        id: `${sessionId}-a-${Date.now() + 1}`,
        role: 'assistant',
        timestamp: t,
        kind: 'symptom_guide',
        content: `已记录您反馈的故障现象：“${rawText}”。接下来请上传对应的现场离线日志文件（.bms_log / .csv / .zip / .dat），或直接点选下方典型故障日志包，系统将自动提取波形特征并完成诊断：`,
        showUploadDropzone: true,
        showSamplePresets: true
      };
      updateSession(sessionId, (prev) => ({
        ...prev,
        symptomDescription: combinedSymptom,
        title: rawText.length > 4 ? rawText.slice(0, 24) : prev.title,
        stageText: '现象已记录，等待上传离线日志',
        messages: [...prev.messages, userMsg, guideUploadMsg]
      }));
      return;
    }

    // 情况 3：已有日志，但用户本次输入的现象较简短且尚未经过一次引导补充
    const isShortAmbiguous = rawText.length < 12 && !activeSession.clarifiedDetail && !rawText.includes('开始') && !rawText.includes('启动');
    if (isShortAmbiguous) {
      const clarifyMsg: ChatMessage = {
        id: `${sessionId}-a-${Date.now() + 1}`,
        role: 'assistant',
        timestamp: t,
        kind: 'symptom_guide',
        content: `收到您的初步描述“${rawText}”。为了提升根因定位准确度，建议补充故障发生时的运行工况或告警表现（可直接点击下方快捷选项，或直接确认启动诊断）：`,
        canTriggerDiagnosis: true,
        quickOptions: [
          {
            label: '发生在大电流充放电高峰期（0.5C 及以上）',
            value: '故障主要发生在 0.5C 大电流高峰放电阶段，伴随局部温度或压差快速攀升',
            action: 'fill_symptom'
          },
          {
            label: '发生在夜间低负荷/调压或静置期间',
            value: '故障发生在夜间低负荷调压或静置期间，出现电压跌落或保护跳闸告警',
            action: 'fill_symptom'
          },
          {
            label: '信息已足够，立即启动诊断',
            value: 'trigger',
            action: 'trigger_diagnosis'
          }
        ]
      };
      updateSession(sessionId, (prev) => ({
        ...prev,
        uploadedLog: effectiveLog,
        symptomDescription: combinedSymptom,
        clarifiedDetail: true,
        stageText: '待确认工况细节或启动诊断',
        messages: [...prev.messages, userMsg, clarifyMsg]
      }));
      return;
    }

    // 情况 4：日志 + 现象均已明确，先给出确认并自动引导触发 / 若用户说"启动/开始诊断"则直接触发
    const inferred = inferDiagnosisOutcome(effectiveLog, combinedSymptom);
    if (rawText.includes('启动诊断') || rawText.includes('开始诊断') || rawText.includes('立即诊断')) {
      updateSession(sessionId, (prev) => ({
        ...prev,
        uploadedLog: effectiveLog,
        symptomDescription: combinedSymptom,
        clarifiedDetail: true,
        messages: [...prev.messages, userMsg]
      }));
      window.setTimeout(() => handleTriggerDiagnosis(sessionId), 120);
      return;
    }

    const readyMsg: ChatMessage = {
      id: `${sessionId}-a-${Date.now() + 1}`,
      role: 'assistant',
      timestamp: t,
      kind: 'symptom_guide',
      content: `已完成故障要素整理：\n• 离线日志：${effectiveLog.name}（${effectiveLog.samplingRate}）\n• 故障现象：${combinedSymptom}\n• 预匹配引擎：${inferred.model}\n\n请确认是否立即启动 AI 诊断流程并生成现网离线诊断报告？`,
      canTriggerDiagnosis: true
    };

    updateSession(sessionId, (prev) => ({
      ...prev,
      uploadedLog: effectiveLog,
      title: inferred.title,
      stationName: inferred.stationName,
      targetDevice: inferred.targetDevice,
      scenario: inferred.scenario,
      model: inferred.model,
      symptomDescription: combinedSymptom,
      clarifiedDetail: true,
      stageText: '要素齐备，等待触发诊断流程',
      messages: [...prev.messages, userMsg, readyMsg]
    }));
  };

  // 处理消息内的快捷交互按钮
  const handleQuickOptionClick = (opt: QuickActionOption) => {
    if (!activeSession) return;
    if (opt.action === 'trigger_diagnosis') {
      handleTriggerDiagnosis(activeSession.id);
      return;
    }
    if (opt.action === 'fill_symptom' || opt.action === 'ask_followup') {
      handleSendMessage(opt.value);
    }
  };

  // 派发工单
  const handleDispatchTicketFromSession = (session: DiagnosisSession) => {
    const task = sessionToTask(session);
    const report = buildDiagnosisReportContent(task);
    onConvertToTicket?.({
      title: `【AI诊断派工】${session.stationName} ${session.targetDevice} ${session.scenario}`,
      stationName: session.stationName,
      priority: session.riskScore >= 80 ? '高' : '中',
      riskScore: session.riskScore,
      description: report.rootCauseConclusion,
      suggestedAction: report.remediation.suggestedTicketAction
    });
    setToastMessage(`已由诊断任务 ${session.id} 一键带参派发 pcare 消缺工单`);
  };

  const activeTaskObj = activeSession ? sessionToTask(activeSession) : null;

  return (
    <div className="space-y-3.5 max-w-[1920px] mx-auto animate-in fade-in duration-200">
      {/* 顶部面包屑与单主操作栏 */}
      <div className="bg-white rounded-lg px-4 py-3 border border-[#e4e4e7] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onReturnToWorkbench}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#e4e4e7] text-[#334155] hover:bg-[#f1f3f5] text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回工作台</span>
          </button>

          <div className="h-4 w-px bg-[#e4e4e7]" />

          <div className="flex items-center gap-2 text-xs text-[#52525b] min-w-0">
            <span className="whitespace-nowrap">分析诊断</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#18181b] whitespace-nowrap truncate">AI 故障诊断对话工作台</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowMobileSidebar((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#e4e4e7] bg-white text-[#18181b] hover:bg-[#f1f3f5] text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <History className="w-3.5 h-3.5" />
            <span>历史任务 ({sessions.length})</span>
          </button>

          <button
            type="button"
            onClick={handleCreateNewConversation}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[#334155] hover:bg-[#1e293b] text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>新建诊断对话</span>
          </button>
        </div>
      </div>

      {/* 轻提示条 */}
      {toastMessage && (
        <div className="px-4 py-2.5 bg-[#f6ffed] border border-[#b7eb8f] rounded-lg text-xs text-[#18181b] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
            <span className="font-medium">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-[#52525b] hover:text-[#18181b] cursor-pointer p-0.5"
            aria-label="关闭提示"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 主双栏对话工作区：左侧历史任务查询 + 右侧对话式诊断流 */}
      <div className="bg-white rounded-lg border border-[#e4e4e7] overflow-hidden flex flex-col lg:flex-row h-[calc(100vh-165px)] min-h-[620px] relative">
        {/* 左侧栏：诊断任务对话列表与历史任务查询 */}
        <aside
          className={`${
            showMobileSidebar ? 'flex absolute inset-y-0 left-0 z-30 w-[300px] shadow-xl' : 'hidden'
          } lg:static lg:flex lg:w-[310px] xl:w-[330px] shrink-0 border-r border-[#e4e4e7] bg-[#fafafa] flex-col h-full`}
        >
          {/* 历史查询头部 */}
          <div className="p-3.5 border-b border-[#e4e4e7] bg-white space-y-2.5 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#18181b]">历史诊断任务</span>
              <span className="text-xs text-[#52525b] font-mono tabular-nums">共 {sessions.length} 项</span>
            </div>

            {/* 搜索输入 */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#71717a] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="搜索编号、电站、设备或根因..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#fafafa] border border-[#e4e4e7] rounded-md text-[#18181b] placeholder:text-[#a1a1aa] focus:bg-white focus:border-[#334155] focus:outline-none"
              />
              {searchKeyword && (
                <button
                  type="button"
                  onClick={() => setSearchKeyword('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71717a] hover:text-[#18181b] cursor-pointer"
                  aria-label="清空搜索"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 状态筛选分段控件 */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#f1f3f5] rounded-md text-xs">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`py-1 rounded text-center font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === 'all' ? 'bg-white text-[#18181b] shadow-2xs' : 'text-[#52525b] hover:text-[#18181b]'
                }`}
              >
                全部 ({sessions.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('已完成')}
                className={`py-1 rounded text-center font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === '已完成' ? 'bg-white text-[#18181b] shadow-2xs' : 'text-[#52525b] hover:text-[#18181b]'
                }`}
              >
                已完成 ({completedCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('进行中')}
                className={`py-1 rounded text-center font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === '进行中' ? 'bg-white text-[#18181b] shadow-2xs' : 'text-[#52525b] hover:text-[#18181b]'
                }`}
              >
                进行中 ({inProgressCount})
              </button>
            </div>
          </div>

          {/* 对话任务列表 */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#e4e4e7]">
            {filteredSessions.length === 0 ? (
              <div className="p-6 text-center space-y-2.5">
                <p className="text-xs text-[#52525b]">未找到匹配的历史诊断任务</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchKeyword('');
                    setStatusFilter('all');
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-[#334155] bg-white border border-[#e4e4e7] rounded-md hover:bg-[#f1f3f5] cursor-pointer"
                >
                  重置查询条件
                </button>
              </div>
            ) : (
              filteredSessions.map((s) => {
                const isActive = s.id === activeSession?.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setActiveSessionId(s.id);
                      setShowMobileSidebar(false);
                    }}
                    className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer block ${
                      isActive ? 'bg-white' : 'hover:bg-[#f4f4f5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#52525b] font-mono tabular-nums">
                      <span className={isActive ? 'font-bold text-[#18181b]' : 'font-medium text-[#334155]'}>
                        {s.id}
                      </span>
                      <span
                        className={`font-sans font-semibold flex items-center gap-1 ${
                          s.status === '已完成'
                            ? 'text-[#16a34a]'
                            : s.status === '分析中'
                            ? 'text-[#1d4ed8]'
                            : 'text-[#52525b]'
                        }`}
                      >
                        {s.status === '分析中' && <RefreshCw className="w-3 h-3 animate-spin" />}
                        {s.status === '已完成' && <CheckCircle2 className="w-3 h-3" />}
                        {s.status}
                      </span>
                    </div>

                    <div
                      className={`mt-1 text-xs leading-snug line-clamp-2 ${
                        isActive ? 'font-bold text-[#18181b]' : 'font-medium text-[#27272a]'
                      }`}
                    >
                      {s.title}
                    </div>

                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#71717a] truncate">
                      <span className="truncate">{s.stationName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums shrink-0">
                        {s.status === '已完成' ? `置信度 ${s.confidence}%` : s.createdAt.slice(5, 16)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* 右侧主对话区 */}
        {activeSession && (
          <section
            className="flex-1 flex flex-col bg-white min-w-0 h-full relative"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOverChat(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setIsDragOverChat(false);
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOverChat(false);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                const attachment = parseLocalFileToAttachment(e.dataTransfer.files[0]);
                handleAttachLogToSession(activeSession.id, attachment);
              }
            }}
          >
            {/* 拖拽文件蒙层提示 */}
            {isDragOverChat && (
              <div className="absolute inset-0 z-40 bg-white/90 border-2 border-dashed border-[#334155] m-3 rounded-lg flex flex-col items-center justify-center gap-2 pointer-events-none">
                <UploadCloud className="w-8 h-8 text-[#334155]" />
                <p className="text-sm font-bold text-[#18181b]">松开即可将离线日志载入当前诊断对话</p>
                <p className="text-xs text-[#52525b]">支持 .bms_log, .csv, .zip, .dat, .log, .can 格式</p>
              </div>
            )}

            {/* 当前诊断会话顶部信息条 */}
            <div className="px-5 py-3 border-b border-[#e4e4e7] bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-[#52525b] flex-wrap">
                  <span className="font-mono font-bold text-[#18181b] tabular-nums">{activeSession.id}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{activeSession.stationName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{activeSession.targetDevice}</span>
                  {activeSession.uploadedLog && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#334155] truncate max-w-[260px]" title={activeSession.uploadedLog.name}>
                        日志: {activeSession.uploadedLog.name}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="text-sm font-bold text-[#18181b] truncate mt-0.5">{activeSession.title}</h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeSession.hasReport && activeTaskObj && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveReportTask(activeTaskObj)}
                      className="px-3 py-1.5 rounded-md border border-[#e4e4e7] bg-white hover:bg-[#f1f3f5] text-[#18181b] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#334155]" />
                      <span>查看完整诊断报告</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDispatchTicketFromSession(activeSession)}
                      className="px-3 py-1.5 rounded-md bg-[#334155] hover:bg-[#1e293b] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>派发消缺工单</span>
                    </button>
                  </>
                )}

                {!activeSession.hasReport && activeSession.status !== '分析中' && (
                  <button
                    type="button"
                    onClick={() => handleTriggerDiagnosis(activeSession.id)}
                    disabled={!activeSession.uploadedLog && !activeSession.symptomDescription.trim()}
                    className="px-3.5 py-1.5 rounded-md bg-[#334155] hover:bg-[#1e293b] disabled:bg-[#cbd5e1] disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>触发诊断流程</span>
                  </button>
                )}
              </div>
            </div>

            {/* 对话消息流 */}
            <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 bg-[#f8fafc]">
              {activeSession.messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isInlineReportOpen = Boolean(expandedInlineReports[msg.id]);

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-md bg-[#334155] text-white flex items-center justify-center shrink-0 mt-0.5">
                        <BrainCircuit className="w-4 h-4" />
                      </div>
                    )}

                    <div className={`max-w-[92%] lg:max-w-[82%] space-y-2.5 ${isUser ? 'items-end flex flex-col' : ''}`}>
                      {/* 消息元信息 */}
                      <div className={`text-[11px] text-[#71717a] flex items-center gap-1.5 font-mono tabular-nums ${isUser ? 'justify-end' : ''}`}>
                        <span className="font-sans font-medium text-[#52525b]">
                          {isUser ? '运维工程师' : 'AI 机理诊断助手'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{msg.timestamp}</span>
                      </div>

                      {/* 文本气泡 */}
                      <div
                        className={`rounded-lg px-4 py-3 text-xs leading-relaxed whitespace-pre-line ${
                          isUser
                            ? 'bg-[#334155] text-white'
                            : 'bg-white border border-[#e4e4e7] text-[#18181b]'
                        }`}
                      >
                        {msg.content}

                        {/* 用户附带的离线日志文件卡片 */}
                        {msg.attachment && (
                          <div
                            className={`mt-2.5 p-2.5 rounded-md border flex items-center justify-between gap-3 ${
                              isUser
                                ? 'bg-white/10 border-white/20 text-white'
                                : 'bg-[#fafafa] border-[#e4e4e7] text-[#18181b]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FileCode className="w-4 h-4 shrink-0" />
                              <div className="min-w-0">
                                <div className="font-mono text-xs font-semibold truncate">{msg.attachment.name}</div>
                                <div className={`text-[11px] font-mono tabular-nums flex items-center gap-2 mt-0.5 ${isUser ? 'text-white/80' : 'text-[#52525b]'}`}>
                                  <span>{msg.attachment.size}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{msg.attachment.samplingRate}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{msg.attachment.frames}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 对话内离线日志上传拖拽框（引导上传） */}
                      {msg.showUploadDropzone && (
                        <div className="w-full bg-white border border-[#e4e4e7] rounded-lg p-4 space-y-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#18181b]">步骤 1：上传离线故障日志</span>
                            <span className="text-[11px] text-[#71717a]">支持 .bms_log / .csv / .zip / .dat / .log</span>
                          </div>

                          <label className="block border border-dashed border-[#cbd5e1] hover:border-[#334155] bg-[#fafafa] hover:bg-[#f1f5f9] rounded-md p-4 text-center cursor-pointer transition-colors">
                            <input
                              type="file"
                              className="hidden"
                              accept=".log,.csv,.json,.zip,.bms_log,.can,.dat,.txt"
                              onChange={handleFileInputChange}
                            />
                            <div className="flex flex-col items-center gap-1.5">
                              <UploadCloud className="w-5 h-5 text-[#334155]" />
                              <span className="text-xs font-semibold text-[#18181b]">
                                点击选择本地离线日志，或直接拖拽文件至对话窗口
                              </span>
                              <span className="text-[11px] text-[#71717a]">
                                系统将自动完成时钟对齐、信号降噪与特征提取
                              </span>
                            </div>
                          </label>

                          {msg.showSamplePresets && (
                            <div className="space-y-1.5 pt-1">
                              <span className="text-[11px] font-semibold text-[#52525b] block">
                                或一键载入现场典型离线日志样例：
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {SAMPLE_LOG_PRESETS.map((sample, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleAttachLogToSession(activeSession.id, sample)}
                                    className="p-2.5 rounded-md border border-[#e4e4e7] bg-white hover:bg-[#f8fafc] hover:border-[#334155] text-left transition-colors cursor-pointer"
                                  >
                                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#71717a] font-mono tabular-nums">
                                      <span className="font-sans font-semibold text-[#334155] truncate">
                                        {sample.stationHint}
                                      </span>
                                      <span className="shrink-0">{sample.size}</span>
                                    </div>
                                    <div className="text-xs font-semibold text-[#18181b] truncate mt-0.5">
                                      {sample.scenarioHint}
                                    </div>
                                    <div className="text-[11px] text-[#71717a] font-mono truncate mt-0.5">
                                      {sample.name}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 诊断流水线执行卡片 */}
                      {msg.kind === 'pipeline' && msg.pipelineTaskId === activeSession.id && (
                        <div className="w-full bg-white border border-[#e4e4e7] rounded-lg p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#18181b] flex items-center gap-1.5">
                              {activeSession.status === '分析中' ? (
                                <RefreshCw className="w-3.5 h-3.5 text-[#1d4ed8] animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a]" />
                              )}
                              <span>多物理场机理诊断流水线</span>
                            </span>
                            <span className="font-mono font-bold tabular-nums text-[#334155]">
                              {activeSession.progress}%
                            </span>
                          </div>

                          <div className="w-full bg-[#f1f5f9] h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-[#334155] h-full transition-all duration-500 rounded-full"
                              style={{ width: `${activeSession.progress}%` }}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                            {[
                              { label: '1. 离线时序对齐与去噪', done: activeSession.progress >= 25 },
                              { label: '2. 电化学与控制环路反演', done: activeSession.progress >= 50 },
                              { label: '3. 多物理场证据链核验', done: activeSession.progress >= 82 },
                              { label: '4. 根因定界与报告生成', done: activeSession.progress >= 100 }
                            ].map((st, idx) => (
                              <div
                                key={idx}
                                className={`px-2.5 py-1.5 rounded border flex items-center justify-between ${
                                  st.done
                                    ? 'border-[#bbf7d0] bg-[#f0fdf4] text-[#166534]'
                                    : 'border-[#e4e4e7] bg-[#fafafa] text-[#71717a]'
                                }`}
                              >
                                <span>{st.label}</span>
                                {st.done ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3 h-3" />}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 诊断结论与标准报告卡片 */}
                      {msg.kind === 'result' && activeSession.hasReport && activeTaskObj && (() => {
                        const report = buildDiagnosisReportContent(activeTaskObj);
                        return (
                          <div className="w-full bg-white border border-[#e4e4e7] rounded-lg overflow-hidden">
                            <div className="px-4 py-3 border-b border-[#e4e4e7] bg-[#fafafa] flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs font-bold text-[#18181b]">
                                诊断结果摘要 · {report.componentName}
                              </div>
                              <div className="text-xs text-[#52525b] font-mono tabular-nums flex items-center gap-2">
                                <span className="text-[#16a34a] font-sans font-bold">
                                  置信度 {activeSession.confidence}%
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>风险评分 {activeSession.riskScore}</span>
                              </div>
                            </div>

                            <div className="p-4 space-y-3 text-xs">
                              <div>
                                <div className="text-[11px] font-semibold text-[#71717a]">技术根因分类</div>
                                <div className="font-mono text-xs font-semibold text-[#18181b] mt-0.5">
                                  {report.rootCauseCategory}
                                </div>
                              </div>

                              <div>
                                <div className="text-[11px] font-semibold text-[#71717a]">核心根因定界结论</div>
                                <p className="text-xs text-[#18181b] leading-relaxed mt-0.5">
                                  {report.rootCauseConclusion}
                                </p>
                              </div>

                              <div className="p-3 rounded-md bg-[#fafafa] border border-[#e4e4e7] space-y-1">
                                <div className="text-[11px] font-bold text-[#334155] flex items-center gap-1.5">
                                  <Wrench className="w-3.5 h-3.5" />
                                  <span>现场处置与恢复建议</span>
                                </div>
                                <p className="text-xs text-[#27272a] leading-relaxed">
                                  {report.remediation.recoveryAction}
                                </p>
                              </div>

                              <div className="pt-1 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveReportTask(activeTaskObj)}
                                  className="px-3.5 py-1.5 rounded-md bg-[#334155] hover:bg-[#1e293b] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>查看标准离线诊断报告</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedInlineReports((prev) => ({
                                      ...prev,
                                      [msg.id]: !prev[msg.id]
                                    }))
                                  }
                                  className="px-3 py-1.5 rounded-md border border-[#e4e4e7] bg-white hover:bg-[#f1f3f5] text-[#18181b] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                                >
                                  {isInlineReportOpen ? (
                                    <>
                                      <ChevronUp className="w-3.5 h-3.5" />
                                      <span>收起内嵌报告</span>
                                    </>
                                  ) : (
                                    <>
                                      <ChevronDown className="w-3.5 h-3.5" />
                                      <span>在对话内展开完整报告</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDispatchTicketFromSession(activeSession)}
                                  className="px-3 py-1.5 rounded-md border border-[#e4e4e7] bg-white hover:bg-[#f1f3f5] text-[#334155] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>一键派发 pcare 工单</span>
                                </button>
                              </div>
                            </div>

                            {isInlineReportOpen && (
                              <div className="border-t border-[#e4e4e7] p-3 bg-[#f6f7f9]">
                                <StructuredDiagnosisReportView
                                  taskInput={activeTaskObj}
                                  report={report}
                                  compact={true}
                                  showExportActions={true}
                                  onNotify={(note) => setToastMessage(note)}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* 引导确认触发诊断按钮 */}
                      {msg.canTriggerDiagnosis && activeSession.status === '待输入' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleTriggerDiagnosis(activeSession.id)}
                            className="px-4 py-2 rounded-md bg-[#334155] hover:bg-[#1e293b] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>立即启动 AI 诊断流程</span>
                          </button>
                          <span className="text-[11px] text-[#71717a]">
                            也可继续在下方输入补充现场现象后再触发
                          </span>
                        </div>
                      )}

                      {/* 快捷交互选项 */}
                      {msg.quickOptions && msg.quickOptions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {msg.quickOptions.map((opt, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleQuickOptionClick(opt)}
                              className="px-2.5 py-1.5 rounded-md border border-[#e4e4e7] bg-white hover:bg-[#f1f5f9] hover:border-[#334155] text-xs text-[#334155] font-medium cursor-pointer transition-colors text-left"
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 底部交互式输入与日志上传栏 */}
            <div className="border-t border-[#e4e4e7] bg-white px-4 py-3 space-y-2.5 shrink-0">
              {/* 上下文感知的引导快捷栏 */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 text-[#52525b] flex-wrap">
                  <span className="font-semibold text-[#18181b]">
                    {activeSession.status === '已完成'
                      ? '可针对当前诊断报告继续追问细节'
                      : activeSession.status === '分析中'
                      ? activeSession.stageText
                      : !activeSession.uploadedLog
                      ? '引导第 1 步：请上传离线日志，或先输入故障现象'
                      : !activeSession.symptomDescription
                      ? '引导第 2 步：已载入日志，请描述具体故障现象'
                      : '信息已齐备：可点击右侧“启动诊断”或补充更多现场细节'}
                  </span>
                </div>

                {activeSession.status === '待输入' && activeSession.uploadedLog && (
                  <button
                    type="button"
                    onClick={() => handleTriggerDiagnosis(activeSession.id)}
                    className="px-3 py-1 rounded bg-[#334155] hover:bg-[#1e293b] text-white font-semibold text-xs cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>启动诊断</span>
                  </button>
                )}
              </div>

              {/* 文本输入 + 上传附件 + 发送按钮 */}
              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".log,.csv,.json,.zip,.bms_log,.can,.dat,.txt"
                  onChange={handleFileInputChange}
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={activeSession.status === '分析中'}
                  title="上传离线日志"
                  className="h-10 px-3 rounded-md border border-[#e4e4e7] bg-[#fafafa] hover:bg-[#f1f5f9] disabled:opacity-50 text-[#334155] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <Paperclip className="w-4 h-4" />
                  <span className="hidden sm:inline">上传日志</span>
                </button>

                <textarea
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  disabled={activeSession.status === '分析中'}
                  rows={2}
                  placeholder={
                    activeSession.status === '已完成'
                      ? '可继续追问本次诊断结论、排除逻辑或现场处置细节（Enter 发送）...'
                      : !activeSession.uploadedLog
                      ? '输入现场故障现象，或点击左侧“上传日志”/拖拽离线日志文件至此...'
                      : '请描述具体故障现象（如设备部位、温升/压降/告警表现等），Enter 发送...'
                  }
                  className="flex-1 px-3 py-2 text-xs bg-[#fafafa] border border-[#e4e4e7] rounded-md text-[#18181b] placeholder:text-[#a1a1aa] focus:bg-white focus:border-[#334155] focus:outline-none resize-none leading-relaxed"
                />

                <button
                  type="button"
                  onClick={() => handleSendMessage()}
                  disabled={activeSession.status === '分析中' || !composerText.trim()}
                  className="h-10 px-4 rounded-md bg-[#334155] hover:bg-[#1e293b] disabled:bg-[#cbd5e1] disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>发送</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* 标准化现网离线诊断报告全屏弹窗 */}
      {activeReportTask && (
        <AiDiagnosisReportModal
          task={activeReportTask}
          onClose={() => setActiveReportTask(null)}
          onConvertToTicket={(ticket) => {
            onConvertToTicket?.(ticket);
            setToastMessage('已由诊断报告一键带参派发消缺工单');
          }}
        />
      )}
    </div>
  );
};

// =========================================================================
// 标准化现网离线诊断报告模态组件 (Diagnosis Report Modal)
// =========================================================================

interface AiDiagnosisReportModalProps {
  task: DiagnosisTask;
  onClose: () => void;
  onConvertToTicket?: (ticket: any) => void;
}

export const AiDiagnosisReportModal: React.FC<AiDiagnosisReportModalProps> = ({
  task,
  onClose,
  onConvertToTicket
}) => {
  const [modalNotice, setModalNotice] = useState<string | null>(null);
  const report = buildDiagnosisReportContent(task);

  useEffect(() => {
    if (!modalNotice) return;
    const timer = window.setTimeout(() => setModalNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [modalNotice]);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
      <div className="bg-[#f6f7f9] rounded-xl shadow-2xl border border-[#e4e4e7] w-full max-w-[1080px] max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        {/* 模态顶部标题与关闭条 */}
        <div className="px-5 py-3 bg-white border-b border-[#e4e4e7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrainCircuit className="w-5 h-5 text-[#334155] shrink-0" />
            <span className="font-mono text-xs font-bold text-[#334155] bg-[#f1f3f5] px-2 py-0.5 rounded border border-[#e4e4e7] tabular-nums">
              RPT-{task.id}
            </span>
            <span className="text-sm font-bold text-[#18181b] truncate">
              现网离线诊断报告 · {task.stationName}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#52525b] hover:text-[#18181b] hover:bg-[#f1f3f5] rounded-md transition-colors cursor-pointer"
            title="关闭诊断报告"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 导出/打印提醒条 */}
        {modalNotice && (
          <div className="px-5 py-2 bg-[#f6ffed] border-b border-[#b7eb8f] text-xs text-[#166534] flex items-center justify-between shrink-0">
            <span className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-[#16a34a]" />
              {modalNotice}
            </span>
            <button
              type="button"
              onClick={() => setModalNotice(null)}
              className="text-[#16a34a] hover:underline cursor-pointer"
            >
              关闭
            </button>
          </div>
        )}

        {/* 报告滚动阅读区 */}
        <div className="flex-1 overflow-y-auto">
          <StructuredDiagnosisReportView
            taskInput={task}
            report={report}
            showExportActions={true}
            onNotify={(msg) => setModalNotice(msg)}
          />
        </div>

        {/* 报告底部操作栏 */}
        <div className="px-6 py-3.5 bg-white border-t border-[#e4e4e7] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#52525b] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#334155]" />
            <span>已关联根因定界证据链与现场处置策略，支持一键带参派发消缺工单</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#e4e4e7] bg-white hover:bg-[#f1f3f5] text-[#18181b] rounded-md text-xs font-semibold cursor-pointer transition-colors"
            >
              关闭报告
            </button>

            <button
              type="button"
              onClick={() => {
                onConvertToTicket?.({
                  title: `【AI诊断派工】${task.stationName} ${task.targetDevice} ${task.scenario}`,
                  stationName: task.stationName,
                  priority: task.riskScore >= 80 ? '高' : '中',
                  riskScore: task.riskScore,
                  description: report.rootCauseConclusion,
                  suggestedAction: report.remediation.suggestedTicketAction
                });
                onClose();
              }}
              className="px-5 py-2 bg-[#334155] hover:bg-[#1e293b] text-white rounded-md text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>一键带参派发 pcare 现场消缺工单</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
