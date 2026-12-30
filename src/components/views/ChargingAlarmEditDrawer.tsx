import React, { useState, useEffect } from 'react';
import {
  X,
  FileText,
  User,
  Clock,
  MapPin,
  Cpu,
  AlertTriangle,
  CheckCircle2,
  History,
  Save,
  Lock,
} from 'lucide-react';
import {
  ChargingAlarmItem,
  ChargingAlarmProcessStatus,
  ChargingAlarmSeverity,
} from '../../types';
import {
  CHARGING_OPS_TEAM,
  CHARGING_ALL_STATUSES,
  CHARGING_PROGRESS_PRESETS,
} from '../../mock/chargingData';

interface ChargingAlarmEditDrawerProps {
  alarm: ChargingAlarmItem | null;
  onClose: () => void;
  onSave: (
    alarmId: string,
    updates: {
      pcareTicketId?: string;
      processStatus: ChargingAlarmProcessStatus;
      assignee: string;
      currentProgress: string;
    }
  ) => void;
}

const getSeverityClass = (severity: ChargingAlarmSeverity) => {
  switch (severity) {
    case '紧急':
      return 'bg-[#FFF1F0] text-[#CF1322] border-[#FFA39E]';
    case '重要':
      return 'bg-[#FFFBE6] text-[#AD6800] border-[#FFE58F]';
    case '次要':
    case '提示':
    default:
      return 'bg-[#F5F5F5] text-[#595959] border-[#E8E8E8]';
  }
};

const getStatusClass = (status: ChargingAlarmProcessStatus) => {
  if (status === '已闭环') {
    return 'bg-[#F6FFED] text-[#389E0D] border-[#B7EB8F]';
  }
  if (status === '处理中') {
    return 'bg-[#E6F7FF] text-[#096DD9] border-[#91D5FF]';
  }
  return 'bg-[#F5F5F5] text-[#595959] border-[#E8E8E8]';
};

export const ChargingAlarmEditDrawer: React.FC<ChargingAlarmEditDrawerProps> = ({
  alarm,
  onClose,
  onSave,
}) => {
  const [pcareTicketId, setPcareTicketId] = useState('');
  const [processStatus, setProcessStatus] = useState<ChargingAlarmProcessStatus>('待派单');
  const [assignee, setAssignee] = useState('');
  const [currentProgress, setCurrentProgress] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (alarm) {
      setPcareTicketId(alarm.pcareTicketId || '');
      setProcessStatus(alarm.processStatus);
      setAssignee(alarm.assignee);
      setCurrentProgress(alarm.currentProgress);
      setErrorMsg(null);
    }
  }, [alarm]);

  if (!alarm) return null;

  const isClosedReadOnly = alarm.processStatus === '已闭环';
  const isClosingTransition = !isClosedReadOnly && processStatus === '已闭环';

  const hasChanges =
    !isClosedReadOnly &&
    ((pcareTicketId.trim() || undefined) !== (alarm.pcareTicketId?.trim() || undefined) ||
      processStatus !== alarm.processStatus ||
      assignee !== alarm.assignee ||
      currentProgress.trim() !== alarm.currentProgress.trim());

  const handleGeneratePcare = () => {
    const suffix = String(Math.floor(100 + Math.random() * 899));
    setPcareTicketId(`PC-CG-20260825-${suffix}`);
    setErrorMsg(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isClosedReadOnly) return;
    if (!currentProgress.trim()) {
      setErrorMsg('请填写当前进展或处置状态说明');
      return;
    }
    if (!assignee.trim()) {
      setErrorMsg('请选择责任人');
      return;
    }
    onSave(alarm.id, {
      pcareTicketId: pcareTicketId.trim() || undefined,
      processStatus,
      assignee: assignee.trim(),
      currentProgress: currentProgress.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={isClosedReadOnly ? '查看已闭环告警' : '编辑充电告警'}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/25 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />

      {/* Right Floating Drawer */}
      <aside className="absolute right-0 top-0 bottom-0 w-full max-w-[540px] bg-white shadow-2xl border-l border-[#E8E8E8] flex flex-col animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#E8E8E8] bg-[#FAFAFA] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span className="font-mono text-xs text-[#595959] bg-white border border-[#E8E8E8] px-1.5 py-0.5 rounded">
                {alarm.id}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded border font-medium ${getSeverityClass(alarm.severity)}`}>
                {alarm.severity}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded border font-medium ${getStatusClass(alarm.processStatus)}`}>
                {alarm.processStatus}
              </span>
              {isClosedReadOnly && (
                <span className="inline-flex items-center gap-1 text-xs text-[#8C8C8C]">
                  <Lock className="w-3 h-3" />
                  只读归档
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold text-[#1F1F1F] leading-snug">
              {alarm.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#8C8C8C] hover:text-[#1F1F1F] hover:bg-[#EFEFEF] transition-colors cursor-pointer shrink-0"
            aria-label="关闭抽屉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form id="charging-alarm-edit-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Structured Asset & Location Summary */}
          <section className="rounded border border-[#E8E8E8] bg-[#FAFAFA] p-3.5 space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              <div className="flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#8C8C8C] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[#8C8C8C]">地区部 / 代表处</div>
                  <div className="text-[#262626] font-medium">
                    {alarm.regionDept} · {alarm.representativeOffice}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#8C8C8C] mt-0.5 shrink-0 opacity-0" />
                <div className="min-w-0">
                  <div className="text-[#8C8C8C]">场站</div>
                  <div className="text-[#262626] font-medium truncate" title={alarm.stationName}>
                    {alarm.stationName}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#8C8C8C] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[#8C8C8C]">设备 (桩号 / 枪口)</div>
                  <div className="font-mono text-[#262626] font-medium">
                    {alarm.chargerCode} · {alarm.connectorCode}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#8C8C8C] mt-0.5 shrink-0" />
                <div>
                  <div className="text-[#8C8C8C]">
                    {isClosedReadOnly ? '闭环时间 / 耗时' : '发生时间 / 持续'}
                  </div>
                  {isClosedReadOnly && alarm.closedAt ? (
                    <div className="font-mono text-[#389E0D] font-medium">
                      {alarm.closedAt.slice(5)} · {alarm.resolutionMinutes ?? Math.round(alarm.durationHours * 60)} 分钟
                    </div>
                  ) : (
                    <div className={`font-mono font-medium ${alarm.durationHours >= 24 ? 'text-[#CF1322]' : 'text-[#262626]'}`}>
                      {alarm.occurredAt.slice(5)} · {alarm.durationHours.toFixed(1)}h
                      {alarm.durationHours >= 24 && <span className="ml-1 font-sans text-[11px]">(超时)</span>}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {alarm.metricEvidence && (
              <div className="pt-2 border-t border-[#E8E8E8] flex items-center justify-between gap-2">
                <span className="text-[#8C8C8C]">越限指标证据</span>
                <span className="font-mono text-[#262626]">
                  {alarm.metricEvidence.metric}{' '}
                  <strong className="text-[#CF1322]">{alarm.metricEvidence.value}</strong>
                  <span className="text-[#8C8C8C] ml-1.5">(阈值 {alarm.metricEvidence.threshold})</span>
                </span>
              </div>
            )}

            {alarm.symptomDetail && (
              <p className="pt-2 border-t border-[#E8E8E8] text-[#595959] leading-relaxed">
                {alarm.symptomDetail}
              </p>
            )}
          </section>

          {/* Read-only view for closed alarms vs Editable form for active alarms */}
          {isClosedReadOnly ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1F1F1F]">闭环归档信息</h3>
                <span className="text-xs text-[#8C8C8C]">已闭环告警不支持编辑</span>
              </div>
              <div className="border border-[#E8E8E8] rounded divide-y divide-[#F0F0F0] text-xs">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#8C8C8C]">pcare 问题单号</span>
                  <span className="font-mono text-[#262626] font-medium">
                    {alarm.pcareTicketId || '未关联'}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#8C8C8C]">处理状态</span>
                  <span className="inline-flex items-center gap-1 text-[#389E0D] font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    已闭环
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#8C8C8C]">责任人</span>
                  <span className="text-[#262626] font-medium">{alarm.assignee}</span>
                </div>
                <div className="px-3.5 py-2.5 space-y-1">
                  <div className="text-[#8C8C8C]">闭环结论 / 最终进展</div>
                  <p className="text-[#262626] leading-relaxed">{alarm.currentProgress}</p>
                </div>
              </div>
            </section>
          ) : (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#1F1F1F]">处置信息编辑</h3>
                <span className="text-xs text-[#8C8C8C]">
                  上次更新：<span className="font-mono">{alarm.progressUpdatedAt}</span>
                </span>
              </div>

              {/* PCare Ticket ID */}
              <div>
                <label htmlFor="pcare-ticket-input" className="flex items-center gap-1.5 text-xs font-medium text-[#262626] mb-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#8C8C8C]" />
                  <span>pcare 问题单号</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="pcare-ticket-input"
                    type="text"
                    value={pcareTicketId}
                    onChange={(e) => setPcareTicketId(e.target.value)}
                    placeholder="例如：PC-CG-20260825-021"
                    className="flex-1 px-3 py-2 text-sm font-mono rounded border border-[#D9D9D9] bg-white text-[#1F1F1F] focus:border-[#1890FF] focus:ring-1 focus:ring-[#1890FF]/20 outline-hidden transition-colors"
                  />
                  {!pcareTicketId.trim() ? (
                    <button
                      type="button"
                      onClick={handleGeneratePcare}
                      className="px-3 py-2 rounded border border-[#1890FF] bg-white text-[#1890FF] hover:bg-[#E6F7FF] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer"
                    >
                      生成单号
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPcareTicketId('')}
                      className="px-2.5 py-2 rounded border border-[#E8E8E8] bg-[#FAFAFA] text-[#595959] hover:text-[#CF1322] hover:border-[#FFA39E] text-xs whitespace-nowrap transition-colors cursor-pointer"
                    >
                      解绑
                    </button>
                  )}
                </div>
              </div>

              {/* Process Status */}
              <div>
                <span className="block text-xs font-medium text-[#262626] mb-1.5">处理状态</span>
                <div className="grid grid-cols-3 gap-2">
                  {CHARGING_ALL_STATUSES.map((statusOption) => {
                    const selected = processStatus === statusOption;
                    return (
                      <button
                        key={statusOption}
                        type="button"
                        onClick={() => setProcessStatus(statusOption)}
                        className={`px-2.5 py-1.5 rounded border text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1 ${
                          selected
                            ? statusOption === '已闭环'
                              ? 'border-[#52C41A] bg-[#F6FFED] text-[#389E0D]'
                              : 'border-[#1890FF] bg-[#E6F7FF] text-[#096DD9]'
                            : 'border-[#E8E8E8] bg-white text-[#595959] hover:border-[#BFBFBF] hover:bg-[#FAFAFA]'
                        }`}
                      >
                        {statusOption}
                      </button>
                    );
                  })}
                </div>
                {isClosingTransition && (
                  <div className="mt-2 px-3 py-2 rounded bg-[#F6FFED] border border-[#B7EB8F] text-[#389E0D] text-xs flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>保存后将归档至「已闭环」列表，闭环后不可再编辑。</span>
                  </div>
                )}
              </div>

              {/* Assignee */}
              <div>
                <label htmlFor="charging-assignee-select" className="flex items-center gap-1.5 text-xs font-medium text-[#262626] mb-1.5">
                  <User className="w-3.5 h-3.5 text-[#8C8C8C]" />
                  <span>责任人</span>
                </label>
                <select
                  id="charging-assignee-select"
                  value={assignee}
                  onChange={(e) => setAssignee(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded border border-[#D9D9D9] bg-white text-[#1F1F1F] focus:border-[#1890FF] focus:ring-1 focus:ring-[#1890FF]/20 outline-hidden transition-colors cursor-pointer"
                >
                  {CHARGING_OPS_TEAM.map((member) => (
                    <option key={member} value={member}>
                      {member}
                    </option>
                  ))}
                  {!CHARGING_OPS_TEAM.includes(assignee) && assignee && (
                    <option value={assignee}>{assignee}</option>
                  )}
                </select>
              </div>

              {/* Current Progress */}
              <div>
                <label htmlFor="charging-progress-textarea" className="block text-xs font-medium text-[#262626] mb-1.5">
                  当前状态 / 最新进展
                </label>
                <textarea
                  id="charging-progress-textarea"
                  rows={3}
                  value={currentProgress}
                  onChange={(e) => {
                    setCurrentProgress(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="填写现场排查进度、备件状态、预计恢复时间或闭环结论..."
                  className="w-full px-3 py-2 text-sm rounded border border-[#D9D9D9] bg-white text-[#1F1F1F] focus:border-[#1890FF] focus:ring-1 focus:ring-[#1890FF]/20 outline-hidden transition-colors resize-none leading-relaxed"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CHARGING_PROGRESS_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setCurrentProgress(preset);
                        setErrorMsg(null);
                      }}
                      className="px-2 py-1 text-[11px] rounded border border-[#E8E8E8] bg-[#FAFAFA] hover:border-[#1890FF] hover:text-[#1890FF] text-[#595959] text-left transition-colors cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <div className="px-3 py-2 rounded bg-[#FFF1F0] border border-[#FFA39E] text-[#CF1322] text-xs">
                  {errorMsg}
                </div>
              )}
            </section>
          )}

          {/* Processing Logs Timeline */}
          <section className="pt-4 border-t border-[#E8E8E8]">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#1F1F1F] mb-3">
              <History className="w-4 h-4 text-[#8C8C8C]" />
              <span>处理记录时间线</span>
              <span className="text-xs font-normal text-[#8C8C8C] tabular-nums">({alarm.logs.length})</span>
            </div>
            <div className="space-y-3 pl-2 border-l-2 border-[#E8E8E8] ml-1.5">
              {alarm.logs.map((log, idx) => (
                <div key={`${log.time}-${idx}`} className="relative pl-4 text-xs">
                  <span
                    className={`absolute -left-[5px] top-1.5 w-2 h-2 rounded-full ${
                      idx === 0 ? 'bg-[#1890FF]' : 'bg-[#BFBFBF]'
                    }`}
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[#8C8C8C]">{log.time}</span>
                    <span className="font-medium text-[#262626]">{log.operator}</span>
                    <span className="text-[#595959]">{log.action}</span>
                  </div>
                  {log.note && (
                    <p className="mt-1 text-[#595959] bg-[#FAFAFA] border border-[#F0F0F0] rounded px-2.5 py-1.5 leading-relaxed">
                      {log.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E8E8E8] bg-[#FAFAFA] flex items-center justify-between shrink-0">
          {isClosedReadOnly ? (
            <>
              <span className="text-xs text-[#8C8C8C]">已闭环告警仅支持查看历史记录</span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded border border-[#D9D9D9] bg-white text-[#262626] hover:bg-[#F5F5F5] text-sm transition-colors cursor-pointer"
              >
                关闭
              </button>
            </>
          ) : (
            <>
              <div className="text-xs text-[#8C8C8C]">
                {hasChanges ? '有未保存的修改' : '当前内容已保存'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded border border-[#D9D9D9] bg-white text-[#595959] hover:text-[#1F1F1F] hover:bg-[#F5F5F5] text-sm transition-colors cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  form="charging-alarm-edit-form"
                  disabled={!hasChanges}
                  className={`px-4 py-1.5 rounded text-sm font-medium flex items-center gap-1.5 transition-colors ${
                    hasChanges
                      ? 'bg-[#1890FF] hover:bg-[#096DD9] text-white cursor-pointer'
                      : 'bg-[#F5F5F5] border border-[#E8E8E8] text-[#BFBFBF] cursor-not-allowed'
                  }`}
                >
                  <Save className="w-4 h-4" />
                  保存修改
                </button>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
