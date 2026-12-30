/**
 * Proactive O&M Operations Workbench - Core Type Definitions & Thresholds
 */

// 优先级枚举
export type PriorityLevel = '高' | '中' | '低';

// 工单状态 (以 pcare 为准)
export type TicketStatus = '待受理' | '处理中' | '挂起中' | '待验收' | '已完成';

// 风险类型
export type RiskType = '预警' | '告警';

// 风险状态
export type RiskStatus = '待处理' | '已转工单' | '已忽略' | '已消除';

// 作业类型 (例行作业)
export type TaskType = '巡检' | '整改';

// 作业状态
export type TaskStatus = '待执行' | '执行中' | '已完成' | '已超期';

// 作业周期
export type TaskPeriod = '日' | '周' | '月' | '季';

// 运行策略 (长期配置)
export type OperationStrategy = 'TOU削峰填谷' | '最大自发自用' | '全额上网' | '需量控制/备用';

// 实时状态 (物理当下状态)
export type RealTimeStatus = '充电' | '放电' | '待机' | '故障';

// 工单定义 (pcare 数据源)
export interface TicketItem {
  id: string; // 工单号，如 PC-20260825-001
  title: string; // 工单摘要
  priority: PriorityLevel; // 优先级
  riskScore: number; // 风险分 0-100 (主动运维平台评估)
  stationId: string; // 电站ID
  stationName: string; // 关联电站名
  region: string; // 区域 (苏北, 苏南, 浙北等)
  assignee: string; // 责任人
  createdAt: string; // 创建时间
  slaRemainingHours: number; // SLA 剩余小时数 (负数表示已超时)
  slaDeadline: string; // SLA 截止时间
  status: TicketStatus; // pcare 流程状态
  deviceCode?: string; // 设备位号 (如 2#储能集装箱-PCS-03)
  description?: string; // 故障现象与分析
  suggestedAction?: string; // 专家系统建议动作
  linkedRiskId?: string; // 关联的主动运维平台风险ID
  logs?: Array<{
    time: string;
    operator: string;
    action: string;
    note?: string;
  }>;
}

// 风险定义 (主动运维平台分析产出)
export interface RiskItem {
  id: string; // 风险编号，如 R-20260825-101
  title: string; // 风险标题/特征描述
  type: RiskType; // 告警 (已发生越限) / 预警 (预测潜在故障)
  riskScore: number; // 风险分 0-100
  priority: PriorityLevel; // 优先级
  region: string; // 区域
  stationId: string; // 电站ID
  stationName: string; // 电站名称
  assignee: string; // 责任人
  status: RiskStatus; // 待处理 / 已转工单 / 已忽略 / 已消除
  discoveredAt: string; // 发现时间
  category: string; // 风险类别 (电池热失控前兆, PCS过温, SOC离散度过大, 绝缘阻抗下降)
  confidence?: number; // 预测置信度 (0-100%)
  symptomDetail?: string; // 现象详述
  evidence?: {
    metric: string;
    value: string;
    threshold: string;
    trend: string;
  };
  linkedTicketId?: string; // 已转工单的工单号 (双向链接)
}

// 例行作业定义
export interface RoutineTaskItem {
  id: string; // 任务编号，如 TK-20260825-01
  name: string; // 任务名称
  taskType: TaskType; // 巡检 / 整改
  stationId: string; // 关联电站
  stationName: string; // 关联电站名
  region: string; // 区域
  assignee: string; // 责任人
  status: TaskStatus; // 待执行 / 执行中 / 已完成 / 已超期
  deadline: string; // 截止时间
  period: TaskPeriod; // 周期 (日 / 周 / 月)
  progress: number; // 进度百分比 (0-100)
  itemsTotal: number; // 检查项总数
  itemsCompleted: number; // 已检查项
  defectFound?: number; // 发现缺陷数
  overdueHours?: number; // 超期小时数
  description?: string;
}

// 放电统计每日数据 (近 14 天)
export interface DailyDischargeStat {
  date: string; // 日期 MM-DD
  dischargeCount: number; // 日放电次数
  dischargeEnergyMWh: number; // 放电电量 (MWh)
  chargeEnergyMWh: number; // 充电电量 (MWh)
  efficiencyRate: number; // 综合转换效率 %
}

// 运营指标全局概览
export interface OperationsMetrics {
  cloudRate: {
    percentage: number; // 上云率 %
    connectedStations: number; // 已接入电站数
    totalStations: number; // 总电站数
    dailyChange: number; // 较昨日变化 %
  };
  powerOnRate: {
    percentage: number; // 上电率 %
    monitoredStations: number; // 当前上电电站数
    connectedStations: number; // 已接入电站数
    offlineStations: number; // 离线/检修数
    dailyChange: number; // 较昨日变化 %
  };
  dischargeSummary: {
    todayCount: number; // 今日放电次数
    todayEnergyMWh: number; // 今日放电电量 MWh
    dailyTrend: DailyDischargeStat[];
  };
  strategyDistribution: Array<{
    name: OperationStrategy;
    count: number;
    percentage: number;
    color: string;
  }>;
  realtimeStatusDistribution: Array<{
    name: RealTimeStatus;
    count: number;
    percentage: number;
    color: string;
  }>;
  regionalRiskTop5: Array<{
    region: string;
    warningCount: number; // 预警数
    alarmCount: number; // 告警数
    total: number;
  }>;
}

// 运维诊断 Skill (技能/机理模型) 规格定义
export interface OperationSkill {
  id: string; // 技能唯一标识
  name: string; // 技能名称
  code: string; // 技能编号，如 SKILL-BMS-THERMAL-01
  version: string; // 版本号，如 v2.4.0
  category: '安全防护' | 'SLA履约' | '电池诊断' | '设备体检' | '能效与调度' | '自定义Skill';
  description: string; // 技能概述
  author: string; // 编写专家/机构
  targetDomain: string; // 适用业务域
  rulesCount: number; // 规则数
  triggerConditions: string[]; // 触发诊断规则条件
  diagnosticLogic: string; // 核心诊断推理逻辑
  outputSections: string[]; // 产出报告章节
  skillContentRaw?: string; // 上传的 Skill 原始内容 (Markdown/YAML/JSON)
  isCustom?: boolean; // 是否为用户上传/创建的自定义 Skill
  createdAt?: string; // 创建时间
}

// 报告模板定义
export interface ReportTemplate {
  id: string; // 模板唯一ID
  name: string; // 模板名称
  code: string; // 模板代码
  category: '运营周报' | '月度白皮书' | '季度评估' | '单站深度体检' | '安全合规专项' | '自定义专属专项' | 'AI生成模板' | 'Skill专属专项';
  description: string; // 模板简介
  tag: '推荐' | '高频' | '管理层专报' | '技术专刊' | '安全专项' | '自定义' | 'AI生成' | 'Skill报告' | '机理Skill';
  estimatedTime: string; // 预估生成耗时
  targetAudience: string; // 适用对象
  sections: string[]; // 包含的核心章节
  presetPeriod: 'week' | 'month' | 'quarter' | 'custom';
  defaultTitleTemplate: string; // 默认标题模板
  coverColor: string; // 封面主色调
  htmlTemplate?: string; // 用户上传或自定义的 HTML 格式模板源码
  isCustom?: boolean; // 是否为用户自定义创建的模板
  isSkillTemplate?: boolean; // 是否为 Skill 衍生模板
  associatedSkillId?: string; // 关联的 Skill ID
  sourceSkillId?: string; // 关联的 Skill ID (如果是从 Skill 生成)
}

// 报告生成任务定义
export interface ReportScheduleConfig {
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom_cron'; // 调度周期
  executionTime: string; // 执行时刻，如 '08:00'
  dayOfWeek?: number; // 1~7 (周一到周日)
  dayOfMonth?: number; // 1~31 (每月几号)
  cronExpression?: string; // 如 '0 8 * * 1'
  cronSummary: string; // 易读描述，如 '每周一 08:00 自动执行'
  dataWindow: 'previous_cycle' | 'recent_24h' | 'recent_7d' | 'recent_30d' | 'current_month_to_date'; // 数据回溯范围
  isActive: boolean; // 调度是否启用中
  nextExecutionTime?: string; // 下次调度时间
  lastExecutionTime?: string; // 上次执行时间
  executionCount?: number; // 累计触发次数
  notifyChannels?: ('email' | 'dingtalk' | 'wecom' | 'system')[]; // 自动推送通道
  recipients?: string; // 接收人 / 群组
}

export interface ReportGenerationTask {
  id: string; // 任务编号，如 RPT-TASK-20260830-01
  taskType: 'once' | 'periodic'; // 任务类型：一次性任务 | 周期性任务
  templateId: string; // 使用的模板 ID
  templateName: string; // 模板名称
  reportTitle: string; // 生成的报告标题
  periodType: 'week' | 'month' | 'quarter' | 'custom';
  dateRange: string; // 统计周期，如 2026-08-24 ~ 2026-08-30
  scope: string; // 统计范围，如 华东一区 (484座电站)
  creator: string; // 创建人
  createdAt: string; // 创建时间
  completedAt?: string; // 完成时间
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number; // 进度百分比 0-100
  stepLog: string; // 当前执行阶段日志
  fileFormat: 'HTML' | 'PDF' | 'EXCEL';
  fileSize?: string; // 文件大小，如 1.4 MB
  htmlContent?: string; // 生成的 HTML 完整源码
  associatedSkillId?: string;
  associatedSkillName?: string;
  scheduleConfig?: ReportScheduleConfig; // 周期性任务特有配置
  skillMeta?: {
    skillId: string;
    skillName: string;
    matchedRulesCount: number;
    diagnosticConclusion: string;
  };
  config?: {
    includeAiInsights: boolean; // 是否包含 AI 诊断分析与建议
    includeDischargeDetails: boolean; // 包含充放电效益明细
    includeSlaTickets: boolean; // 包含 SLA 工单履约分析
    includeRiskMatrix: boolean; // 包含时序机理预警特征矩阵
    includeRoutineTasks: boolean; // 包含例行作业整改清单
  };
}

// 路由与页面状态定义
export type ActiveView = 
  | 'workbench' 
  | 'ticket_process' 
  | 'ticket_detail'
  | 'risk_detail' 
  | 'task_process'
  // 风险与告警
  | 'screen_posture'
  | 'page_risk_center'
  | 'alarm_current'
  | 'alarm_history'
  | 'alarm_push_config'
  | 'warning_current'
  | 'warning_push_config'
  // 分析诊断
  | 'health_inspection'
  | 'ai_diagnosis'
  | 'analysis_perf'
  | 'analysis_config'
  // 资产管理 assets
  | 'device_management'
  | 'device_upgrade'
  | 'station_management'
  // 运维处置
  | 'risk_tasks'
  | 'page_ticket_center'
  | 'page_task_center'
  // BI报告
  | 'page_dashboard'
  | 'page_report_center';

// 领域切换定义
export type UserDomain = 'storage' | 'charging';

// 充电领域告警级别
export type ChargingAlarmSeverity = '紧急' | '重要' | '次要' | '提示';

// 充电领域告警处理状态
export type ChargingAlarmProcessStatus = '待派单' | '待受理' | '处理中' | '挂起中' | '待验收' | '已闭环';

// 充电领域告警操作记录
export interface ChargingAlarmLog {
  time: string;
  operator: string;
  action: string;
  note?: string;
}

// 充电领域告警记录定义
export interface ChargingAlarmItem {
  id: string; // 告警编号，如 ALM-CG-20260825-001
  title: string; // 告警名称
  severity: ChargingAlarmSeverity; // 告警级别
  category: string; // 故障类别 (充电模块故障 / 枪温过温保护 / 绝缘检测异常 / 通信中断 / 接触器粘连 / 电网电压异常)
  stationId: string; // 场站ID
  stationName: string; // 场站名称
  regionDept: string; // 地区部 (如 华东地区部)
  representativeOffice: string; // 代表处 (如 江苏代表处)
  region: string; // 所属地市
  chargerCode: string; // 充电桩号，如 SC-01 / DC-120kW-04
  connectorCode: string; // 枪口编号，如 A枪 / B枪
  occurredAt: string; // 发生时间
  durationHours: number; // 持续时长 (小时，已闭环时为闭环总耗时参考)
  closedAt?: string; // 闭环时间
  resolutionMinutes?: number; // 实际闭环耗时 (分钟)
  pcareTicketId?: string; // 关联 pcare 问题单号
  assignee: string; // 责任人
  processStatus: ChargingAlarmProcessStatus; // 处理状态
  currentProgress: string; // 当前进展/当前状态描述
  progressUpdatedAt: string; // 进展更新时间
  metricEvidence?: {
    metric: string;
    value: string;
    threshold: string;
  };
  symptomDetail?: string; // 故障现象说明
  logs: ChargingAlarmLog[]; // 处理记录时间线
}

// 阈值常量配置 (可在 mock 中统一读取与调整)
export const CONFIG_THRESHOLDS = {
  HIGH_RISK_SCORE_MIN: 80, // 风险分 >= 80 为高风险
  SLA_URGENT_HOURS: 4, // SLA 剩余 < 4h 为临期预警 (橙色)
  SLA_EXPIRED_HOURS: 0, // SLA <= 0h 为已超时 (深红 + 行微红)
  CURRENT_REGION: '华东一区 (江苏/苏北/苏南)',
  CURRENT_USER_NAME: '张伟',
  CURRENT_USER_ROLE: '区域运维负责人',
  CURRENT_USER_AVATAR: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
};
