import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  BrainCircuit,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  FileCode,
  History,
  Maximize2,
  MessageSquarePlus,
  Paperclip,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UploadCloud,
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
  deviceType?: string;
  componentModel?: string;
  alarmId?: string;
  metricSummary?: string;
  deviceState?: string;
  faultTime?: string;
}

export interface FaultProfile {
  deviceType: string;
  faultDevice: string;
  faultTime: string;
  componentModel: string;
  alarmId: string;
  deviceState: string;
  metricStatus: string;
  faultSymptom: string;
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
  sampleProfile: FaultProfile;
}

interface LogParseStep {
  id: string;
  label: string;
  action: string;
  status: 'pending' | 'running' | 'done';
  detail: string;
}

interface AgentStep {
  id: string;
  phase: string;
  actionLabel: string;
  status: 'pending' | 'running' | 'done';
  detail: string;
  finding?: string;
  timestamp?: string;
}

export type FeatureMode = 'knowledge_qa' | 'fault_diagnosis' | 'exploration';

interface FeatureModeMeta {
  id: FeatureMode;
  title: string;
  tagLabel: string;
  description: string;
  highlights: string[];
}

const FEATURE_MODE_OPTIONS: FeatureModeMeta[] = [
  {
    id: 'knowledge_qa',
    title: '知识问答',
    tagLabel: '默认',
    description: '能源知识问答、常见问题速查、常见操作指引、告警处置方案、参数配置说明',
    highlights: ['能源知识问答', '常见问题速查', '常见操作指引', '告警处置方案', '参数配置说明']
  },
  {
    id: 'fault_diagnosis',
    title: '故障诊断',
    tagLabel: '深度',
    description: '支持上传日志文件进行故障诊断、运维数据统计分析、数据挖掘与异常定位',
    highlights: ['上传日志文件故障诊断', '运维数据统计分析', '数据挖掘与异常定位']
  },
  {
    id: 'exploration',
    title: '探索模式',
    tagLabel: '探索',
    description: '进入 AI 工作台、通过对话框方式探索、交互式运维场景推演',
    highlights: ['进入 AI 工作台', '对话框方式探索', '交互式运维场景推演']
  }
];

function getFeatureModeLabel(mode: FeatureMode): string {
  return FEATURE_MODE_OPTIONS.find((m) => m.id === mode)?.title || '知识问答';
}

interface QuickActionOption {
  label: string;
  value: string;
  action: 'ask_followup' | 'trigger_diagnosis' | 'fill_composer' | 'ask_qa';
}

type WorkflowStage =
  | 'awaiting_upload'
  | 'parsing_log'
  | 'guiding_input'
  | 'collecting_slots'
  | 'diagnosing'
  | 'completed';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  timestamp: string;
  content: string;
  attachment?: LogAttachment;
  kind?:
    | 'mode_intro'
    | 'qa_answer'
    | 'exploration_notice'
    | 'greeting'
    | 'log_parse_progress'
    | 'symptom_prompt'
    | 'fault_guide'
    | 'agent_progress'
    | 'result'
    | 'followup_answer'
    | 'text';
  showUploadDropzone?: boolean;
  showFaultCollector?: boolean;
  extractedSlotLabels?: string[];
  quickOptions?: QuickActionOption[];
  pipelineTaskId?: string;
  resultTaskId?: string;
}

interface DiagnosisSession {
  id: string;
  title: string;
  featureMode: FeatureMode;
  stationName: string;
  targetDevice: string;
  scenario: string;
  model: string;
  status: '对话中' | '待输入' | '分析中' | '已完成' | '已失败';
  workflowStage: WorkflowStage;
  logParseProgress: number;
  logParseSteps: LogParseStep[];
  progress: number;
  stageText: string;
  confidence: number;
  riskScore: number;
  rootCause: string;
  createdAt: string;
  duration: string;
  uploadedLog?: LogAttachment;
  faultProfile: FaultProfile;
  agentSteps: AgentStep[];
  hasReport: boolean;
  messages: ChatMessage[];
}

const EMPTY_FAULT_PROFILE: FaultProfile = {
  deviceType: '',
  faultDevice: '',
  faultTime: '',
  componentModel: '',
  alarmId: '',
  deviceState: '',
  metricStatus: '',
  faultSymptom: ''
};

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
    sampleProfile: {
      deviceType: '储能变流器 (PCS)',
      faultDevice: 'PCS 控制器阵列 (1#~30# PCS)',
      faultTime: '2026-08-25 22:14:23',
      componentModel: 'PCS 控制器 V200R024C10SPC100',
      alarmId: 'ALM-PCS-OV-108',
      metricStatus: '交流电压峰值 >115%pu，无功比例增益 Kp=8/10，CPU 占用 78%',
      deviceState: '夜间弱网无功调压工况（低负荷并网）',
      faultSymptom: '夜间低负荷弱电网无功电压调节期间，PCS 无功调节发生周期性超调摆动，触发交流过压保护跳闸。'
    }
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
    sampleProfile: {
      deviceType: '电池簇与模组 (BMS/Rack)',
      faultDevice: '02#舱 - Rack 04 - 03#电池插箱',
      faultTime: '2026-08-25 09:18:00',
      componentModel: 'LFP-280Ah 模组 / BMU-V3.2',
      alarmId: 'ALM-BMS-TD-204',
      metricStatus: '极柱最高温 43.6℃，同簇温差 ΔT=9.4℃，IR 压降偏移 68mV',
      deviceState: '0.5C（150A）大电流持续放电工况',
      faultSymptom: '0.5C（150A）大电流放电 25 分钟后，03#模组正极柱局部温升斜率达 0.38℃/min，末端压降偏大。'
    }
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
    sampleProfile: {
      deviceType: '电池簇与模组 (BMS/Rack)',
      faultDevice: '02#舱 - 05#电池簇 - Cell#16',
      faultTime: '2026-08-25 03:30:00 ~ 09:00:00',
      componentModel: 'LFP-314Ah 电芯 / BMU-V300R023C10',
      alarmId: 'ALM-CELL-MS-316',
      metricStatus: '9h 静置压降 25.2mV（K=2.80mV/h），簇内压差 68mV，库仑效率 96.4%',
      deviceState: '满充后零电流停簇静置监测工况',
      faultSymptom: '电池簇进入零电流静置期后，Cell#16 开路电压持续线性跌落，自放电速率为同簇中位数 9.3 倍。'
    }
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
    sampleProfile: {
      deviceType: '储能变流器 (PCS)',
      faultDevice: 'PCS-01 储能变流器机柜',
      faultTime: '2026-08-24 15:52:10',
      componentModel: '1725kW 集中式 PCS-01 / LCL 滤波模组',
      alarmId: 'ALM-IGBT-OT-509',
      metricStatus: '网侧 THDu=4.8%（逼近 5% 限值），B 相 IGBT 壳温 79.4℃（温偏 +11.2℃）',
      deviceState: '满功率调峰连续放电运行工况',
      faultSymptom: '满功率调峰期间开关次谐波显著抬升，同步伴随 B 相 IGBT 散热器温升偏高触发降额。'
    }
  }
];

interface GuidedFieldMeta {
  label: string;
  required: boolean;
  placeholder: string;
  options: string[];
}

const GUIDED_FIELD_OPTIONS: Record<keyof FaultProfile, GuidedFieldMeta> = {
  deviceType: {
    label: '设备类型',
    required: true,
    placeholder: '如：储能变流器 (PCS) / 电池簇与模组',
    options: ['储能变流器 (PCS)', '电池簇与模组 (BMS/Rack)', '直流汇流柜与高压箱', '液冷热管理机组 (Chiller)']
  },
  faultDevice: {
    label: '故障设备',
    required: true,
    placeholder: '如：02#舱 - Rack 04 - 03#电池插箱 / PCS-01 变流器',
    options: [
      'PCS 控制器阵列 (1#~30# PCS)',
      '02#舱 - Rack 04 - 03#电池插箱',
      '02#舱 - 05#电池簇 - Cell#16',
      'PCS-01 储能变流器机柜',
      '01#舱直流汇流柜与高压箱'
    ]
  },
  faultTime: {
    label: '故障发生时间',
    required: false,
    placeholder: '如：2026-08-25 22:14:23 / 夜间低负荷时段',
    options: [
      '2026-08-25 22:14:23 (夜间弱网调压时段)',
      '2026-08-25 09:18:00 (0.5C 放电时段)',
      '2026-08-25 03:30:00 (凌晨静置监测期)',
      '2026-08-24 15:52:10 (午后满功率调峰时段)'
    ]
  },
  componentModel: {
    label: '组件型号 / 版本',
    required: false,
    placeholder: '如：PCS 控制器 V200R024C10SPC100',
    options: [
      'PCS 控制器 V200R024C10SPC100',
      'LFP-280Ah 模组 / BMU-V3.2',
      '1725kW 集中式 PCS / LCL 滤波模组',
      '1500V 绝缘监测单元 IMD-M200'
    ]
  },
  alarmId: {
    label: '告警 ID',
    required: false,
    placeholder: '如：ALM-PCS-OV-108',
    options: [
      'ALM-PCS-OV-108 (交流过压跳闸)',
      'ALM-BMS-TD-204 (极柱温差一级预警)',
      'ALM-CELL-MS-316 (微短路自放电预警)',
      'ALM-IGBT-OT-509 (IGBT 过温降额)',
      'ALM-IMD-LOW-402 (直流绝缘低阻告警)'
    ]
  },
  deviceState: {
    label: '故障发生时设备状态',
    required: false,
    placeholder: '如：夜间弱网无功调压并网中 / 0.5C 大电流放电工况',
    options: [
      '夜间弱网无功调压工况（低负荷并网）',
      '0.5C 大电流持续放电运行中',
      '满功率调峰连续运行工况',
      '零电流静置监测状态',
      '过压/过温保护动作前带载运行中'
    ]
  },
  metricStatus: {
    label: '关键指标情况',
    required: false,
    placeholder: '如：交流电压 >115%pu / 极柱温度 43.6℃ (ΔT=9.4℃)',
    options: [
      '交流电压峰值 >115%pu，无功增益 Kp=8/10',
      '极柱温度 43.6℃，温差 ΔT=9.4℃，IR 压降 68mV',
      '静置 9h 压降 25.2mV（K=2.8mV/h）',
      '网侧 THDu=4.8%，IGBT 温偏 +11.2℃',
      '正极对地绝缘阻抗骤降至 45kΩ'
    ]
  },
  faultSymptom: {
    label: '故障现象描述',
    required: true,
    placeholder: '描述发生工况、时段、异常表征及持续情况...',
    options: [
      '夜间弱电网无功调节期间发生超调振荡并触发过压保护跳闸',
      '0.5C 大电流放电时模组极柱温升迅速偏高并伴随压降增大',
      '静置期间单体开路电压持续线性跌落、簇内压差拉大',
      '高功率并网时网侧谐波逼近限值且功率模块过温降额'
    ]
  }
};

const REQUIRED_FIELD_KEYS: Array<keyof FaultProfile> = (
  Object.keys(GUIDED_FIELD_OPTIONS) as Array<keyof FaultProfile>
).filter((k) => GUIDED_FIELD_OPTIONS[k].required);

const OPTIONAL_FIELD_KEYS: Array<keyof FaultProfile> = (
  Object.keys(GUIDED_FIELD_OPTIONS) as Array<keyof FaultProfile>
).filter((k) => !GUIDED_FIELD_OPTIONS[k].required);

const TOTAL_GUIDED_FIELDS = Object.keys(GUIDED_FIELD_OPTIONS).length;

function nowTimeStr(): string {
  return new Date().toTimeString().slice(0, 8);
}

function nowDateTimeStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function countFilledFields(profile: FaultProfile): number {
  return (Object.keys(profile) as Array<keyof FaultProfile>).filter((k) => profile[k].trim().length > 0).length;
}

function getMissingRequiredLabels(profile: FaultProfile): string[] {
  return REQUIRED_FIELD_KEYS.filter((k) => !profile[k].trim()).map((k) => GUIDED_FIELD_OPTIONS[k].label);
}

function getMissingOptionalLabels(profile: FaultProfile): string[] {
  return OPTIONAL_FIELD_KEYS.filter((k) => !profile[k].trim()).map((k) => GUIDED_FIELD_OPTIONS[k].label);
}

function countFilledRequired(profile: FaultProfile): number {
  return REQUIRED_FIELD_KEYS.filter((k) => profile[k].trim().length > 0).length;
}

function countFilledOptional(profile: FaultProfile): number {
  return OPTIONAL_FIELD_KEYS.filter((k) => profile[k].trim().length > 0).length;
}

// 从用户自然语言输入中智能提取结构化故障槽位（返回最新 profile 及本轮新提取的槽位名称）
function extractFaultProfileFromText(
  text: string,
  current: FaultProfile
): { nextProfile: FaultProfile; extractedLabels: string[] } {
  const next: FaultProfile = { ...current };
  const extractedLabels: string[] = [];
  const lower = text.toLowerCase();

  // 1. 设备类型识别（必填）
  if (!next.deviceType) {
    if (lower.includes('pcs') || lower.includes('变流器') || lower.includes('控制器')) {
      next.deviceType = '储能变流器 (PCS)';
    } else if (lower.includes('电池') || lower.includes('模组') || lower.includes('电芯') || lower.includes('bms') || lower.includes('簇')) {
      next.deviceType = '电池簇与模组 (BMS/Rack)';
    } else if (lower.includes('绝缘') || lower.includes('汇流') || lower.includes('高压箱') || lower.includes('直流母线')) {
      next.deviceType = '直流汇流柜与高压箱';
    } else if (lower.includes('液冷') || lower.includes('chiller') || lower.includes('冷却')) {
      next.deviceType = '液冷热管理机组 (Chiller)';
    }
    if (next.deviceType) extractedLabels.push(GUIDED_FIELD_OPTIONS.deviceType.label);
  }

  // 2. 故障设备提取（必填）
  if (!next.faultDevice) {
    const devMatch = text.match(
      /((?:\d+#?舱[-\s]*)?(?:Rack\s*\d+(?:\s*[-#]\s*\d+#?(?:电池)?[插箱模组]+)?|PCS[-#\s]?\d+(?:\s*储能?变流器机柜)?|Cell#?\d+|\d+#?(?:电池)?[簇模插箱]+|PCS\s*控制器阵列(?:\([^)]+\))?|直流汇流柜))/i
    );
    if (devMatch) {
      next.faultDevice = devMatch[1].trim();
      extractedLabels.push(GUIDED_FIELD_OPTIONS.faultDevice.label);
    }
  }

  // 3. 故障发生时间提取（选填）
  if (!next.faultTime) {
    const fullTimeMatch = text.match(/\d{4}[-/年]\d{1,2}[-/月]\d{1,2}[日\sT]+\d{1,2}:\d{2}(?::\d{2})?/);
    const shortTimeMatch = text.match(/(?:昨晚|夜间|凌晨|上午|下午|中午)?\s*\d{1,2}:\d{2}(?::\d{2})?/);
    if (fullTimeMatch) {
      next.faultTime = fullTimeMatch[0].trim();
    } else if (shortTimeMatch && shortTimeMatch[0].trim().length >= 4) {
      next.faultTime = shortTimeMatch[0].trim();
    } else if (lower.includes('夜间') || lower.includes('凌晨') || lower.includes('静置期') || lower.includes('调峰')) {
      if (lower.includes('夜间')) next.faultTime = '夜间低负荷调压时段';
      else if (lower.includes('凌晨') || lower.includes('静置期')) next.faultTime = '凌晨静置监测时段';
      else if (lower.includes('调峰')) next.faultTime = '午后高功率调峰时段';
    }
    if (next.faultTime) extractedLabels.push(GUIDED_FIELD_OPTIONS.faultTime.label);
  }

  // 4. 组件型号提取（选填）
  if (!next.componentModel) {
    const verMatch = text.match(/V\d+R\d+C\d+(?:SPC\d+)?/i);
    if (verMatch) {
      next.componentModel = `控制器 ${verMatch[0].toUpperCase()}`;
    } else if (lower.includes('igbt') || lower.includes('滤波')) {
      next.componentModel = '1725kW 集中式 PCS / LCL 滤波模组';
    } else if (lower.includes('280ah') || lower.includes('314ah') || lower.includes('bmu')) {
      next.componentModel = 'LFP-280Ah 模组 / BMU-V3.2';
    }
    if (next.componentModel) extractedLabels.push(GUIDED_FIELD_OPTIONS.componentModel.label);
  }

  // 5. 告警 ID 提取（选填）
  if (!next.alarmId) {
    const alarmMatch = text.match(/(?:ALM|ALARM|ERR|WARN)[-_A-Z0-9]{3,}/i);
    if (alarmMatch) {
      next.alarmId = alarmMatch[0].toUpperCase();
      extractedLabels.push(GUIDED_FIELD_OPTIONS.alarmId.label);
    }
  }

  // 6. 故障发生时设备状态提取（选填）
  if (!next.deviceState) {
    if (lower.includes('弱网') || lower.includes('无功调压') || lower.includes('调压期间')) {
      next.deviceState = '夜间弱网无功调压工况（低负荷并网）';
    } else if (lower.includes('0.5c') || lower.includes('大电流放电')) {
      next.deviceState = '0.5C 大电流持续放电运行中';
    } else if (lower.includes('满功率') || lower.includes('调峰')) {
      next.deviceState = '满功率调峰连续运行工况';
    } else if (lower.includes('静置') || lower.includes('零电流')) {
      next.deviceState = '零电流静置监测状态';
    } else if (lower.includes('带载') || lower.includes('并网运行')) {
      next.deviceState = '过压/过温保护动作前带载运行中';
    }
    if (next.deviceState) extractedLabels.push(GUIDED_FIELD_OPTIONS.deviceState.label);
  }

  // 7. 关键指标提取（选填）
  if (!next.metricStatus) {
    const metricMatch = text.match(/(\d+(?:\.\d+)?\s*(?:℃|°C|mV|kΩ|MΩ|MPa|%|pu|N·m|A|mV\/h))/gi);
    if (metricMatch && metricMatch.length > 0) {
      next.metricStatus = `实测相关指标：${metricMatch.slice(0, 4).join('、')}`;
      extractedLabels.push(GUIDED_FIELD_OPTIONS.metricStatus.label);
    }
  }

  // 8. 故障现象补充（必填）
  if (text.trim().length >= 4) {
    const trimmed = text.trim();
    const hadSymptom = Boolean(next.faultSymptom.trim());
    next.faultSymptom = hadSymptom
      ? next.faultSymptom.includes(trimmed)
        ? next.faultSymptom
        : `${next.faultSymptom}；${trimmed}`
      : trimmed;
    if (!hadSymptom) {
      extractedLabels.push(GUIDED_FIELD_OPTIONS.faultSymptom.label);
    }
  }

  return { nextProfile: next, extractedLabels };
}

function inferDiagnosisOutcome(
  log: LogAttachment | undefined,
  profile: FaultProfile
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
  const combined = `${log?.name || ''} ${log?.stationHint || ''} ${log?.deviceHint || ''} ${log?.scenarioHint || ''} ${profile.faultDevice} ${profile.deviceType} ${profile.componentModel} ${profile.alarmId} ${profile.metricStatus} ${profile.deviceState} ${profile.faultSymptom}`.toLowerCase();

  if (combined.includes('无功') || combined.includes('过压') || combined.includes('跳闸') || combined.includes('200mwh') || combined.includes('alm-pcs-ov')) {
    return {
      title: `${log?.stationHint || '某 200MWh 储能局点'} 夜间无功电压调节超调跳闸诊断`,
      stationName: log?.stationHint || '某 200MWh 储能示范站',
      targetDevice: profile.faultDevice || log?.deviceHint || `${profile.deviceType || 'PCS 控制器'} (${profile.componentModel || 'V200R024C10SPC100'})`,
      scenario: '弱电网无功电压调节超调与过压跳闸分析',
      model: '电力电子高频开关与无功环路稳定性仿真引擎 V3.1',
      rootCause:
        'PCS 控制器 V200R024C10SPC100 夜间弱电网无功增益 Kp=8/10 偏高且阻尼不足，引起无功摆动并抬升交流电压 >115% 导致部分 PCS 过压跳闸',
      confidence: 96.8,
      riskScore: 95
    };
  }

  if (combined.includes('微短路') || combined.includes('自放电') || combined.includes('静置') || combined.includes('cell#16') || combined.includes('alm-cell-ms')) {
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

  if (combined.includes('谐波') || combined.includes('igbt') || combined.includes('电容') || combined.includes('thdu') || combined.includes('alm-igbt-ot')) {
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

  if (combined.includes('绝缘') || combined.includes('对地') || combined.includes('漏电') || combined.includes('高湿') || combined.includes('alm-imd-low')) {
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

  if (combined.includes('soc') || combined.includes('一致性') || combined.includes('soh') || combined.includes('容量') || combined.includes('不均衡')) {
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

  if (combined.includes('液冷') || combined.includes('压力') || combined.includes('渗漏') || combined.includes('chiller')) {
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
    title: `${log?.stationHint || '南通如东站'} ${profile.faultDevice || log?.deviceHint || '02#舱-03模组'} 温升与接触内阻诊断`,
    stationName: log?.stationHint || '南通如东 50MW/100MWh 储能电站',
    targetDevice: profile.faultDevice || log?.deviceHint || '02#舱 - Rack 04 - 03#电池插箱',
    scenario: '极柱过热与接触内阻劣变分析',
    model: '电化学机理与多物理场大模型混合分析引擎 V4.2',
    rootCause:
      '03#模组正极端子螺栓力矩松动（实测 4.2N·m），大电流放电接触电阻突增至 0.85mΩ 导致局部焦耳热（ΔT=9.4℃）',
    confidence: 97.8,
    riskScore: 92
  };
}

function buildKnowledgeQaReply(question: string): {
  answer: string;
  followups: QuickActionOption[];
} {
  const q = question.toLowerCase();

  // 1. 告警处置方案（过压跳闸 / PCS 告警）
  if (q.includes('alm-pcs') || q.includes('过压') || q.includes('无功') || q.includes('跳闸')) {
    return {
      answer:
        '【告警处置方案 · PCS 交流过压 / 弱网无功振荡（ALM-PCS-OV-108 / ALM-PCS-1042）】\n\n' +
        '1. 常见诱因：夜间低负荷或低短路比（SCR 偏低）弱电网工况下，若无功比例增益 Kp 档位偏高（如 8/10）且阻尼补偿不足，无功调节闭环易产生超调摆动，抬升并网点交流电压至 >115%pu 触发过压保护。\n' +
        '2. 应急处置步骤：\n' +
        '   • 临时降额与参数稳健化：调压前将无功比例增益 Kp 下调至 5/10，或临时切换至固定无功/限幅模式；\n' +
        '   • 分批复归并网：确认交流母线电压回落至稳态合格区间后清除过压告警，分批合闸并网（避免一次性批量投入冲击母线）；\n' +
        '   • 固件闭环：检查 PCS 控制器版本是否为 V200R024C10SPC100，计划窗口升级至修复版本 V200R024C10SPC120。\n' +
        '3. 如需结合现场录波定位具体跳闸台位与波形原因，可切换至「故障诊断」模式上传录波包。',
      followups: [
        { label: '参数说明：无功比例增益 Kp 与弱网阻尼建议值', value: 'PCS 弱网工况下的无功比例增益 Kp 与阻尼补偿参数配置标准是什么？', action: 'ask_qa' },
        { label: '告警处置：IGBT 过温与谐波畸变 ALM-IGBT-OT-509', value: 'ALM-IGBT-OT-509 IGBT 过温降额告警如何排查和处置？', action: 'ask_qa' }
      ]
    };
  }

  // 2. 告警处置方案（IGBT / 谐波）
  if (q.includes('igbt') || q.includes('谐波') || q.includes('thdu') || q.includes('509')) {
    return {
      answer:
        '【告警处置方案 · 网侧谐波与 IGBT 过温降额（ALM-IGBT-OT-509 / ALM-PCS-2204）】\n\n' +
        '1. 常见特征：满功率调峰期间网侧电压谐波畸变率 THDu 升至 4.5%~4.8%（逼近国标 5.0% 限值），单相 IGBT 散热器温升偏高（ΔT > 10℃）并触发 75% 限功率保护。\n' +
        '2. 排查与处置流程：\n' +
        '   • 区分电网背景谐波：比对同母线其他出线单元 THDu（若背景 ≤2.0%，则锁定为本机 LCL 滤波回路衰减）；\n' +
        '   • 临时限功率运行：先将功率上限限制在 70% Pn 以内，控制 IGBT 结温安全裕度；\n' +
        '   • 停机维保：断开交直流开关并充分放电至 <36V 后，用 LCR 电桥检测 C3/C4 滤波电容容值，成组更换衰减 >15% 的电容并清理风道、重涂导热硅脂。',
      followups: [
        { label: '参数说明：THDu 稳健基线与 IGBT 温升标准', value: '储能系统关键保护参数与稳健基线配置有哪些？', action: 'ask_qa' },
        { label: '告警处置：直流绝缘阻抗低阻告警 ALM-IMD-LOW-402', value: '直流母线绝缘阻抗下降（ALM-IMD-LOW-402）如何分段摇测排查？', action: 'ask_qa' }
      ]
    };
  }

  // 3. 绝缘阻抗 / 漏电排查
  if (q.includes('绝缘') || q.includes('摇测') || q.includes('imd') || q.includes('凝露') || q.includes('402')) {
    return {
      answer:
        '【告警处置与操作指引 · 直流绝缘阻抗骤降（ALM-IMD-LOW-402 / ALM-IMD-1805）】\n\n' +
        '1. 判定基线：直流对地绝缘稳健基线为 ≥500 kΩ，保护告警红线为 50 kΩ；高湿时段（RH ≥ 85%）单极阻抗骤降多与穿舱密封凝露沿面漏电有关。\n' +
        '2. 分段摇测操作指引：\n' +
        '   • 立即闭锁并网指令，开启电池舱除湿机与空调强制除湿；\n' +
        '   • 断开直流总断路器后逐簇分断，使用 1000V 绝缘兆欧表分段摇测定位低绝缘支路；\n' +
        '   • 清理烘干受潮穿舱端子与密封胶圈并重施防潮绝缘密封胶泥，确认 R60 ≥ 20 MΩ 后方可恢复送电。',
      followups: [
        { label: '常见问题：如何区分极柱发热与电芯微短路？', value: '极柱过热发热和电芯内部微短路在特征上有什么区别？', action: 'ask_qa' },
        { label: '操作指引：液冷管路补液与保压检漏步骤', value: '液冷系统稳态压力下降时如何执行补液与保压检漏？', action: 'ask_qa' }
      ]
    };
  }

  // 4. 电芯微短路 / K值 / 自放电
  if (q.includes('微短路') || q.includes('k值') || q.includes('k 值') || q.includes('自放电') || q.includes('316')) {
    return {
      answer:
        '【能源知识与快速排查 · 电芯微短路与静置自放电 K 值判定】\n\n' +
        '1. 机理定义：K 值指电芯在零电流静置状态下的单位时间开路电压降（mV/h）。正常磷酸铁锂电芯静置 K 值基线为 ≤0.30 mV/h。\n' +
        '2. 典型异常特征：\n' +
        '   • 单体静置压降斜率显著高于同簇中位数（如达 2.5~3.0 mV/h，超标 8~10 倍），且曲线平滑线性跌落（排除采样插针虚接毛刺）；\n' +
        '   • 伴随整簇充放电库仑效率偏低（如 <97.5%）与簇内压差持续拉大。\n' +
        '3. 处置指引（ALM-CELL-MS-316）：立即将所在电池簇限流至 0.2C 以内并避免满充，现场用毫欧内阻仪与 24h 静置压降复测确认后，停簇更换同批次备用模组并主动均衡至压差 ≤15mV。',
      followups: [
        { label: '操作指引：SOC 离散与 0.1C 满充主动均衡流程', value: '电池簇 SOC 一致性离散时如何执行 0.1C 满充主动均衡校准？', action: 'ask_qa' },
        { label: '常见问题：极柱发热与力矩松动如何排查？', value: '模组极柱温度偏高、温差 ΔT 扩大怎么处理？', action: 'ask_qa' }
      ]
    };
  }

  // 5. SOC 校准与主动均衡操作指引
  if (q.includes('soc') || q.includes('均衡') || q.includes('校准') || q.includes('容量') || q.includes('浅充浅放')) {
    return {
      answer:
        '【常见操作指引 · 电池簇 SOC 一致性校准与 0.1C 满充均衡 SOP】\n\n' +
        '1. 触发条件：长期 20%~80% 浅充浅放（超过 30 天未满充）导致磷酸铁锂平坦 OCV 平台区安时积分漂移、满充末端压差 ΔV > 40mV 或有效可用容量缩水。\n' +
        '2. 标准操作步骤：\n' +
        '   • 阶段一（慢充触顶）：在夜间谷电时段下发 0.1C 小电流慢充至 100% 满电态（若个别单体逼近 3.65V 保护可降流至 0.05C）；\n' +
        '   • 阶段二（静置均衡）：满充后保持静置 2 小时，触发 BMS 均衡电路消除末端极化差异（超差 >25mV 可辅以 10A 便携式主动均衡仪单点补电）；\n' +
        '   • 阶段三（完整校准）：执行 1 次 0.2C 完整标准放电以校准安时积分基准，并在 EMS 固化“每 30 天自动满充校准 1 次”策略，验收标准为末端压差收敛至 ≤20mV。',
      followups: [
        { label: '参数说明：储能站关键保护与基线参数汇总', value: '储能系统关键保护参数与稳健基线配置有哪些？', action: 'ask_qa' },
        { label: '告警处置：ALM-PCS-OV-108 过压跳闸如何处理？', value: 'ALM-PCS-OV-108 PCS 交流过压保护跳闸如何处置？', action: 'ask_qa' }
      ]
    };
  }

  // 6. 极柱过热 / 紧固力矩 / 接触内阻
  if (q.includes('极柱') || q.includes('发热') || q.includes('温差') || q.includes('力矩') || q.includes('内阻') || q.includes('204')) {
    return {
      answer:
        '【常见问题速查与处置 · 模组极柱过热与接触内阻劣变（ALM-BMS-TD-204）】\n\n' +
        '1. 故障机理：直流一次侧端子螺栓紧固力矩衰减（如跌至 4.2 N·m，标准基线 8.0±0.5 N·m）或铜排氧化，使接触电阻由 ≤0.12 mΩ 升至 0.85 mΩ 以上。大电流放电时由焦耳热 Q=I²Rt 引发极柱温升（ΔT > 8℃）及额外欧姆压降（ΔV > 50mV）。\n' +
        '2. 区分微短路要点：极柱故障的静置自放电 K 值正常（≤0.30 mV/h），且发热高度集中在大电流充放电期间。\n' +
        '3. 现场消缺操作指引：\n' +
        '   • 临时限制所在簇电流 ≤0.25C（焦耳热可下降 75%）；\n' +
        '   • 断开直流断路器并验电挂牌后，打磨清理铜排氧化层并涂抹薄层导电防氧化膏；\n' +
        '   • 使用已校准数显绝缘扭力扳手按 8.0±0.5 N·m 对角复紧，恢复送电 0.2C 试放电 15 分钟验证 ΔT ≤ 2.5℃。',
      followups: [
        { label: '操作指引：液冷管路微渗漏如何补液保压？', value: '液冷系统稳态压力下降时如何执行补液与保压检漏？', action: 'ask_qa' },
        { label: '参数说明：查看全站核心基线阈值对照表', value: '储能系统关键保护参数与稳健基线配置有哪些？', action: 'ask_qa' }
      ]
    };
  }

  // 7. 液冷系统操作指引
  if (q.includes('液冷') || q.includes('压力') || q.includes('补液') || q.includes('chiller') || q.includes('渗漏')) {
    return {
      answer:
        '【常见操作指引 · 液冷热管理系统压力衰减排查与保压检漏】\n\n' +
        '1. 基线标准：液冷闭式循环额定稳态压力为 0.24~0.28 MPa，低压预警/停机阈值 0.18 MPa；膨胀水箱液位应保持在 50%~80%。\n' +
        '2. 现场处置步骤：\n' +
        '   • 避免连续 1C 满功率运行，实时监视出液温度与温差变化；\n' +
        '   • 沿插箱快插母头、二次侧汇流歧管逐一擦拭检漏，更换老化破损的密封 O 型圈；\n' +
        '   • 补充同型号低电导率（≤5 μS/cm）50% 乙二醇冷却液至 70% 视窗刻度（严禁混加自来水），开启自动排气后执行 0.35 MPa 静态保压 30 分钟（压降 ≤0.005 MPa 为合格）。',
      followups: [
        { label: '告警处置：直流绝缘阻抗低阻排查指引', value: '直流母线绝缘阻抗下降（ALM-IMD-LOW-402）如何分段摇测排查？', action: 'ask_qa' },
        { label: '参数说明：储能核心阈值与基线参数表', value: '储能系统关键保护参数与稳健基线配置有哪些？', action: 'ask_qa' }
      ]
    };
  }

  // 8. 参数配置说明汇总
  if (q.includes('参数') || q.includes('配置') || q.includes('基线') || q.includes('阈值') || q.includes('标准')) {
    return {
      answer:
        '【参数配置说明 · 储能电站关键运行与保护基线汇总】\n\n' +
        '• PCS 无功比例增益 Kp：稳健推荐值 5/10（弱网场景需同步启用阻抗适配阻尼补偿；≥8/10 易触发无功超调）；\n' +
        '• 交流并网过压保护 / 谐波限值：过压动作阈值 115%pu；网侧 THDu 稳健基线 ≤3.0%（国标上限 5.0%）；\n' +
        '• 电池模组端子紧固力矩：8.0 ± 0.5 N·m；正常直流接触内阻 DCR ≤0.12 mΩ；极柱温差预警线 ΔT ≤3.0℃；\n' +
        '• 电芯自放电率与一致性：静置 K 值 ≤0.30 mV/h；满充末端压差 ≤20 mV；定期满充校准周期每 30 天 1 次；\n' +
        '• 高压直流绝缘阻抗：稳健基线 ≥500 kΩ，安全告警线 50 kΩ，离线摇测复电标准 R60 ≥20 MΩ；\n' +
        '• 液冷回路保压参数：稳态压力 0.24~0.28 MPa（低压线 0.18 MPa），静态检漏保压 0.35 MPa / 30 min 压降 ≤0.005 MPa。',
      followups: [
        { label: '告警处置：PCS 过压跳闸 ALM-PCS-OV-108', value: 'ALM-PCS-OV-108 PCS 交流过压保护跳闸如何处置？', action: 'ask_qa' },
        { label: '能源知识：什么是电芯微短路 K 值？', value: '电芯微短路 K 值是如何计算和判定的？', action: 'ask_qa' }
      ]
    };
  }

  // 9. 默认通用能源与运维知识引导回复
  return {
    answer:
      `收到您的问题：「${question.trim()}」。\n\n` +
      '当前处于【知识问答】模式，我可以为您提供以下 5 类储能与运维专业解答：\n' +
      '1. 能源知识问答：如电芯静置自放电 K 值机理、LFP 平坦 OCV 平台漂移、弱电网 SCR 与无功震荡原理；\n' +
      '2. 常见问题速查：如模组极柱发热与微短路甄别、SOC 容量跳水原因、IGBT 热阻劣变特征；\n' +
      '3. 常见操作指引：如 0.1C 满充主动均衡 SOP、1000V 分段摇测规程、液冷补液与 0.35MPa 保压测试；\n' +
      '4. 告警处置方案：输入告警 ID（如 ALM-PCS-OV-108、ALM-BMS-TD-204、ALM-CELL-MS-316）即可获取三步处置预案；\n' +
      '5. 参数配置说明：查看 PCS 无功增益 Kp、紧固力矩、绝缘阻值、THDu 等现网稳健基线。\n\n' +
      '您可以直接点击下方常见话题，或输入具体告警 ID / 设备参数继续提问；若需结合离线录波文件做深度定位，可随时切换至「故障诊断」模式。',
    followups: [
      { label: '告警处置：ALM-PCS-OV-108 过压跳闸', value: 'ALM-PCS-OV-108 PCS 交流过压保护跳闸如何处置？', action: 'ask_qa' },
      { label: '操作指引：0.1C 满充主动均衡步骤', value: '电池簇 SOC 一致性离散时如何执行 0.1C 满充主动均衡校准？', action: 'ask_qa' },
      { label: '参数配置：全站核心稳健基线对照', value: '储能系统关键保护参数与稳健基线配置有哪些？', action: 'ask_qa' },
      { label: '常见问题：极柱发热与力矩松动排查', value: '模组极柱温度偏高、温差 ΔT 扩大怎么处理？', action: 'ask_qa' }
    ]
  };
}

function sessionToTask(s: DiagnosisSession): DiagnosisTask {
  return {
    id: s.id,
    name: s.title,
    stationName: s.stationName,
    targetDevice: s.faultProfile.faultDevice || s.targetDevice,
    scenario: s.scenario,
    model: s.model,
    status: s.status === '待输入' || s.status === '对话中' ? '分析中' : s.status,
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
    symptomDetail: s.faultProfile.faultSymptom,
    deviceType: s.faultProfile.deviceType,
    componentModel: s.faultProfile.componentModel,
    alarmId: s.faultProfile.alarmId,
    metricSummary: s.faultProfile.metricStatus,
    deviceState: s.faultProfile.deviceState,
    faultTime: s.faultProfile.faultTime
  };
}

interface SimilarCaseItem {
  id: string;
  title: string;
  stationName: string;
  targetDevice: string;
  occurredAt: string;
  similarity: number;
  matchedFeatures: string[];
  rootCauseSummary: string;
  resolutionEffect: string;
  taskSnapshot: DiagnosisTask;
}

function buildSimilarCases(task: DiagnosisTask): SimilarCaseItem[] {
  const combined = `${task.name} ${task.scenario} ${task.rootCause} ${task.targetDevice} ${task.deviceType || ''} ${task.alarmId || ''} ${task.symptomDetail || ''}`.toLowerCase();

  let candidates: SimilarCaseItem[] = [];

  if (combined.includes('无功') || combined.includes('过压') || combined.includes('跳闸') || combined.includes('200mwh') || combined.includes('alm-pcs-ov')) {
    candidates = [
      {
        id: 'CASE-2025-1108',
        title: '西北某 150MWh 共享储能站夜间弱电网无功调节振荡过压跳闸',
        stationName: '宁夏吴忠 75MW/150MWh 共享储能站',
        targetDevice: 'PCS 控制器阵列 (1#~24# PCS)',
        occurredAt: '2025-11-08 23:06:14',
        similarity: 94.6,
        matchedFeatures: ['设备类型一致 (PCS)', '弱电网无功增益 Kp 偏高', '交流过压 >115% 跳闸波形同源'],
        rootCauseSummary: 'V200R024C10SPC100 版本在弱网高阻抗馈线工况下无功比例增益 Kp=8 阻尼不足，引发 Q/V 闭环超调摆动触发 AC 过压保护。',
        resolutionEffect: '下调 Kp 至 5/10 并升级 SPC120 修复版后，连续运行 210 天无夜间无功振荡跳闸。',
        taskSnapshot: {
          id: 'CASE-2025-1108',
          name: '宁夏吴忠 150MWh 站夜间弱电网无功调节振荡跳闸',
          stationName: '宁夏吴忠 75MW/150MWh 共享储能站',
          targetDevice: 'PCS 控制器阵列 (1#~24# PCS)',
          scenario: '弱电网无功电压调节超调与过压跳闸分析',
          model: '电力电子高频开关与无功环路稳定性仿真引擎 V3.1',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 96.4,
          riskScore: 94,
          rootCause: 'PCS 控制器 V200R024C10SPC100 无功增益 Kp=8 偏高，弱电网下引发无功摆动抬升电压过压跳闸。',
          createdAt: '2025-11-08 23:12:00',
          duration: '1.5 秒',
          logFileName: '吴忠储能站_夜间弱网无功跳闸录波.zip',
          logFileSize: '18.2 MB',
          hasReport: true,
          deviceType: '储能变流器 (PCS)',
          componentModel: 'PCS 控制器 V200R024C10SPC100',
          alarmId: 'ALM-PCS-OV-108',
          faultTime: '2025-11-08 23:06:14',
          deviceState: '夜间低负荷弱电网无功调压并网工况',
          metricSummary: '交流电压峰值 116.2%pu，无功指令振荡 15 次/min，CPU 占用 76%',
          symptomDetail: '夜间低负荷调压阶段 14/24 台 PCS 触发 AC_OVERVOLTAGE_TRIP 保护跳闸。'
        }
      },
      {
        id: 'CASE-2026-0219',
        title: '青海海西光伏配储局点低短路比电网无功超调电压越限事件',
        stationName: '青海格尔木 100MW/200MWh 配储电站',
        targetDevice: '03#升压变对应 16 台集中式 PCS',
        occurredAt: '2026-02-19 01:42:30',
        similarity: 88.3,
        matchedFeatures: ['弱网高阻抗工况', 'CPU 峰值伴随调压波动', '夜间无功越限告警'],
        rootCauseSummary: '深夜光伏停机后电网短路比 SCR 降至 1.8，PCS 沿用日间高增益调压参数引发连续无功过冲与母线过压。',
        resolutionEffect: '切换弱网稳健阻尼参数模板并分批并网，电压波动幅度由 ±14% 收敛至 ±1.8%。',
        taskSnapshot: {
          id: 'CASE-2026-0219',
          name: '青海格尔木站低短路比电网无功超调电压越限',
          stationName: '青海格尔木 100MW/200MWh 配储电站',
          targetDevice: '03#升压变 - PCS 阵列',
          scenario: '弱电网无功电压调节超调与过压跳闸分析',
          model: '电力电子高频开关与无功环路稳定性仿真引擎 V3.1',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 95.1,
          riskScore: 90,
          rootCause: '弱网 SCR=1.8 工况下无功闭环增益偏高，引起母线电压抬升并触发部分单元过压闭锁。',
          createdAt: '2026-02-19 01:50:10',
          duration: '1.7 秒',
          logFileName: '格尔木_03变PCS夜间调压波形.zip',
          logFileSize: '16.5 MB',
          hasReport: true,
          deviceType: '储能变流器 (PCS)',
          componentModel: 'PCS 控制器 V200R024C10SPC100',
          alarmId: 'ALM-PCS-OV-108',
          faultTime: '2026-02-19 01:42:30',
          deviceState: '夜间低负荷无功支撑工况',
          metricSummary: 'SCR=1.8，交流电压峰值 115.4%pu，Kp=8/10',
          symptomDetail: '凌晨无功下发阶跃指令后电压超调摆动，10 台 PCS 过压跳闸。'
        }
      },
      {
        id: 'CASE-2026-0411',
        title: '内蒙古乌兰察布站夜间 SVG/PCS 无功协同震荡过压退网',
        stationName: '乌兰察布 50MW/100MWh 独立储能站',
        targetDevice: 'PCS-01~20 群控系统',
        occurredAt: '2026-04-11 22:51:09',
        similarity: 82.7,
        matchedFeatures: ['无功调节摆动', '过压保护动作', '控制器控制周期负载抬升'],
        rootCauseSummary: 'AVC 与 PCS 本地无功环路响应带宽重叠，叠加高比例增益参数导致无功功率低频震荡并触发过压保护。',
        resolutionEffect: '降低无功比例增益并启用阻尼补偿后，站点并通过电网 AGC/AVC 联调验收。',
        taskSnapshot: {
          id: 'CASE-2026-0411',
          name: '乌兰察布站夜间无功协同震荡过压退网',
          stationName: '乌兰察布 50MW/100MWh 独立储能站',
          targetDevice: 'PCS-01~20 群控系统',
          scenario: '弱电网无功电压调节超调与过压跳闸分析',
          model: '电力电子高频开关与无功环路稳定性仿真引擎 V3.1',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 93.8,
          riskScore: 86,
          rootCause: 'AVC 与 PCS 环路增益配置偏高引发无功震荡，交流侧瞬时过压触发跳闸。',
          createdAt: '2026-04-11 23:02:00',
          duration: '1.8 秒',
          logFileName: '乌兰察布_无功协同震荡录波.zip',
          logFileSize: '15.1 MB',
          hasReport: true,
          deviceType: '储能变流器 (PCS)',
          componentModel: 'PCS 控制器 V200R024C10SPC100',
          alarmId: 'ALM-PCS-OV-108',
          faultTime: '2026-04-11 22:51:09',
          deviceState: 'AVC 闭环调压运行工况',
          metricSummary: '无功震荡幅值 ±24%，交流电压峰值 115.1%pu',
          symptomDetail: '夜间 AVC 下发升压指令后无功功率持续摆动，部分 PCS 报交流过压脱网。'
        }
      }
    ];
  } else if (combined.includes('微短路') || combined.includes('自放电') || combined.includes('静置') || combined.includes('cell#16') || combined.includes('alm-cell-ms')) {
    candidates = [
      {
        id: 'CASE-2026-0318',
        title: '淮安金湖储能站 04#簇 Cell#09 静置期线性压降微短路案例',
        stationName: '淮安金湖 40MW/80MWh 储能电站',
        targetDevice: '03#舱 - 04#电池簇 - Cell#09',
        occurredAt: '2026-03-18 07:45:00',
        similarity: 93.8,
        matchedFeatures: ['零电流静置线性压降', 'K 值超基线 8 倍以上', '电芯型号与热耦合特征一致'],
        rootCauseSummary: '单体极耳毛刺刺穿隔膜形成稳定高阻微短路通道，静置自放电速率 K=2.65mV/h，同时伴随 1.1℃ 微弱温升。',
        resolutionEffect: '提前隔离更换异常插箱，复检拆解确认极片隔膜存在局部析锂微短路点，成功避免热失控风险。',
        taskSnapshot: {
          id: 'CASE-2026-0318',
          name: '淮安金湖站 04#簇 Cell#09 静置期微短路诊断',
          stationName: '淮安金湖 40MW/80MWh 储能电站',
          targetDevice: '03#舱 - 04#电池簇 - Cell#09',
          scenario: '电芯微短路与绝缘劣变分析',
          model: '伏安特性与自放电时序时相大模型 V3.8',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 95.8,
          riskScore: 89,
          rootCause: 'Cell#09 静置自放电速率达 2.65mV/h，存在微观内短路通道。',
          createdAt: '2026-03-18 08:10:00',
          duration: '1.9 秒',
          logFileName: '金湖站_04簇静置压降时序.csv',
          logFileSize: '9.4 MB',
          hasReport: true,
          deviceType: '电池簇与模组 (BMS/Rack)',
          faultTime: '2026-03-18 07:45:00',
          alarmId: 'ALM-CELL-MS-316',
          metricSummary: '静置压降 23.8mV/9h，K=2.65mV/h，簇内压差 62mV'
        }
      },
      {
        id: 'CASE-2025-1222',
        title: '连云港灌云共享电站 02#簇单体库仑效率偏低与自放电异常',
        stationName: '连云港灌云 60MW/120MWh 共享电站',
        targetDevice: '01#舱 - 02#电池簇 - Cell#24',
        occurredAt: '2025-12-22 06:20:00',
        similarity: 86.4,
        matchedFeatures: ['库仑效率降至 96.5%', '同簇压差连续 3 周扩大', '排除了均衡旁路漏电'],
        rootCauseSummary: '单体电解液内部金属异物微导通导致自放电异常加快，夜间静置压降斜率为同簇均值 7.9 倍。',
        resolutionEffect: '停簇锁定故障模组并完成备件更换，整簇可用容量恢复至 98.4%。',
        taskSnapshot: {
          id: 'CASE-2025-1222',
          name: '连云港灌云站 02#簇单体自放电异常诊断',
          stationName: '连云港灌云 60MW/120MWh 共享电站',
          targetDevice: '01#舱 - 02#电池簇 - Cell#24',
          scenario: '电芯微短路与绝缘劣变分析',
          model: '伏安特性与自放电时序时相大模型 V3.8',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 94.3,
          riskScore: 84,
          rootCause: 'Cell#24 内部微漏电通道引起持续自放电及库仑效率跌落。',
          createdAt: '2025-12-22 06:40:00',
          duration: '2.0 秒',
          logFileName: '灌云站_02簇库仑效率曲线.csv',
          logFileSize: '7.8 MB',
          hasReport: true,
          deviceType: '电池簇与模组 (BMS/Rack)',
          faultTime: '2025-12-22 06:20:00',
          alarmId: 'ALM-CELL-MS-316',
          metricSummary: 'K=2.38mV/h，库仑效率 96.5%'
        }
      }
    ];
  } else if (combined.includes('谐波') || combined.includes('igbt') || combined.includes('电容') || combined.includes('thdu') || combined.includes('alm-igbt-ot')) {
    candidates = [
      {
        id: 'CASE-2026-0114',
        title: '苏州工业园用户侧储能站 PCS-02 LCL 滤波电容容衰与 IGBT 过温案例',
        stationName: '苏州工业园 15MW/30MWh 用户侧电站',
        targetDevice: 'PCS-02 变流器柜',
        occurredAt: '2026-01-14 14:40:00',
        similarity: 92.5,
        matchedFeatures: ['开关次谐波 THDu 逼近 5%', '单相 IGBT 温偏 >10℃', 'LCL 谐振点偏移特征一致'],
        rootCauseSummary: '交流侧 C 组滤波电容容值衰减 26.5%，引起谐波电流放大并叠加散热风道积尘，使 B 相 IGBT 壳温升高 10.8℃。',
        resolutionEffect: '更换滤波电容模组并清理风道后，THDu 回落至 1.9%，IGBT 满载温度下降 13.5℃。',
        taskSnapshot: {
          id: 'CASE-2026-0114',
          name: '苏州工业园站 PCS-02 滤波电容衰减与 IGBT 过温',
          stationName: '苏州工业园 15MW/30MWh 用户侧电站',
          targetDevice: 'PCS-02 变流器柜',
          scenario: '变流器电气谐波与热阻分析',
          model: '电力电子高频开关动态仿真模型 V2.5',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 94.8,
          riskScore: 78,
          rootCause: 'LCL 交流滤波电容容值衰减 26.5%，谐波放大及热阻上升导致 IGBT 触发降额保护。',
          createdAt: '2026-01-14 15:05:00',
          duration: '2.4 秒',
          logFileName: '苏州工业园_PCS02_高频谐波录波.zip',
          logFileSize: '20.1 MB',
          hasReport: true,
          deviceType: '储能变流器 (PCS)',
          faultTime: '2026-01-14 14:40:00',
          alarmId: 'ALM-IGBT-OT-509',
          metricSummary: 'THDu=4.6%，B 相 IGBT 壳温 78.2℃'
        }
      },
      {
        id: 'CASE-2025-1009',
        title: '杭州滨江工商业储能站集中式 PCS 高次谐波畸变超标诊断',
        stationName: '杭州滨江 10MW/20MWh 工商业储能站',
        targetDevice: 'PCS-01 机柜',
        occurredAt: '2025-10-09 16:12:00',
        similarity: 84.9,
        matchedFeatures: ['高功率调峰期谐波抬升', '相间温差 >9℃', 'LCL 滤波组件同型号'],
        rootCauseSummary: '滤波电容长期高纹波电流运行产生金属化膜局部自愈容衰，高次谐波阻抗失配触发设备降额运行。',
        resolutionEffect: '更换受损电容支路并通过电能质量测试，恢复 100% 额定调峰输出。',
        taskSnapshot: {
          id: 'CASE-2025-1009',
          name: '杭州滨江站 PCS-01 高次谐波畸变超标诊断',
          stationName: '杭州滨江 10MW/20MWh 工商业储能站',
          targetDevice: 'PCS-01 机柜',
          scenario: '变流器电气谐波与热阻分析',
          model: '电力电子高频开关动态仿真模型 V2.5',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 93.1,
          riskScore: 74,
          rootCause: '交流滤波支路电容容值下降引起谐波电流增大，导致器件附加损耗升温。',
          createdAt: '2025-10-09 16:30:00',
          duration: '2.6 秒',
          logFileName: '滨江站_PCS01谐波采样.zip',
          logFileSize: '19.0 MB',
          hasReport: true,
          deviceType: '储能变流器 (PCS)',
          faultTime: '2025-10-09 16:12:00',
          alarmId: 'ALM-IGBT-OT-509',
          metricSummary: 'THDu=4.5%，温偏 +9.6℃'
        }
      }
    ];
  } else {
    candidates = [
      {
        id: 'CASE-2026-0504',
        title: '扬州仪征储能电站 01#舱 Rack 02 极柱螺栓力矩衰减温升异常案例',
        stationName: '扬州仪征 50MW/100MWh 储能电站',
        targetDevice: '01#舱 - Rack 02 - 05#电池模组',
        occurredAt: '2026-05-04 09:42:00',
        similarity: 93.4,
        matchedFeatures: ['0.5C 大电流放电触发', 'ΔT>8℃ 局域极柱温升', 'I²R 焦耳热压降偏移特征吻合'],
        rootCauseSummary: '05#模组正极铜排连接螺栓力矩衰退至 4.5N·m（标准 10.0N·m），接触电阻升至 0.81mΩ 导致大电流下剧烈发热。',
        resolutionEffect: '打磨氧化膜并按 10.0N·m 力矩复紧后，满功率放电同簇温差收敛至 2.4℃。',
        taskSnapshot: {
          id: 'CASE-2026-0504',
          name: '扬州仪征站 01#舱 Rack 02 极柱温升与接触内阻诊断',
          stationName: '扬州仪征 50MW/100MWh 储能电站',
          targetDevice: '01#舱 - Rack 02 - 05#电池模组',
          scenario: '极柱过热与接触内阻劣变分析',
          model: '电化学机理与多物理场大模型混合分析引擎 V4.2',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 97.2,
          riskScore: 91,
          rootCause: '正极连接螺栓力矩松动（4.5N·m）造成接触内阻倍增，大电流放电下焦耳热集中。',
          createdAt: '2026-05-04 10:02:00',
          duration: '1.5 秒',
          logFileName: '仪征站_01舱Rack02_放电温升.bms_log',
          logFileSize: '13.6 MB',
          hasReport: true,
          deviceType: '电池簇与模组 (BMS/Rack)',
          faultTime: '2026-05-04 09:42:00',
          alarmId: 'ALM-BMS-TD-204',
          metricSummary: '极柱温度 42.9℃，同簇温差 ΔT=8.9℃，压降偏移 62mV'
        }
      },
      {
        id: 'CASE-2025-1127',
        title: '镇江丹徒电网侧储能站 03#舱高压铜排搭接面氧化微发热预警',
        stationName: '镇江丹徒 30MW/60MWh 储能电站',
        targetDevice: '03#舱 - Rack 06 - 02#插箱',
        occurredAt: '2025-11-27 18:15:00',
        similarity: 85.8,
        matchedFeatures: ['放电末段温升斜率 >0.3℃/min', '排除液冷流量不足', '与电流平方高度正相关'],
        rootCauseSummary: '插箱输出端子垫片压接偏斜引发接触电阻偏大（0.72mΩ），大倍率工况下形成持续局域温差。',
        resolutionEffect: '停簇更换镀银垫片并重新定力矩紧固，接触压降恢复正常基线（<12mV）。',
        taskSnapshot: {
          id: 'CASE-2025-1127',
          name: '镇江丹徒站 03#舱高压搭接面温升预警诊断',
          stationName: '镇江丹徒 30MW/60MWh 储能电站',
          targetDevice: '03#舱 - Rack 06 - 02#插箱',
          scenario: '极柱过热与接触内阻劣变分析',
          model: '电化学机理与多物理场大模型混合分析引擎 V4.2',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 95.6,
          riskScore: 86,
          rootCause: '输出端子垫片压接不良引起接触电阻升高及局域焦耳热温升。',
          createdAt: '2025-11-27 18:30:00',
          duration: '1.6 秒',
          logFileName: '丹徒站_03舱Rack06_热管理时序.bms_log',
          logFileSize: '12.1 MB',
          hasReport: true,
          deviceType: '电池簇与模组 (BMS/Rack)',
          faultTime: '2025-11-27 18:15:00',
          alarmId: 'ALM-BMS-TD-204',
          metricSummary: '温升斜率 0.34℃/min，温差 ΔT=8.2℃'
        }
      },
      {
        id: 'CASE-2025-0915',
        title: '泰州靖江站电池簇满充前单体压降异常与端子温偏协同排查',
        stationName: '泰州靖江 25MW/50MWh 储能电站',
        targetDevice: '02#舱 - Rack 01 - 08#电池模组',
        occurredAt: '2025-09-15 10:05:00',
        similarity: 81.9,
        matchedFeatures: ['IR 压降与温升同步突变', '相邻电芯温度梯度正常'],
        rootCauseSummary: '模组级联高压采集线束铜鼻压接微松，充放电双向产生额外欧姆压降并伴随温升偏移。',
        resolutionEffect: '现场返工压接铜鼻并涂抹导电膏复紧后，运行监测指标完全平稳。',
        taskSnapshot: {
          id: 'CASE-2025-0915',
          name: '泰州靖江站电池簇 IR 压降与端子温偏协同诊断',
          stationName: '泰州靖江 25MW/50MWh 储能电站',
          targetDevice: '02#舱 - Rack 01 - 08#电池模组',
          scenario: '极柱过热与接触内阻劣变分析',
          model: '电化学机理与多物理场大模型混合分析引擎 V4.2',
          status: '已完成',
          progress: 100,
          stageText: '历史闭环归档案例',
          confidence: 93.4,
          riskScore: 82,
          rootCause: '模组铜鼻压接电阻偏高导致充放电双向压降偏大与局域发热。',
          createdAt: '2025-09-15 10:22:00',
          duration: '1.7 秒',
          logFileName: '靖江站_Rack01_IR压降曲线.bms_log',
          logFileSize: '11.4 MB',
          hasReport: true,
          deviceType: '电池簇与模组 (BMS/Rack)',
          faultTime: '2025-09-15 10:05:00',
          alarmId: 'ALM-BMS-TD-204',
          metricSummary: 'IR 压降偏移 54mV，局部温差 ΔT=7.8℃'
        }
      }
    ];
  }

  return candidates.filter((c) => c.similarity > 80).sort((a, b) => b.similarity - a.similarity);
}

function buildCompletedAgentSteps(
  logName: string,
  frames: string,
  profile: FaultProfile,
  confidence: number,
  tShort: string
): AgentStep[] {
  return [
    {
      id: 'step-1',
      phase: '阶段 1/4 · 离线日志解码与告警锚点对齐',
      actionLabel: 'parse_offline_logs',
      status: 'done',
      detail: `读取离线包【${logName}】，对齐 ${profile.alarmId || '异常触发时刻'} 前后高精度遥测帧。`,
      finding: `完成 ${frames} 解析，通道完整率 99.8%，已锁定异常突变时间窗口。`,
      timestamp: tShort
    },
    {
      id: 'step-2',
      phase: '阶段 2/4 · 设备基线核查与指标越限比对',
      actionLabel: 'query_baseline_profile',
      status: 'done',
      detail: `检索【${profile.faultDevice || '目标设备'} (${profile.deviceType || '储能设备'}) · ${profile.componentModel || '标准组件'}】稳健参数基线，比对关键指标（${profile.metricStatus || '实测越限指标'}）。`,
      finding: `确认关键特征持续偏离安全基线，排除采样通道零漂与单点误报。`,
      timestamp: tShort
    },
    {
      id: 'step-3',
      phase: '阶段 3/4 · 多物理场机理反演与排除验证',
      actionLabel: 'run_mechanism_solver',
      status: 'done',
      detail: `结合设备当前状态（${profile.deviceState || '告警响应中'}），开展多物理场反演计算并交叉排除竞争假设。`,
      finding: `根因假设收敛至单一高置信度结论（置信度 ${confidence}%）。`,
      timestamp: tShort
    },
    {
      id: 'step-4',
      phase: '阶段 4/4 · 根因定界与现网离线报告合成',
      actionLabel: 'synthesize_diagnosis_report',
      status: 'done',
      detail: '合成故障传播链泳道图、配置核对表、关键时间戳日志、时序曲线及现场恢复 SOP。',
      finding: '标准化现网离线诊断报告已输出至对话区。',
      timestamp: tShort
    }
  ];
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
    profile: FaultProfile;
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
      profile: SAMPLE_LOG_PRESETS[0].sampleProfile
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
      profile: SAMPLE_LOG_PRESETS[1].sampleProfile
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
      profile: SAMPLE_LOG_PRESETS[2].sampleProfile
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
      profile: SAMPLE_LOG_PRESETS[3].sampleProfile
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
      profile: {
        deviceType: '电池簇与模组 (BMS/Rack)',
        faultDevice: '01#储能舱 - 全簇一致性',
        faultTime: '2026-08-24 13:55:00',
        componentModel: 'LFP-280Ah 电池簇 / EMS-V4.0',
        alarmId: 'ALM-BMS-SOC-112',
        metricStatus: '末端可用容量分散度 6.2%，满充压差 68mV，SOH 95.6%',
        deviceState: '连续 45 天浅充浅放未满充校准工况',
        faultSymptom: '充放电末端出现单体电压提前触顶截止保护，有效吞吐深度缩水 7.8%。'
      }
    }
  ];

  return seeds.map((item) => {
    const tShort = item.createdAt.slice(11, 19);
    return {
      id: item.id,
      title: item.title,
      featureMode: 'fault_diagnosis',
      stationName: item.stationName,
      targetDevice: item.targetDevice,
      scenario: item.scenario,
      model: item.model,
      status: '已完成',
      workflowStage: 'completed',
      logParseProgress: 100,
      logParseSteps: [
        {
          id: 'parse-1',
          label: '文件结构校验与压缩分帧解码',
          action: 'verify_archive_headers',
          status: 'done',
          detail: `已完成 ${item.log.name}（${item.log.size}）分帧解压校验`
        },
        {
          id: 'parse-2',
          label: '时序通道时钟对齐与噪声清洗',
          action: 'align_telemetry_clocks',
          status: 'done',
          detail: `已完成 ${item.log.samplingRate} 采样通道对齐`
        },
        {
          id: 'parse-3',
          label: '故障时间窗与告警锚点索引提取',
          action: 'extract_anomaly_windows',
          status: 'done',
          detail: `成功提取 ${item.log.frames}，覆盖 ${item.log.timeRange}`
        }
      ],
      progress: 100,
      stageText: '根因定界与现网离线诊断报告已生成',
      confidence: item.confidence,
      riskScore: item.riskScore,
      rootCause: item.rootCause,
      createdAt: item.createdAt,
      duration: item.duration,
      uploadedLog: item.log,
      faultProfile: item.profile,
      agentSteps: buildCompletedAgentSteps(item.log.name, item.log.frames, item.profile, item.confidence, tShort),
      hasReport: true,
      messages: [
        {
          id: `${item.id}-m1`,
          role: 'assistant',
          timestamp: tShort,
          kind: 'greeting',
          content:
            '您好，我是储能 AI 机理诊断助手。请先上传离线故障日志并完成解析，随后在对话框描述故障现象，系统将自动提取槽位并生成故障信息清单。'
        },
        {
          id: `${item.id}-m2`,
          role: 'user',
          timestamp: tShort,
          kind: 'text',
          content: `设备类型：${item.profile.deviceType}\n故障设备：${item.profile.faultDevice}\n故障发生时间：${item.profile.faultTime}\n组件型号：${item.profile.componentModel}\n告警 ID：${item.profile.alarmId}\n故障发生时设备状态：${item.profile.deviceState}\n关键指标：${item.profile.metricStatus}\n故障现象：${item.profile.faultSymptom}`,
          attachment: item.log
        },
        {
          id: `${item.id}-m3`,
          role: 'assistant',
          timestamp: tShort,
          kind: 'agent_progress',
          content: `Agent 已完成 4 阶段关联分析与多物理场反演（耗时 ${item.duration}）：`,
          pipelineTaskId: item.id
        },
        {
          id: `${item.id}-m4`,
          role: 'assistant',
          timestamp: tShort,
          kind: 'result',
          content: `诊断已完成，综合置信度 ${item.confidence}%。标准化现网离线诊断报告已为您直接呈现在下方：`,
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

function createFreshSession(seqNum: number, initialMode: FeatureMode = 'knowledge_qa'): DiagnosisSession {
  const id = `DIAG-2026-0825-${String(seqNum).padStart(2, '0')}`;
  const t = nowTimeStr();
  return {
    id,
    title: `新建对话 #${seqNum}`,
    featureMode: initialMode,
    stationName: '储能运维知识与诊断工作台',
    targetDevice: '待定界设备',
    scenario: '多模式 AI 对话工作台',
    model: '电化学机理与多物理场大模型混合分析引擎 V4.2',
    status: initialMode === 'fault_diagnosis' ? '待输入' : '对话中',
    workflowStage: 'awaiting_upload',
    logParseProgress: 0,
    logParseSteps: [],
    progress: 0,
    stageText:
      initialMode === 'knowledge_qa'
        ? '知识问答模式（默认）· 可直接提问能源与运维知识'
        : initialMode === 'fault_diagnosis'
        ? '步骤 1：等待上传离线故障日志'
        : '探索模式 · 敬请期待',
    confidence: 0,
    riskScore: 0,
    rootCause: '',
    createdAt: nowDateTimeStr(),
    duration: '—',
    faultProfile: { ...EMPTY_FAULT_PROFILE },
    agentSteps: [],
    hasReport: false,
    messages: [
      {
        id: `${id}-mode-intro`,
        role: 'assistant',
        timestamp: t,
        kind: 'mode_intro',
        content:
          '您好，欢迎使用储能 AI 对话工作台。首次新建对话为您介绍以下三种工作模式，您可以点击下方卡片或输入框上方特性栏自由切换（当前默认：知识问答）：',
        showUploadDropzone: initialMode === 'fault_diagnosis',
        showFaultCollector: false,
        quickOptions: [
          { label: '能源知识：电芯微短路 K 值是如何判定的？', value: '电芯微短路 K 值是如何计算和判定的？', action: 'ask_qa' },
          { label: '告警处置：ALM-PCS-OV-108 过压跳闸怎么处理？', value: 'ALM-PCS-OV-108 PCS 交流过压保护跳闸如何处置？', action: 'ask_qa' },
          { label: '操作指引：SOC 一致性离散如何做 0.1C 满充校准？', value: '电池簇 SOC 一致性离散时如何执行 0.1C 满充主动均衡校准？', action: 'ask_qa' },
          { label: '参数说明：全站关键保护阈值与基线有哪些？', value: '储能系统关键保护参数与稳健基线配置有哪些？', action: 'ask_qa' }
        ]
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

  // 全屏模态查看（可选快捷入口）
  const [activeReportTask, setActiveReportTask] = useState<DiagnosisTask | null>(null);
  // 相似案例详情模态查看
  const [activeSimilarCase, setActiveSimilarCase] = useState<SimilarCaseItem | null>(null);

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

  // 自动滚动至最新消息/诊断进度
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [
    activeSession?.id,
    activeSession?.messages.length,
    activeSession?.progress,
    activeSession?.logParseProgress,
    activeSession?.workflowStage,
    activeSession?.agentSteps.map((s) => s.status).join(',')
  ]);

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
        s.faultProfile.faultSymptom.toLowerCase().includes(q) ||
        s.faultProfile.faultDevice.toLowerCase().includes(q) ||
        s.faultProfile.alarmId.toLowerCase().includes(q) ||
        s.faultProfile.deviceType.toLowerCase().includes(q) ||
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

  // 切换对话特性模式（知识问答 / 故障诊断 / 探索模式）
  const handleSwitchFeatureMode = (sessionId: string, nextMode: FeatureMode) => {
    const target = sessions.find((s) => s.id === sessionId);
    if (!target || target.featureMode === nextMode) return;
    if (target.workflowStage === 'parsing_log' || target.workflowStage === 'diagnosing') {
      setToastMessage('当前正在执行分析任务，请等待完成后再切换模式');
      return;
    }

    const t = nowTimeStr();
    const lastMsg = target.messages[target.messages.length - 1];

    updateSession(sessionId, (prev) => {
      let nextMessages = [...prev.messages];
      let nextStatus = prev.status;
      let nextStageText = prev.stageText;
      let nextTitle = prev.title;

      if (nextMode === 'knowledge_qa') {
        nextStageText = '知识问答模式 · 可直接输入能源与运维问题';
        if (nextStatus === '待输入' && !prev.uploadedLog) {
          nextStatus = '对话中';
        }
        if (nextTitle.startsWith('新建故障诊断对话')) {
          nextTitle = nextTitle.replace('新建故障诊断对话', '新建对话');
        }
        if (lastMsg?.kind !== 'mode_intro' && lastMsg?.kind !== 'qa_answer') {
          nextMessages.push({
            id: `${sessionId}-qa-switch-${Date.now()}`,
            role: 'assistant',
            timestamp: t,
            kind: 'qa_answer',
            content:
              '已切换至【知识问答】模式。您可以直接提问能源知识、常见问题速查、常见操作指引、告警处置方案或参数配置说明：',
            quickOptions: [
              { label: '能源知识：电芯微短路 K 值是如何判定的？', value: '电芯微短路 K 值是如何计算和判定的？', action: 'ask_qa' },
              { label: '告警处置：ALM-PCS-OV-108 过压跳闸怎么处理？', value: 'ALM-PCS-OV-108 PCS 交流过压保护跳闸如何处置？', action: 'ask_qa' },
              { label: '操作指引：SOC 一致性离散如何做 0.1C 满充校准？', value: '电池簇 SOC 一致性离散时如何执行 0.1C 满充主动均衡校准？', action: 'ask_qa' },
              { label: '参数说明：全站关键保护阈值与基线有哪些？', value: '储能系统关键保护参数与稳健基线配置有哪些？', action: 'ask_qa' }
            ]
          });
        }
      } else if (nextMode === 'fault_diagnosis') {
        if (nextTitle.startsWith('新建对话')) {
          nextTitle = nextTitle.replace('新建对话', '新建故障诊断对话');
        }
        if (!prev.uploadedLog) {
          nextStatus = '待输入';
          nextStageText = '步骤 1：等待上传离线故障日志';
          const alreadyHasActiveDropzone =
            lastMsg?.kind === 'mode_intro' || (lastMsg?.showUploadDropzone && prev.workflowStage === 'awaiting_upload');
          if (!alreadyHasActiveDropzone) {
            nextMessages.push({
              id: `${sessionId}-diag-switch-${Date.now()}`,
              role: 'assistant',
              timestamp: t,
              kind: 'greeting',
              content:
                '已切换至【故障诊断】深度模式。请先完成【步骤 1：上传离线故障日志】，系统将对日志进行分帧解码与时间窗解析；日志解析完成后，再进入【步骤 2】通过对话引导采集故障现象并确认诊断清单。',
              showUploadDropzone: true,
              showFaultCollector: false
            });
          } else if (lastMsg?.kind === 'mode_intro') {
            nextMessages = nextMessages.map((m, idx) =>
              idx === nextMessages.length - 1 ? { ...m, showUploadDropzone: true } : m
            );
          }
        } else {
          nextStageText =
            prev.status === '已完成'
              ? '根因定界完成，最终报告已展示在对话区'
              : '已回到【故障诊断】模式，可继续完善或查看诊断报告';
        }
      } else if (nextMode === 'exploration') {
        nextStageText = '探索模式 · 敬请期待';
        if (lastMsg?.kind !== 'exploration_notice') {
          nextMessages.push({
            id: `${sessionId}-exp-switch-${Date.now()}`,
            role: 'assistant',
            timestamp: t,
            kind: 'exploration_notice',
            content: '已选择【探索模式】特性：'
          });
        }
      }

      return {
        ...prev,
        featureMode: nextMode,
        title: nextTitle,
        status: nextStatus,
        stageText: nextStageText,
        messages: nextMessages
      };
    });

    setToastMessage(`已切换至「${getFeatureModeLabel(nextMode)}」模式`);
  };

  // 新建对话（默认进入知识问答并展示三种模式介绍）
  const handleCreateNewConversation = () => {
    const nextSeq = sessions.length;
    const fresh = createFreshSession(nextSeq, 'knowledge_qa');
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setComposerText('');
    setShowMobileSidebar(false);
    setToastMessage(`已新建对话 ${fresh.id}（默认模式：知识问答）`);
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
      timeRange: '2026-08-25 08:00:00 ~ 10:30:00',
      stationHint: isPcs ? '某 200MWh 储能示范站' : '南通如东 50MW/100MWh 储能电站',
      deviceHint: isPcs ? 'PCS 控制器阵列' : '02#电池舱 - Rack 04'
    };
  };

  // 更新对话中的结构化故障要素字段
  const handleUpdateFaultField = (sessionId: string, field: keyof FaultProfile, value: string) => {
    updateSession(sessionId, (prev) => {
      const nextProfile = { ...prev.faultProfile, [field]: value };
      const missingReq = getMissingRequiredLabels(nextProfile);
      const filledCount = countFilledFields(nextProfile);
      return {
        ...prev,
        faultProfile: nextProfile,
        targetDevice: nextProfile.faultDevice || prev.targetDevice,
        stageText:
          missingReq.length === 0
            ? `必填项已齐备（共填写 ${filledCount}/${TOTAL_GUIDED_FIELDS} 项），可确认开始诊断`
            : `待补全必填项：${missingReq.join('、')}`
      };
    });
  };

  // 处理在对话中上传离线日志（步骤 1：上传后先执行可观测的日志解析进度，解析完成后再进入步骤 2 对话引导）
  const handleAttachLogToSession = (sessionId: string, attachment: LogAttachment) => {
    const target = sessions.find((s) => s.id === sessionId);
    if (!target || target.workflowStage === 'parsing_log' || target.workflowStage === 'diagnosing') return;

    const t = nowTimeStr();
    const wasCompleted = target.status === '已完成';
    const parseMsgId = `${sessionId}-parse-${Date.now()}`;

    const userMsg: ChatMessage = {
      id: `${sessionId}-u-log-${Date.now()}`,
      role: 'user',
      timestamp: t,
      kind: 'text',
      content: `上传离线日志文件：${attachment.name}`,
      attachment
    };

    const initialParseSteps: LogParseStep[] = [
      {
        id: 'parse-1',
        label: '文件结构校验与压缩分帧解码',
        action: 'verify_archive_headers',
        status: 'running',
        detail: `正在读取【${attachment.name}】（${attachment.size}）并校验波形/时序文件头...`
      },
      {
        id: 'parse-2',
        label: '时序通道时钟对齐与噪声清洗',
        action: 'align_telemetry_clocks',
        status: 'pending',
        detail: `等待按 ${attachment.samplingRate} 进行采样点时钟重采样与异常通道清洗...`
      },
      {
        id: 'parse-3',
        label: '故障时间窗与告警锚点索引提取',
        action: 'extract_anomaly_windows',
        status: 'pending',
        detail: '等待切分异常突变时间窗口并索引关键帧特征...'
      }
    ];

    const parseMsg: ChatMessage = {
      id: parseMsgId,
      role: 'assistant',
      timestamp: t,
      kind: 'log_parse_progress',
      content: `已接收离线日志【${attachment.name}】，正在执行步骤 1 故障日志解析，完成后将进入步骤 2 故障现象引导：`,
      pipelineTaskId: sessionId
    };

    const nextProfile: FaultProfile = wasCompleted
      ? { ...EMPTY_FAULT_PROFILE }
      : { ...target.faultProfile };

    updateSession(sessionId, (prev) => ({
      ...prev,
      featureMode: 'fault_diagnosis',
      uploadedLog: attachment,
      status: '待输入',
      workflowStage: 'parsing_log',
      logParseProgress: 18,
      logParseSteps: initialParseSteps,
      progress: 0,
      hasReport: false,
      agentSteps: [],
      faultProfile: nextProfile,
      stationName:
        attachment.stationHint ||
        (prev.stationName === '待识别局点' ? '南通如东 50MW/100MWh 储能电站' : prev.stationName),
      targetDevice:
        nextProfile.faultDevice ||
        attachment.deviceHint ||
        (prev.targetDevice === '待定界设备' ? '待识别故障设备' : prev.targetDevice),
      stageText: '步骤 1：正在解析离线故障日志...',
      messages: [...prev.messages, userMsg, parseMsg]
    }));

    setToastMessage(`已上传离线日志 ${attachment.name}，正在解析...`);

    // 日志解析阶段 1 -> 阶段 2
    const p1 = window.setTimeout(() => {
      updateSession(sessionId, (prev) => ({
        ...prev,
        logParseProgress: 52,
        stageText: '步骤 1：正在进行时序通道时钟对齐与噪声清洗...',
        logParseSteps: prev.logParseSteps.map((st) =>
          st.id === 'parse-1'
            ? { ...st, status: 'done', detail: `文件结构校验通过，解码出 ${attachment.frames}` }
            : st.id === 'parse-2'
            ? { ...st, status: 'running', detail: `正在以 ${attachment.samplingRate} 对齐多源时序通道并剔除通信丢帧毛刺...` }
            : st
        )
      }));
    }, 650);

    // 日志解析阶段 2 -> 阶段 3
    const p2 = window.setTimeout(() => {
      updateSession(sessionId, (prev) => ({
        ...prev,
        logParseProgress: 84,
        stageText: '步骤 1：正在提取故障时间窗与告警锚点索引...',
        logParseSteps: prev.logParseSteps.map((st) =>
          st.id === 'parse-2'
            ? { ...st, status: 'done', detail: `通道对齐完成，覆盖时段 ${attachment.timeRange}` }
            : st.id === 'parse-3'
            ? { ...st, status: 'running', detail: '正在定位异常越限突变点并建立故障特征索引...' }
            : st
        )
      }));
    }, 1350);

    // 日志解析全部完成 -> 自动进入步骤 2：先通过对话框引导客户输入故障现象
    const p3 = window.setTimeout(() => {
      const doneTime = nowTimeStr();
      const hasAnySlot = countFilledFields(nextProfile) > 0;
      const guideMsg: ChatMessage = {
        id: `${sessionId}-a-prompt-${Date.now()}`,
        role: 'assistant',
        timestamp: doneTime,
        kind: hasAnySlot ? 'fault_guide' : 'symptom_prompt',
        content: hasAnySlot
          ? `步骤 1 故障日志解析完成（已提取 ${attachment.frames}，采样率 ${attachment.samplingRate}，时段 ${attachment.timeRange}）。\n\n已同步带入您此前输入的故障要素，请在下方【步骤 2：故障信息清单】中补充完善必填项（设备类型、故障设备、故障现象描述）与选填项后确认开始诊断。`
          : `步骤 1 故障日志解析已完成（已提取 ${attachment.frames}，采样率 ${attachment.samplingRate}，覆盖时段 ${attachment.timeRange}）。\n\n现在进入【步骤 2】：请先在下方对话框中描述本次故障现象（建议说明**设备类型**、**故障设备**及**故障现象描述**，还可一并描述**故障发生时间**、**组件型号**、**告警 ID**、**故障发生时设备状态**、**关键指标情况**）。发送后我将自动提取关键槽位并生成故障信息清单供您完善确认。`,
        showFaultCollector: hasAnySlot,
        quickOptions: hasAnySlot
          ? undefined
          : [
              {
                label: '参考描述：PCS 控制器夜间无功调节过压跳闸',
                value:
                  '2026-08-25 22:14:23，储能变流器 PCS 控制器阵列 (1#~30# PCS) 在夜间弱网无功调压工况下，无功调节超调振荡导致交流电压峰值 >115%pu 触发 ALM-PCS-OV-108 过压保护跳闸，控制器版本 V200R024C10SPC100。',
                action: 'fill_composer'
              },
              {
                label: '参考描述：电池舱 Rack 04 模组极柱温升偏高',
                value:
                  '2026-08-25 09:18:00，电池簇与模组 02#舱 - Rack 04 - 03#电池插箱在 0.5C 大电流放电期间出现正极柱极速温升，实测最高温 43.6℃、同簇温差 ΔT=9.4℃，触发 ALM-BMS-TD-204 一级预警。',
                action: 'fill_composer'
              }
            ]
      };

      updateSession(sessionId, (prev) => ({
        ...prev,
        workflowStage: hasAnySlot ? 'collecting_slots' : 'guiding_input',
        logParseProgress: 100,
        logParseSteps: prev.logParseSteps.map((st) =>
          st.id === 'parse-3'
            ? { ...st, status: 'done', detail: `特征索引构建完成，日志时段 ${attachment.timeRange} 就绪` }
            : st
        ),
        stageText: hasAnySlot
          ? '步骤 1 完成，请完善故障信息清单'
          : '步骤 1 解析完成，请在对话框输入故障现象描述',
        messages: prev.messages
          .map((m) =>
            m.id === parseMsgId
              ? { ...m, content: `步骤 1 故障日志【${attachment.name}】解析已完成：` }
              : m
          )
          .concat(guideMsg)
      }));

      setToastMessage('步骤 1 故障日志解析完成，请在对话框输入故障现象描述');
    }, 2050);

    timersRef.current.push(p1, p2, p3);
  };

  // 处理文件选择
  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !activeSession) return;
    const attachment = parseLocalFileToAttachment(files[0]);
    handleAttachLogToSession(activeSession.id, attachment);
    e.target.value = '';
  };

  // 触发 Agent 交互式诊断流程
  const handleTriggerDiagnosis = (sessionId: string) => {
    const target = sessions.find((s) => s.id === sessionId);
    if (!target || target.status === '分析中') return;

    const profile = target.faultProfile;

    // 校验 1：必须先完成步骤 1 日志上传与解析
    if (!target.uploadedLog || target.workflowStage === 'awaiting_upload' || target.workflowStage === 'parsing_log') {
      const t = nowTimeStr();
      const remindLogMsg: ChatMessage = {
        id: `${sessionId}-a-needlog-${Date.now()}`,
        role: 'assistant',
        timestamp: t,
        kind: 'fault_guide',
        content:
          target.workflowStage === 'parsing_log'
            ? '步骤 1 故障日志仍在解析中，请等待解析完成后再继续步骤 2。'
            : '请先完成【步骤 1：上传离线故障日志】并等待解析完成，再进入步骤 2 诊断流程。',
        showUploadDropzone: !target.uploadedLog,
        showFaultCollector: false
      };
      updateSession(sessionId, (prev) => ({
        ...prev,
        messages: [...prev.messages, remindLogMsg]
      }));
      return;
    }

    // 校验 2：必须填写全部必填项（设备类型、故障设备、故障现象描述）
    const missingReq = getMissingRequiredLabels(profile);
    if (missingReq.length > 0) {
      const t = nowTimeStr();
      const remindMsg: ChatMessage = {
        id: `${sessionId}-a-remind-${Date.now()}`,
        role: 'assistant',
        timestamp: t,
        kind: 'fault_guide',
        content: `当前尚缺少必填项：${missingReq.join('、')}。请先在下方清单补全全部必填字段（设备类型、故障设备、故障现象描述）后，再确认开始诊断：`,
        showFaultCollector: true
      };
      updateSession(sessionId, (prev) => ({
        ...prev,
        workflowStage: 'collecting_slots',
        messages: [...prev.messages, remindMsg]
      }));
      setToastMessage(`请先填写必填项：${missingReq.join('、')}`);
      return;
    }

    const inferred = inferDiagnosisOutcome(target.uploadedLog, profile);
    const t = nowTimeStr();
    const pipelineMsgId = `${sessionId}-pipe-${Date.now()}`;
    const logName = target.uploadedLog?.name || '现场高频时序录波.bms_log';
    const frames = target.uploadedLog?.frames || '128,000 帧时序数据';

    const initialSteps: AgentStep[] = [
      {
        id: 'step-1',
        phase: '阶段 1/4 · 离线日志解码与告警锚点对齐',
        actionLabel: 'parse_offline_logs',
        status: 'running',
        detail: `正在读取离线包【${logName}】，检索告警【${profile.alarmId || '异常事件点'}】触发前后 ±30min 波形窗口...`,
        timestamp: t
      },
      {
        id: 'step-2',
        phase: '阶段 2/4 · 设备基线核查与指标越限比对',
        actionLabel: 'query_baseline_profile',
        status: 'pending',
        detail: `等待核查【${profile.faultDevice || '目标设备'} (${profile.deviceType || '储能设备'}) · ${profile.componentModel || '标准组件'}】健康工艺基线与配置阈值。`
      },
      {
        id: 'step-3',
        phase: '阶段 3/4 · 多物理场机理反演与排除验证',
        actionLabel: 'run_mechanism_solver',
        status: 'pending',
        detail: `等待结合设备状态（${profile.deviceState || '运行异常'}）执行电化学/电气/热动力学耦合求解与竞争假设排除。`
      },
      {
        id: 'step-4',
        phase: '阶段 4/4 · 根因定界与现网离线报告合成',
        actionLabel: 'synthesize_diagnosis_report',
        status: 'pending',
        detail: '等待生成故障传播链泳道图、定界证据链及现场处置恢复方案。'
      }
    ];

    const pipelineMessage: ChatMessage = {
      id: pipelineMsgId,
      role: 'assistant',
      timestamp: t,
      kind: 'agent_progress',
      content: 'Agent 已接管诊断任务，正在按阶段推进分析：',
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
      workflowStage: 'diagnosing',
      progress: 20,
      stageText: '阶段 1/4 · 离线日志解码与告警锚点对齐中...',
      agentSteps: initialSteps,
      messages: [...prev.messages, pipelineMessage]
    }));

    // Step 1 完成 -> Step 2 运行
    const t1 = window.setTimeout(() => {
      const now = nowTimeStr();
      updateSession(sessionId, (prev) => ({
        ...prev,
        progress: 48,
        stageText: '阶段 2/4 · 设备基线核查与指标越限比对中...',
        agentSteps: prev.agentSteps.map((st) => {
          if (st.id === 'step-1') {
            return {
              ...st,
              status: 'done',
              finding: `已完成 ${frames} 解析，锁定异常突变窗口与关键时序帧。`,
              timestamp: now
            };
          }
          if (st.id === 'step-2') {
            return {
              ...st,
              status: 'running',
              detail: `正在比对【${profile.deviceType || '目标设备'} · ${profile.componentModel || '现网版本'}】基线与实测指标（${profile.metricStatus || '异常越限指标'}）...`,
              timestamp: now
            };
          }
          return st;
        })
      }));
    }, 850);

    // Step 2 完成 -> Step 3 运行
    const t2 = window.setTimeout(() => {
      const now = nowTimeStr();
      updateSession(sessionId, (prev) => ({
        ...prev,
        progress: 76,
        stageText: '阶段 3/4 · 多物理场机理反演与排除验证中...',
        agentSteps: prev.agentSteps.map((st) => {
          if (st.id === 'step-2') {
            return {
              ...st,
              status: 'done',
              finding: `已识别关键指标偏离安全基线，确认非传感器采样通道误报。`,
              timestamp: now
            };
          }
          if (st.id === 'step-3') {
            return {
              ...st,
              status: 'running',
              detail: `正在结合当前设备状态（${profile.deviceState || '告警响应'}）开展机理反演，交叉排除无关竞争故障假设...`,
              timestamp: now
            };
          }
          return st;
        })
      }));
    }, 1750);

    // Step 3 完成 -> Step 4 运行
    const t3 = window.setTimeout(() => {
      const now = nowTimeStr();
      updateSession(sessionId, (prev) => ({
        ...prev,
        progress: 92,
        stageText: '阶段 4/4 · 根因定界与现网离线报告合成中...',
        agentSteps: prev.agentSteps.map((st) => {
          if (st.id === 'step-3') {
            return {
              ...st,
              status: 'done',
              finding: `已完成假设排除与定量计算，根因置信度收敛至 ${inferred.confidence}%。`,
              timestamp: now
            };
          }
          if (st.id === 'step-4') {
            return {
              ...st,
              status: 'running',
              detail: '正在绘制故障传播链泳道图、提取配置核对表与日志证据链，生成最终现网离线诊断报告...',
              timestamp: now
            };
          }
          return st;
        })
      }));
    }, 2550);

    // Step 4 完成 -> 直接在对话框内展示完整最终报告
    const t4 = window.setTimeout(() => {
      const doneTime = nowTimeStr();
      const resultMsg: ChatMessage = {
        id: `${sessionId}-res-${Date.now()}`,
        role: 'assistant',
        timestamp: doneTime,
        kind: 'result',
        content: `诊断分析已完成（耗时 1.6 秒，置信度 ${inferred.confidence}%）。以下为为您生成的完整现网离线诊断报告，可直接阅读、导出 HTML/打印或一键派发消缺工单：`,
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
        workflowStage: 'completed',
        progress: 100,
        stageText: '根因定界完成，最终报告已展示在对话区',
        confidence: inferred.confidence,
        riskScore: inferred.riskScore,
        rootCause: inferred.rootCause,
        duration: '1.6 秒',
        hasReport: true,
        agentSteps: prev.agentSteps.map((st) =>
          st.id === 'step-4'
            ? {
                ...st,
                status: 'done',
                finding: '最终现网离线诊断报告已合成并输出至下方对话区。',
                timestamp: doneTime
              }
            : st
        ),
        messages: prev.messages
          .map((m) =>
            m.id === pipelineMsgId
              ? { ...m, content: 'Agent 已完成全部 4 阶段深度分析与定界验证（耗时 1.6 秒）：' }
              : m
          )
          .concat(resultMsg)
      }));

      setToastMessage(`诊断任务 ${sessionId} 已完成，最终报告已直接呈现在对话框内`);
    }, 3250);

    timersRef.current.push(t1, t2, t3, t4);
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
    return `结合本任务诊断报告（${report.componentName} · 置信度 ${session.confidence}%）：\n• 核心根因：${report.rootCauseConclusion}\n• 关键异常指标：${report.configTable
      .filter((r) => r.isAlert)
      .map((r) => `${r.item}=${r.current}（基线 ${r.baseline}）`)
      .join('；')}\n• 推荐处置：${report.remediation.suggestedTicketAction}`;
  };

  // 发送用户对话消息：智能解析 6 维故障信息并交互式引导补全缺失要素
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

    // 情况 0：探索模式 -> 敬请期待提示
    if (activeSession.featureMode === 'exploration') {
      setToastMessage('探索模式敬请期待，请先切换至「知识问答」或「故障诊断」');
      return;
    }

    // 情况 1：知识问答模式 -> 基本的 Chat 知识问答
    if (activeSession.featureMode === 'knowledge_qa') {
      const qaResult = buildKnowledgeQaReply(rawText);
      const qaReplyMsg: ChatMessage = {
        id: `${sessionId}-qa-${Date.now() + 1}`,
        role: 'assistant',
        timestamp: t,
        kind: 'qa_answer',
        content: qaResult.answer,
        quickOptions: qaResult.followups
      };
      updateSession(sessionId, (prev) => ({
        ...prev,
        status: prev.status === '已完成' ? '已完成' : '对话中',
        title:
          prev.title.startsWith('新建对话') || prev.title.startsWith('新建故障诊断对话')
            ? rawText.length > 24
              ? `${rawText.slice(0, 24)}...`
              : rawText
            : prev.title,
        stageText: '知识问答模式 · 对话中',
        messages: [...prev.messages, userMsg, qaReplyMsg]
      }));
      return;
    }

    // 情况 2：故障诊断任务已完成 -> 基于报告进行追问解答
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

    // 情况 2：正在解析日志时暂不提取，提示稍候
    if (activeSession.workflowStage === 'parsing_log') {
      setToastMessage('步骤 1 离线故障日志正在解析中，请稍候...');
      return;
    }

    // 情况 3：从用户输入的自然语言中自动提取槽位
    const { nextProfile: updatedProfile, extractedLabels } = extractFaultProfileFromText(
      rawText,
      activeSession.faultProfile
    );
    const missingReq = getMissingRequiredLabels(updatedProfile);
    const missingOpt = getMissingOptionalLabels(updatedProfile);
    const filledCount = countFilledFields(updatedProfile);
    const inferred = inferDiagnosisOutcome(activeSession.uploadedLog, updatedProfile);
    const hasLog = Boolean(activeSession.uploadedLog);

    // 若尚未完成步骤 1 日志上传 -> 保持等待上传，同时保留预提取结果
    if (!hasLog) {
      const guideMsg: ChatMessage = {
        id: `${sessionId}-a-${Date.now() + 1}`,
        role: 'assistant',
        timestamp: t,
        kind: 'fault_guide',
        content: `已记录您的描述并预提取 ${filledCount}/${TOTAL_GUIDED_FIELDS} 项信息（${extractedLabels.length > 0 ? extractedLabels.join('、') : '故障现象描述'}）。请先完成【步骤 1：上传离线故障日志】，日志解析完成后将为您展开步骤 2 故障信息清单：`,
        showUploadDropzone: true,
        showFaultCollector: false
      };
      updateSession(sessionId, (prev) => ({
        ...prev,
        faultProfile: updatedProfile,
        title: updatedProfile.faultSymptom ? inferred.title : prev.title,
        stationName: inferred.stationName,
        targetDevice: updatedProfile.faultDevice || inferred.targetDevice,
        scenario: inferred.scenario,
        model: inferred.model,
        stageText: `步骤 1：待上传离线日志（已预提取 ${filledCount} 项信息）`,
        messages: [...prev.messages, userMsg, guideMsg]
      }));
      return;
    }

    // 步骤 1 已完成 -> 自动提取槽位填充并展示步骤 2 故障信息清单，引导填写全面
    const slotSummary =
      extractedLabels.length > 0
        ? `已从您的描述中自动提取并填充槽位：【${extractedLabels.join('、')}】。\n\n`
        : '已将补充内容更新至故障现象描述。\n\n';

    let guidePrompt = '';
    if (missingReq.length > 0) {
      guidePrompt = `${slotSummary}当前尚缺必填项：${missingReq.join('、')}。请在下方【步骤 2：故障信息清单】中补充必填信息（还可完善选填项：${missingOpt.join('、') || '均已填写'}），填写完整后确认开始诊断：`;
    } else if (missingOpt.length > 0) {
      guidePrompt = `${slotSummary}3 项必填信息（设备类型、故障设备、故障现象描述）已齐备！建议继续补充选填项（${missingOpt.join('、')}）以提升根因定界精准度；若无需补充，可直接点击下方「确认故障信息并开始诊断」：`;
    } else {
      guidePrompt = `${slotSummary}全部必填及选填故障信息（${TOTAL_GUIDED_FIELDS}/${TOTAL_GUIDED_FIELDS} 项）已填写全面！请核对下方故障信息清单，点击「确认故障信息并开始诊断」立即启动分析。`;
    }

    const guideMsg: ChatMessage = {
      id: `${sessionId}-a-${Date.now() + 1}`,
      role: 'assistant',
      timestamp: t,
      kind: 'fault_guide',
      content: guidePrompt,
      showUploadDropzone: false,
      showFaultCollector: true,
      extractedSlotLabels: extractedLabels
    };

    updateSession(sessionId, (prev) => ({
      ...prev,
      workflowStage: 'collecting_slots',
      faultProfile: updatedProfile,
      title: updatedProfile.faultSymptom ? inferred.title : prev.title,
      stationName: inferred.stationName,
      targetDevice: updatedProfile.faultDevice || inferred.targetDevice,
      scenario: inferred.scenario,
      model: inferred.model,
      stageText:
        missingReq.length === 0
          ? `必填项已齐备（共 ${filledCount}/${TOTAL_GUIDED_FIELDS} 项），可确认开始诊断`
          : `待补全必填项：${missingReq.join('、')}`,
      messages: [...prev.messages, userMsg, guideMsg]
    }));
  };

  // 处理消息内的快捷交互按钮
  const handleQuickOptionClick = (opt: QuickActionOption) => {
    if (!activeSession) return;
    if (opt.action === 'trigger_diagnosis') {
      handleTriggerDiagnosis(activeSession.id);
      return;
    }
    if (opt.action === 'fill_composer') {
      setComposerText(opt.value);
      setToastMessage('已填入参考故障描述至输入框，可直接发送或修改补充');
      return;
    }
    if (opt.action === 'ask_qa') {
      if (activeSession.featureMode !== 'knowledge_qa') {
        handleSwitchFeatureMode(activeSession.id, 'knowledge_qa');
      }
      const qaResult = buildKnowledgeQaReply(opt.value);
      const t = nowTimeStr();
      const sessionId = activeSession.id;
      const userMsg: ChatMessage = {
        id: `${sessionId}-u-${Date.now()}`,
        role: 'user',
        timestamp: t,
        kind: 'text',
        content: opt.value
      };
      const qaReplyMsg: ChatMessage = {
        id: `${sessionId}-qa-${Date.now() + 1}`,
        role: 'assistant',
        timestamp: t,
        kind: 'qa_answer',
        content: qaResult.answer,
        quickOptions: qaResult.followups
      };
      updateSession(sessionId, (prev) => ({
        ...prev,
        featureMode: 'knowledge_qa',
        status: prev.status === '已完成' ? '已完成' : '对话中',
        title:
          prev.title.startsWith('新建对话') || prev.title.startsWith('新建故障诊断对话')
            ? opt.value.length > 24
              ? `${opt.value.slice(0, 24)}...`
              : opt.value
            : prev.title,
        stageText: '知识问答模式 · 对话中',
        messages: [...prev.messages, userMsg, qaReplyMsg]
      }));
      return;
    }
    handleSendMessage(opt.value);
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
  const activeFilledCount = activeSession ? countFilledFields(activeSession.faultProfile) : 0;
  const activeReqFilledCount = activeSession ? countFilledRequired(activeSession.faultProfile) : 0;
  const activeOptFilledCount = activeSession ? countFilledOptional(activeSession.faultProfile) : 0;
  const activeMissingReq = activeSession ? getMissingRequiredLabels(activeSession.faultProfile) : [];
  const activeMissingOpt = activeSession ? getMissingOptionalLabels(activeSession.faultProfile) : [];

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
            <span>新建对话</span>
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

      {/* 主双栏对话工作区：左侧历史任务查询 + 右侧 Agent 对话式诊断流 */}
      <div className="bg-white rounded-lg border border-[#e4e4e7] overflow-hidden flex flex-col lg:flex-row h-[calc(100vh-165px)] min-h-[640px] relative">
        {/* 左侧栏：诊断任务对话列表与历史任务查询 */}
        <aside
          className={`${
            showMobileSidebar ? 'flex absolute inset-y-0 left-0 z-30 w-[300px] shadow-xl' : 'hidden'
          } lg:static lg:flex lg:w-[300px] xl:w-[320px] shrink-0 border-r border-[#e4e4e7] bg-[#fafafa] flex-col h-full`}
        >
          {/* 历史查询头部 */}
          <div className="p-3.5 border-b border-[#e4e4e7] bg-white space-y-2.5 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#18181b]">历史诊断任务</span>
              <span className="text-xs text-[#52525b] font-mono tabular-nums">共 {sessions.length} 项</span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#71717a] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="搜索编号、告警ID、设备或根因..."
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
                      <span className="font-medium text-[#334155] shrink-0">
                        {getFeatureModeLabel(s.featureMode)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{s.faultProfile.alarmId || s.stationName}</span>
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
                  <span className="font-semibold text-[#334155]">
                    {getFeatureModeLabel(activeSession.featureMode)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{activeSession.stationName}</span>
                  {activeSession.faultProfile.alarmId && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#b91c1c] font-semibold">
                        {activeSession.faultProfile.alarmId}
                      </span>
                    </>
                  )}
                  {activeSession.uploadedLog && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#334155] truncate max-w-[240px]" title={activeSession.uploadedLog.name}>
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
                      <Maximize2 className="w-3.5 h-3.5 text-[#334155]" />
                      <span>全屏查看报告</span>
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
              </div>
            </div>

            {/* 对话消息流 */}
            <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5 bg-[#f8fafc]">
              {activeSession.messages.map((msg, msgIdx) => {
                const isUser = msg.role === 'user';
                const isLatestUploadDropzone =
                  activeSession.featureMode === 'fault_diagnosis' &&
                  activeSession.workflowStage === 'awaiting_upload' &&
                  !activeSession.uploadedLog &&
                  msg.showUploadDropzone &&
                  msgIdx ===
                    activeSession.messages.reduce(
                      (lastIdx, m, i) => (m.showUploadDropzone ? i : lastIdx),
                      -1
                    );
                const isLatestFaultCollector =
                  activeSession.featureMode === 'fault_diagnosis' &&
                  activeSession.workflowStage === 'collecting_slots' &&
                  Boolean(activeSession.uploadedLog) &&
                  msg.showFaultCollector &&
                  activeSession.status === '待输入' &&
                  msgIdx ===
                    activeSession.messages.reduce(
                      (lastIdx, m, i) => (m.showFaultCollector ? i : lastIdx),
                      -1
                    );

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

                    <div
                      className={`${
                        msg.kind === 'result' ? 'w-full max-w-[96%]' : 'max-w-[92%] lg:max-w-[85%]'
                      } space-y-3 ${isUser ? 'items-end flex flex-col' : ''}`}
                    >
                      {/* 消息元信息 */}
                      <div
                        className={`text-[11px] text-[#71717a] flex items-center gap-1.5 font-mono tabular-nums ${
                          isUser ? 'justify-end' : ''
                        }`}
                      >
                        <span className="font-sans font-medium text-[#52525b]">
                          {isUser ? '运维工程师' : 'AI 诊断 Agent'}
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
                        {msg.kind === 'mode_intro' && activeSession.featureMode === 'fault_diagnosis'
                          ? '已进入【故障诊断】深度模式。请先完成【步骤 1：上传离线故障日志】，系统将对日志进行分帧解码与时间窗解析；日志解析完成后，再进入【步骤 2】通过对话引导采集故障现象并确认诊断清单。'
                          : msg.content}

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
                                <div
                                  className={`text-[11px] font-mono tabular-nums flex items-center gap-2 mt-0.5 flex-wrap ${
                                    isUser ? 'text-white/80' : 'text-[#52525b]'
                                  }`}
                                >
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

                      {/* 首次新建对话：三种模式介绍与选择卡片（点击故障诊断时隐藏） */}
                      {msg.kind === 'mode_intro' && activeSession.featureMode !== 'fault_diagnosis' && (
                        <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          {FEATURE_MODE_OPTIONS.map((modeMeta) => {
                            const isSelected = activeSession.featureMode === modeMeta.id;
                            return (
                              <button
                                key={modeMeta.id}
                                type="button"
                                onClick={() => handleSwitchFeatureMode(activeSession.id, modeMeta.id)}
                                disabled={
                                  activeSession.workflowStage === 'parsing_log' ||
                                  activeSession.workflowStage === 'diagnosing'
                                }
                                className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer flex flex-col justify-between gap-2.5 ${
                                  isSelected
                                    ? 'border-[#334155] bg-white ring-1 ring-[#334155]/15'
                                    : 'border-[#e4e4e7] bg-white hover:border-[#94a3b8]'
                                }`}
                              >
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                                          isSelected
                                            ? 'bg-[#334155] text-white'
                                            : 'bg-[#f1f5f9] text-[#334155]'
                                        }`}
                                      >
                                        {modeMeta.id === 'knowledge_qa' ? (
                                          <BookOpen className="w-3.5 h-3.5" />
                                        ) : modeMeta.id === 'fault_diagnosis' ? (
                                          <ShieldCheck className="w-3.5 h-3.5" />
                                        ) : (
                                          <Compass className="w-3.5 h-3.5" />
                                        )}
                                      </span>
                                      <span className="text-xs font-bold text-[#18181b] whitespace-nowrap">
                                        {modeMeta.title}
                                      </span>
                                    </div>
                                    <span className="text-[11px] font-medium text-[#52525b] whitespace-nowrap shrink-0">
                                      {modeMeta.tagLabel}
                                    </span>
                                  </div>

                                  <p className="text-[11px] text-[#52525b] leading-relaxed">
                                    {modeMeta.description}
                                  </p>
                                </div>

                                <div className="pt-2 border-t border-[#f1f5f9] flex items-center justify-between text-[11px]">
                                  <span className={isSelected ? 'font-bold text-[#334155]' : 'text-[#71717a]'}>
                                    {isSelected
                                      ? modeMeta.id === 'exploration'
                                        ? '当前已选 · 敬请期待'
                                        : '当前已选'
                                      : modeMeta.id === 'exploration'
                                      ? '点击预览（敬请期待）'
                                      : `切换至${modeMeta.title}`}
                                  </span>
                                  {isSelected && <Check className="w-3.5 h-3.5 text-[#334155]" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* 探索模式：敬请期待卡片 */}
                      {msg.kind === 'exploration_notice' && (
                        <div className="w-full bg-white border border-[#e4e4e7] rounded-lg p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e4e4e7]">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#18181b]">
                              <Compass className="w-4 h-4 text-[#334155]" />
                              <span>探索模式 · 敬请期待</span>
                            </div>
                            <span className="text-[11px] font-medium text-[#52525b]">探索特性规划中</span>
                          </div>
                          <p className="text-xs text-[#52525b] leading-relaxed">
                            该模式将支持进入 AI 工作台、通过对话框方式自由探索多维度运维指标以及开展交互式运维场景推演。相关能力正在建设完善中，敬请期待。
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleSwitchFeatureMode(activeSession.id, 'knowledge_qa')}
                              className="px-3 py-1.5 rounded-md bg-[#334155] hover:bg-[#1e293b] text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                            >
                              使用知识问答（默认）
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSwitchFeatureMode(activeSession.id, 'fault_diagnosis')}
                              className="px-3 py-1.5 rounded-md border border-[#e4e4e7] bg-white hover:bg-[#f1f5f9] text-[#18181b] text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                            >
                              进入故障诊断流程
                            </button>
                          </div>
                        </div>
                      )}

                      {/* 对话内离线日志上传拖拽框（仅在故障诊断模式且待上传日志阶段显示） */}
                      {isLatestUploadDropzone && (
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
                                  点击选择本地离线日志，或直接拖拽文件至此窗口
                                </span>
                                <span className="text-[11px] text-[#71717a]">
                                  上传后将自动执行日志解码与特征索引，完成后进入步骤 2
                                </span>
                              </div>
                            </label>
                          </div>
                        )}

                      {/* 步骤 1：故障日志解析进度卡片 */}
                      {msg.kind === 'log_parse_progress' && msg.pipelineTaskId === activeSession.id && (
                        <div className="w-full bg-white border border-[#e4e4e7] rounded-lg p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[#e4e4e7]">
                            <span className="font-bold text-[#18181b] flex items-center gap-1.5">
                              {activeSession.workflowStage === 'parsing_log' ? (
                                <RefreshCw className="w-3.5 h-3.5 text-[#1d4ed8] animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a]" />
                              )}
                              <span>步骤 1 · 离线故障日志解析进度</span>
                            </span>
                            <span className="font-mono text-xs font-bold tabular-nums text-[#334155]">
                              {activeSession.logParseProgress}%
                            </span>
                          </div>

                          <div className="w-full bg-[#f1f5f9] h-1.5 rounded-full overflow-hidden">
                            <div
                              className="bg-[#334155] h-full transition-all duration-500 rounded-full"
                              style={{ width: `${activeSession.logParseProgress}%` }}
                            />
                          </div>

                          <div className="space-y-2">
                            {activeSession.logParseSteps.map((pStep) => {
                              const isRunning = pStep.status === 'running';
                              const isDone = pStep.status === 'done';
                              return (
                                <div
                                  key={pStep.id}
                                  className={`px-3 py-2 rounded-md border text-xs transition-colors ${
                                    isRunning
                                      ? 'border-[#93c5fd] bg-[#eff6ff]/60'
                                      : isDone
                                      ? 'border-[#e4e4e7] bg-[#fafafa]'
                                      : 'border-[#f1f5f9] bg-white opacity-60'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-2 font-semibold text-[#18181b]">
                                      {isRunning ? (
                                        <RefreshCw className="w-3.5 h-3.5 text-[#1d4ed8] animate-spin shrink-0" />
                                      ) : isDone ? (
                                        <Check className="w-3.5 h-3.5 text-[#16a34a] shrink-0" />
                                      ) : (
                                        <Clock className="w-3.5 h-3.5 text-[#71717a] shrink-0" />
                                      )}
                                      <span>{pStep.label}</span>
                                    </div>
                                    <span
                                      className={`text-[11px] font-semibold ${
                                        isRunning
                                          ? 'text-[#1d4ed8]'
                                          : isDone
                                          ? 'text-[#16a34a]'
                                          : 'text-[#71717a]'
                                      }`}
                                    >
                                      {isRunning ? '解析中' : isDone ? '已完成' : '等待中'}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#52525b] mt-1">{pStep.detail}</p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* 步骤 2：交互式故障信息清单（完成日志解析且对话提取槽位后展示） */}
                      {isLatestFaultCollector && (
                        <div className="w-full bg-white border border-[#e4e4e7] rounded-lg p-4 space-y-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#e4e4e7]">
                            <div>
                              <span className="text-xs font-bold text-[#18181b]">
                                步骤 2：故障信息清单（自动槽位提取与确认）
                              </span>
                              <p className="text-[11px] text-[#71717a] mt-0.5">
                                设备类型、故障设备、故障现象描述为必填；其余 5 项为选填，填写越全面定界越准确
                              </p>
                            </div>
                            <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                              <span
                                className={`font-semibold ${
                                  activeMissingReq.length === 0 ? 'text-[#16a34a]' : 'text-[#b91c1c]'
                                }`}
                              >
                                必填 {activeReqFilledCount}/{REQUIRED_FIELD_KEYS.length}
                              </span>
                              <span aria-hidden="true" className="text-[#d4d4d8]">|</span>
                              <span className="text-[#52525b] font-semibold">
                                选填 {activeOptFilledCount}/{OPTIONAL_FIELD_KEYS.length}
                              </span>
                            </div>
                          </div>

                          {msg.extractedSlotLabels && msg.extractedSlotLabels.length > 0 && (
                            <div className="px-3 py-2 rounded-md bg-[#f8fafc] border border-[#e4e4e7] text-[11px] text-[#334155]">
                              <span className="font-semibold">本轮对话自动提取并填充：</span>
                              <span>{msg.extractedSlotLabels.join('、')}</span>
                            </div>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            {(Object.keys(GUIDED_FIELD_OPTIONS) as Array<keyof FaultProfile>).map((fieldKey) => {
                              const meta = GUIDED_FIELD_OPTIONS[fieldKey];
                              const currentVal = activeSession.faultProfile[fieldKey];
                              const isLong = fieldKey === 'faultSymptom' || fieldKey === 'metricStatus';
                              const isFilled = currentVal.trim().length > 0;
                              return (
                                <div
                                  key={fieldKey}
                                  className={`${isLong ? 'md:col-span-2' : ''} space-y-1.5`}
                                >
                                  <div className="flex items-center justify-between text-xs">
                                    <label className="font-semibold text-[#18181b] flex items-center gap-1.5">
                                      <span>{meta.label}</span>
                                      {meta.required ? (
                                        <span className="text-[11px] font-semibold text-[#b91c1c]">* 必填</span>
                                      ) : (
                                        <span className="text-[11px] font-normal text-[#71717a]">选填</span>
                                      )}
                                    </label>
                                    <span
                                      className={`text-[11px] font-medium ${
                                        isFilled
                                          ? 'text-[#16a34a]'
                                          : meta.required
                                          ? 'text-[#b91c1c]'
                                          : 'text-[#71717a]'
                                      }`}
                                    >
                                      {isFilled ? '已填写' : meta.required ? '待填写' : '未填写'}
                                    </span>
                                  </div>

                                  {fieldKey === 'faultSymptom' ? (
                                    <textarea
                                      rows={2}
                                      value={currentVal}
                                      onChange={(e) =>
                                        handleUpdateFaultField(activeSession.id, fieldKey, e.target.value)
                                      }
                                      placeholder={meta.placeholder}
                                      className={`w-full px-3 py-1.5 text-xs bg-[#fafafa] border rounded-md text-[#18181b] placeholder:text-[#a1a1aa] focus:bg-white focus:border-[#334155] focus:outline-none resize-none ${
                                        meta.required && !isFilled ? 'border-[#fca5a5]' : 'border-[#e4e4e7]'
                                      }`}
                                    />
                                  ) : (
                                    <input
                                      type="text"
                                      value={currentVal}
                                      onChange={(e) =>
                                        handleUpdateFaultField(activeSession.id, fieldKey, e.target.value)
                                      }
                                      placeholder={meta.placeholder}
                                      className={`w-full px-3 py-1.5 text-xs bg-[#fafafa] border rounded-md text-[#18181b] placeholder:text-[#a1a1aa] focus:bg-white focus:border-[#334155] focus:outline-none ${
                                        meta.required && !isFilled ? 'border-[#fca5a5]' : 'border-[#e4e4e7]'
                                      }`}
                                    />
                                  )}

                                  <div className="flex flex-wrap gap-1.5">
                                    {meta.options.map((optVal, i) => {
                                      const isSelected = currentVal === optVal;
                                      return (
                                        <button
                                          key={i}
                                          type="button"
                                          onClick={() =>
                                            handleUpdateFaultField(activeSession.id, fieldKey, optVal)
                                          }
                                          className={`px-2 py-1 rounded text-[11px] border transition-colors cursor-pointer text-left ${
                                            isSelected
                                              ? 'bg-[#334155] text-white border-[#334155] font-semibold'
                                              : 'bg-white text-[#52525b] border-[#e4e4e7] hover:border-[#334155] hover:text-[#18181b]'
                                          }`}
                                        >
                                          {optVal}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="pt-2.5 border-t border-[#e4e4e7] flex flex-wrap items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-medium ${
                                activeMissingReq.length > 0
                                  ? 'text-[#b91c1c]'
                                  : activeMissingOpt.length === 0
                                  ? 'text-[#16a34a]'
                                  : 'text-[#52525b]'
                              }`}
                            >
                              {activeMissingReq.length > 0
                                ? `尚缺必填项：${activeMissingReq.join('、')}`
                                : activeMissingOpt.length > 0
                                ? `必填项已齐备（还可补充选填项：${activeMissingOpt.join('、')}）`
                                : '全部 8 项信息已完整填写，确认无误后即可开始诊断'}
                            </span>

                            <button
                              type="button"
                              onClick={() => handleTriggerDiagnosis(activeSession.id)}
                              disabled={activeMissingReq.length > 0}
                              className="px-4 py-1.5 rounded-md bg-[#334155] hover:bg-[#1e293b] disabled:bg-[#cbd5e1] disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>确认故障信息并开始诊断</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Agent 阶段式交互诊断进度面板 */}
                      {msg.kind === 'agent_progress' && msg.pipelineTaskId === activeSession.id && (
                        <div className="w-full bg-white border border-[#e4e4e7] rounded-lg p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-[#e4e4e7]">
                            <span className="font-bold text-[#18181b] flex items-center gap-1.5">
                              {activeSession.status === '分析中' ? (
                                <RefreshCw className="w-3.5 h-3.5 text-[#1d4ed8] animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a]" />
                              )}
                              <span>Agent 推理与分析进度</span>
                            </span>
                            <span className="font-mono text-xs font-bold tabular-nums text-[#334155]">
                              {activeSession.progress}%
                            </span>
                          </div>

                          <div className="w-full bg-[#f1f5f9] h-1.5 rounded-full overflow-hidden">
                            <div
                              className="bg-[#334155] h-full transition-all duration-500 rounded-full"
                              style={{ width: `${activeSession.progress}%` }}
                            />
                          </div>

                          <div className="space-y-2.5">
                            {activeSession.agentSteps.map((step) => {
                              const isRunning = step.status === 'running';
                              const isDone = step.status === 'done';
                              return (
                                <div
                                  key={step.id}
                                  className={`p-3 rounded-md border text-xs transition-colors ${
                                    isRunning
                                      ? 'border-[#93c5fd] bg-[#eff6ff]/60'
                                      : isDone
                                      ? 'border-[#e4e4e7] bg-[#fafafa]'
                                      : 'border-[#f1f5f9] bg-white opacity-60'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-2 font-semibold text-[#18181b]">
                                      {isRunning ? (
                                        <RefreshCw className="w-3.5 h-3.5 text-[#1d4ed8] animate-spin shrink-0" />
                                      ) : isDone ? (
                                        <Check className="w-3.5 h-3.5 text-[#16a34a] shrink-0" />
                                      ) : (
                                        <Clock className="w-3.5 h-3.5 text-[#71717a] shrink-0" />
                                      )}
                                      <span>{step.phase}</span>
                                    </div>

                                    <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#71717a]">
                                      <span>{step.actionLabel}</span>
                                      {step.timestamp && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span>{step.timestamp}</span>
                                        </>
                                      )}
                                      <span aria-hidden="true">·</span>
                                      <span
                                        className={`font-sans font-semibold ${
                                          isRunning
                                            ? 'text-[#1d4ed8]'
                                            : isDone
                                            ? 'text-[#16a34a]'
                                            : 'text-[#71717a]'
                                        }`}
                                      >
                                        {isRunning ? '执行中' : isDone ? '已完成' : '队列中'}
                                      </span>
                                    </div>
                                  </div>

                                  <p className="text-xs text-[#52525b] mt-1.5 leading-relaxed">{step.detail}</p>

                                  {isDone && step.finding && (
                                    <div className="mt-1.5 text-xs text-[#166534] font-medium">
                                      输出结论：{step.finding}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* 最终报告直接展示在对话框内 + 独立的相似案例推荐（相似度 >80%） */}
                      {msg.kind === 'result' && activeSession.hasReport && activeTaskObj && (() => {
                        const report = buildDiagnosisReportContent(activeTaskObj);
                        const similarCases = buildSimilarCases(activeTaskObj);
                        return (
                          <div className="w-full space-y-3.5">
                            <div className="w-full bg-white border border-[#e4e4e7] rounded-lg overflow-hidden">
                              <div className="px-4 py-3 border-b border-[#e4e4e7] bg-[#fafafa] flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs font-bold text-[#18181b]">
                                  <span>最终诊断报告（对话内完整呈现）</span>
                                  <span aria-hidden="true" className="text-[#d4d4d8]">·</span>
                                  <span className="text-[#16a34a] font-mono tabular-nums">
                                    置信度 {activeSession.confidence}%
                                  </span>
                                </div>

                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setActiveReportTask(activeTaskObj)}
                                    className="px-2.5 py-1 rounded border border-[#e4e4e7] bg-white hover:bg-[#f1f3f5] text-[#18181b] text-xs font-medium cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <Maximize2 className="w-3 h-3" />
                                    <span>全屏阅读</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleDispatchTicketFromSession(activeSession)}
                                    className="px-3 py-1 rounded bg-[#334155] hover:bg-[#1e293b] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>一键派发 pcare 工单</span>
                                  </button>
                                </div>
                              </div>

                              <div className="p-3 bg-[#f6f7f9]">
                                <StructuredDiagnosisReportView
                                  taskInput={activeTaskObj}
                                  report={report}
                                  compact={true}
                                  showExportActions={true}
                                  onNotify={(note) => setToastMessage(note)}
                                />
                              </div>
                            </div>

                            {/* 独立相似案例推荐模块（仅展示相似度 >80% 的历史现网案例） */}
                            {similarCases.length > 0 && (
                              <div className="w-full bg-white border border-[#e4e4e7] rounded-lg overflow-hidden">
                                <div className="px-4 py-3 border-b border-[#e4e4e7] bg-[#fafafa] flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 text-xs">
                                    <History className="w-4 h-4 text-[#334155]" />
                                    <span className="font-bold text-[#18181b]">相似案例推荐（相似度 &gt;80%）</span>
                                  </div>
                                  <span className="text-xs font-mono tabular-nums text-[#52525b]">
                                    共匹配 {similarCases.length} 个高相似现网闭环案例
                                  </span>
                                </div>

                                <div className="divide-y divide-[#e4e4e7]">
                                  {similarCases.map((item) => (
                                    <div
                                      key={item.id}
                                      className="p-4 hover:bg-[#fafafa] transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3"
                                    >
                                      <div className="space-y-1.5 min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2 text-xs">
                                          <span className="font-mono font-bold text-[#334155] tabular-nums">
                                            {item.id}
                                          </span>
                                          <span aria-hidden="true" className="text-[#d4d4d8]">·</span>
                                          <span className="font-mono font-bold text-[#16a34a] tabular-nums">
                                            相似度 {item.similarity.toFixed(1)}%
                                          </span>
                                          <span aria-hidden="true" className="text-[#d4d4d8]">·</span>
                                          <span className="text-[#52525b] truncate">{item.stationName}</span>
                                          <span aria-hidden="true" className="text-[#d4d4d8]">·</span>
                                          <span className="font-mono text-[11px] text-[#71717a] tabular-nums">
                                            {item.occurredAt}
                                          </span>
                                        </div>

                                        <div className="text-xs font-bold text-[#18181b] leading-snug">
                                          {item.title}
                                        </div>

                                        <div className="text-[11px] text-[#52525b]">
                                          <span className="font-semibold text-[#334155]">匹配特征：</span>
                                          <span>{item.matchedFeatures.join(' ｜ ')}</span>
                                        </div>

                                        <div className="text-[11px] text-[#52525b] leading-relaxed">
                                          <span className="font-semibold text-[#18181b]">根因与闭环效果：</span>
                                          <span>{item.rootCauseSummary} {item.resolutionEffect}</span>
                                        </div>
                                      </div>

                                      <div className="shrink-0 flex items-center">
                                        <button
                                          type="button"
                                          onClick={() => setActiveSimilarCase(item)}
                                          className="px-3 py-1.5 rounded-md border border-[#e4e4e7] bg-white hover:bg-[#f1f5f9] hover:border-[#334155] text-[#18181b] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                                        >
                                          <FileCode className="w-3.5 h-3.5 text-[#334155]" />
                                          <span>查看案例报告</span>
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* 快捷追问 / 问答示例 / 参考输入按钮 */}
                      {msg.quickOptions &&
                        msg.quickOptions.filter((opt) => {
                          if (opt.action === 'fill_composer') {
                            return activeSession.featureMode === 'fault_diagnosis' && activeSession.workflowStage === 'guiding_input';
                          }
                          if (opt.action === 'ask_qa') {
                            return activeSession.featureMode === 'knowledge_qa';
                          }
                          return true;
                        }).length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {msg.quickOptions
                              .filter((opt) => {
                                if (opt.action === 'fill_composer') {
                                  return activeSession.featureMode === 'fault_diagnosis' && activeSession.workflowStage === 'guiding_input';
                                }
                                if (opt.action === 'ask_qa') {
                                  return activeSession.featureMode === 'knowledge_qa';
                                }
                                return true;
                              })
                              .map((opt, idx) => (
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

            {/* 底部特性选择、状态引导与交互输入栏 */}
            <div className="border-t border-[#e4e4e7] bg-white px-4 py-3 space-y-2.5 shrink-0">
              {/* 对话特性选择器 + 当前模式提示 */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-[#52525b] whitespace-nowrap">特性选择：</span>
                  <div className="inline-flex items-center gap-1 p-1 bg-[#f1f3f5] rounded-md">
                    {FEATURE_MODE_OPTIONS.map((modeMeta) => {
                      const isActive = activeSession.featureMode === modeMeta.id;
                      const isBusy =
                        activeSession.workflowStage === 'parsing_log' ||
                        activeSession.workflowStage === 'diagnosing';
                      return (
                        <button
                          key={modeMeta.id}
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSwitchFeatureMode(activeSession.id, modeMeta.id)}
                          className={`px-2.5 py-1 rounded text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                            isActive
                              ? 'bg-white text-[#18181b] font-semibold shadow-2xs'
                              : 'text-[#52525b] hover:text-[#18181b]'
                          }`}
                        >
                          {modeMeta.id === 'knowledge_qa' ? (
                            <BookOpen className="w-3.5 h-3.5 text-[#334155]" />
                          ) : modeMeta.id === 'fault_diagnosis' ? (
                            <ShieldCheck className="w-3.5 h-3.5 text-[#334155]" />
                          ) : (
                            <Compass className="w-3.5 h-3.5 text-[#334155]" />
                          )}
                          <span>{modeMeta.title}</span>
                          <span className="text-[10px] text-[#71717a]">{modeMeta.tagLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-medium text-[#52525b]">
                    {activeSession.featureMode === 'knowledge_qa'
                      ? '知识问答：支持能源知识、常见问题、操作指引、告警处置及参数配置问答'
                      : activeSession.featureMode === 'exploration'
                      ? '探索模式：敬请期待（可先切换至知识问答或故障诊断）'
                      : activeSession.workflowStage === 'completed'
                      ? '诊断报告已展示在上方对话区，可继续追问或派发消缺工单'
                      : activeSession.workflowStage === 'diagnosing'
                      ? activeSession.stageText
                      : activeSession.workflowStage === 'parsing_log'
                      ? activeSession.stageText
                      : activeSession.workflowStage === 'awaiting_upload'
                      ? '步骤 1：请先上传离线故障日志，解析完成后引导输入故障现象'
                      : activeSession.workflowStage === 'guiding_input'
                      ? '步骤 2：请在下方输入故障现象描述（必填：设备类型、故障设备、故障现象描述）'
                      : activeMissingReq.length > 0
                      ? `步骤 2：请补全必填项（${activeMissingReq.join('、')}），已填写 ${activeFilledCount}/${TOTAL_GUIDED_FIELDS} 项`
                      : `步骤 2：必填项已齐备（已填 ${activeFilledCount}/${TOTAL_GUIDED_FIELDS} 项），可确认开始诊断`}
                  </span>

                  {activeSession.featureMode === 'fault_diagnosis' &&
                    activeSession.workflowStage === 'collecting_slots' &&
                    activeMissingReq.length === 0 && (
                      <button
                        type="button"
                        onClick={() => handleTriggerDiagnosis(activeSession.id)}
                        className="px-3 py-1 rounded bg-[#334155] hover:bg-[#1e293b] text-white font-semibold text-xs cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>确认并开始诊断</span>
                      </button>
                    )}
                </div>
              </div>

              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".log,.csv,.json,.zip,.bms_log,.can,.dat,.txt"
                  onChange={handleFileInputChange}
                />

                {activeSession.featureMode === 'fault_diagnosis' && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={activeSession.status === '分析中' || activeSession.workflowStage === 'parsing_log'}
                    title="上传离线日志"
                    className="h-10 px-3 rounded-md border border-[#e4e4e7] bg-[#fafafa] hover:bg-[#f1f5f9] disabled:opacity-50 text-[#334155] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Paperclip className="w-4 h-4" />
                    <span className="hidden sm:inline">上传日志</span>
                  </button>
                )}

                <textarea
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  disabled={
                    activeSession.featureMode === 'exploration' ||
                    activeSession.status === '分析中' ||
                    activeSession.workflowStage === 'parsing_log'
                  }
                  rows={2}
                  placeholder={
                    activeSession.featureMode === 'exploration'
                      ? '探索模式敬请期待，请切换至「知识问答」或「故障诊断」模式...'
                      : activeSession.featureMode === 'knowledge_qa'
                      ? '请输入能源知识、常见问题、操作指引、告警 ID（如 ALM-PCS-OV-108）或参数配置问题（Enter 发送）...'
                      : activeSession.workflowStage === 'parsing_log'
                      ? '步骤 1 离线故障日志正在解析中，解析完成后可输入故障现象描述...'
                      : activeSession.status === '已完成'
                      ? '可继续追问本次诊断结论、排除逻辑或现场处置细节（Enter 发送）...'
                      : '请描述设备类型、故障设备、故障发生时间、具体现象、组件型号、告警ID、故障发生时设备状态及指标（Enter 发送）...'
                  }
                  className="flex-1 px-3 py-2 text-xs bg-[#fafafa] border border-[#e4e4e7] rounded-md text-[#18181b] placeholder:text-[#a1a1aa] focus:bg-white focus:border-[#334155] focus:outline-none resize-none leading-relaxed disabled:opacity-60"
                />

                <button
                  type="button"
                  onClick={() => handleSendMessage()}
                  disabled={
                    activeSession.featureMode === 'exploration' ||
                    activeSession.status === '分析中' ||
                    activeSession.workflowStage === 'parsing_log' ||
                    !composerText.trim()
                  }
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

      {/* 标准化现网离线诊断报告全屏弹窗（可选全屏视图） */}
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

      {/* 相似案例详情与历史诊断报告弹窗 */}
      {activeSimilarCase && (
        <SimilarCaseDetailModal
          item={activeSimilarCase}
          onClose={() => setActiveSimilarCase(null)}
          onNotify={(msg) => setToastMessage(msg)}
        />
      )}
    </div>
  );
};

// =========================================================================
// 相似案例详情与历史诊断报告弹窗组件
// =========================================================================

interface SimilarCaseDetailModalProps {
  item: SimilarCaseItem;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const SimilarCaseDetailModal: React.FC<SimilarCaseDetailModalProps> = ({
  item,
  onClose,
  onNotify
}) => {
  const report = buildDiagnosisReportContent(item.taskSnapshot);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
      <div className="bg-[#f6f7f9] rounded-xl shadow-2xl border border-[#e4e4e7] w-full max-w-[1080px] max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="px-5 py-3 bg-white border-b border-[#e4e4e7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <History className="w-5 h-5 text-[#334155] shrink-0" />
            <span className="font-mono text-xs font-bold text-[#334155] bg-[#f1f3f5] px-2 py-0.5 rounded border border-[#e4e4e7] tabular-nums">
              {item.id}
            </span>
            <span className="font-mono text-xs font-bold text-[#16a34a] tabular-nums shrink-0">
              相似度 {item.similarity.toFixed(1)}%
            </span>
            <span className="text-sm font-bold text-[#18181b] truncate">
              {item.title}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#52525b] hover:text-[#18181b] hover:bg-[#f1f3f5] rounded-md transition-colors cursor-pointer"
            title="关闭案例详情"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 bg-white border-b border-[#e4e4e7] text-xs space-y-1 shrink-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#52525b]">
            <span>
              <strong className="text-[#18181b]">参考局点：</strong>
              {item.stationName}
            </span>
            <span>
              <strong className="text-[#18181b]">故障设备：</strong>
              {item.targetDevice}
            </span>
            <span className="font-mono tabular-nums">
              <strong className="font-sans text-[#18181b]">发生时间：</strong>
              {item.occurredAt}
            </span>
          </div>
          <div className="text-[#52525b]">
            <strong className="text-[#18181b]">匹配依据：</strong>
            {item.matchedFeatures.join(' ｜ ')}
          </div>
          <div className="text-[#166534]">
            <strong>历史现场闭环验证效果：</strong>
            {item.resolutionEffect}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <StructuredDiagnosisReportView
            taskInput={item.taskSnapshot}
            report={report}
            showExportActions={true}
            onNotify={onNotify}
          />
        </div>

        <div className="px-6 py-3 bg-white border-t border-[#e4e4e7] flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-[#52525b]">
            该历史案例已完成现场消缺与长周期运行复验，可作为本次故障处置参考
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-[#334155] hover:bg-[#1e293b] text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
          >
            关闭案例详情
          </button>
        </div>
      </div>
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

        <div className="flex-1 overflow-y-auto">
          <StructuredDiagnosisReportView
            taskInput={task}
            report={report}
            showExportActions={true}
            onNotify={(msg) => setModalNotice(msg)}
          />
        </div>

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
