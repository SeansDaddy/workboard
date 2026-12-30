import React, { useMemo, useState } from 'react';
import {
  Search,
  RotateCcw,
  Edit3,
  Eye,
} from 'lucide-react';
import {
  ChargingAlarmItem,
  ChargingAlarmProcessStatus,
  ChargingAlarmSeverity,
} from '../../types';
import {
  CHARGING_ACTIVE_STATUSES,
  CHARGING_SEVERITIES,
} from '../../mock/chargingData';
import { ChargingAiBriefCard } from './ChargingAiBriefCard';

interface ChargingWorkbenchViewProps {
  alarms: ChargingAlarmItem[];
  onEditAlarm: (alarm: ChargingAlarmItem) => void;
}

type ListTab = 'active' | 'closed';

/** Restrained semantic styling: neutral-first, blue primary, red only for urgent/overdue, green only for closed */
const getSeverityBadge = (severity: ChargingAlarmSeverity) => {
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

const getStatusBadge = (status: ChargingAlarmProcessStatus) => {
  if (status === '已闭环') {
    return 'bg-[#F6FFED] text-[#389E0D] border-[#B7EB8F]';
  }
  if (status === '处理中') {
    return 'bg-[#E6F7FF] text-[#096DD9] border-[#91D5FF]';
  }
  return 'bg-[#FAFAFA] text-[#595959] border-[#D9D9D9]';
};

const formatDuration = (minutes?: number, fallbackHours?: number) => {
  const totalMinutes = minutes ?? Math.round((fallbackHours ?? 0) * 60);
  if (totalMinutes < 60) return `${totalMinutes} 分钟`;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

export const ChargingWorkbenchView: React.FC<ChargingWorkbenchViewProps> = ({
  alarms,
  onEditAlarm,
}) => {
  const [activeTab, setActiveTab] = useState<ListTab>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | ChargingAlarmSeverity>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ChargingAlarmProcessStatus>('all');

  const activeAlarms = useMemo(
    () => alarms.filter((a) => a.processStatus !== '已闭环'),
    [alarms]
  );

  const closedAlarms = useMemo(
    () => alarms.filter((a) => a.processStatus === '已闭环'),
    [alarms]
  );

  // Multi-dimensional KPI calculations (strictly focused on current active alarms)
  const stats = useMemo(() => {
    const totalCount = alarms.length;
    const activeCount = activeAlarms.length;
    const closedCount = closedAlarms.length;

    const parseTimestampMs = (ts?: string) => {
      if (!ts) return NaN;
      return new Date(ts.replace(' ', 'T') + ':00').getTime();
    };

    const severityCounts: Record<ChargingAlarmSeverity, number> = {
      紧急: 0,
      重要: 0,
      次要: 0,
      提示: 0,
    };
    activeAlarms.forEach((a) => {
      severityCounts[a.severity] += 1;
    });

    // Safety-critical categories
    const isSafetyCategory = (category: string) =>
      category.includes('过温') || category.includes('绝缘') || category.includes('粘连');
    const safetyAlarms = activeAlarms.filter((a) => isSafetyCategory(a.category));
    const safetyCount = safetyAlarms.length;
    const safetyUrgentCount = safetyAlarms.filter((a) => a.severity === '紧急').length;
    const safetyRate = activeCount > 0 ? Math.round((safetyCount / activeCount) * 100) : 0;

    // Category distribution
    const categoryMap = new Map<string, number>();
    activeAlarms.forEach((a) => {
      categoryMap.set(a.category, (categoryMap.get(a.category) ?? 0) + 1);
    });
    const sortedCategories = Array.from(categoryMap.entries()).sort((a, b) => b[1] - a[1]);
    const topCategory = sortedCategories[0] ?? null;
    const secondCategory = sortedCategories[1] ?? null;
    const categoryCount = sortedCategories.length;

    // Duration & timeout distribution
    const overdueCount = activeAlarms.filter((a) => a.durationHours >= 24).length;
    const severeOverdueCount = activeAlarms.filter((a) => a.durationHours >= 48).length;
    const lt6Count = activeAlarms.filter((a) => a.durationHours < 6).length;
    const b6to24Count = activeAlarms.filter((a) => a.durationHours >= 6 && a.durationHours < 24).length;
    const maxDurationHours =
      activeCount > 0 ? Math.max(...activeAlarms.map((a) => a.durationHours)) : 0;
    const avgDurationHours =
      activeCount > 0
        ? activeAlarms.reduce((acc, a) => acc + a.durationHours, 0) / activeCount
        : 0;

    // Region Dept & Representative Office distribution
    const deptSet = new Set<string>();
    const officeMap = new Map<string, number>();
    activeAlarms.forEach((a) => {
      deptSet.add(a.regionDept);
      officeMap.set(a.representativeOffice, (officeMap.get(a.representativeOffice) ?? 0) + 1);
    });
    const sortedOffices = Array.from(officeMap.entries()).sort((a, b) => b[1] - a[1]);
    const deptCount = deptSet.size;
    const officeCount = sortedOffices.length;
    const topOffice = sortedOffices[0] ?? null;

    // Station impact
    const stationMap = new Map<string, { name: string; count: number; hasUrgent: boolean }>();
    activeAlarms.forEach((a) => {
      const prev = stationMap.get(a.stationId);
      if (prev) {
        prev.count += 1;
        if (a.severity === '紧急') prev.hasUrgent = true;
      } else {
        stationMap.set(a.stationId, {
          name: a.stationName,
          count: 1,
          hasUrgent: a.severity === '紧急',
        });
      }
    });
    const stationCount = stationMap.size;
    const urgentStationCount = Array.from(stationMap.values()).filter((s) => s.hasUrgent).length;
    const topStation =
      Array.from(stationMap.values()).sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return Number(b.hasUrgent) - Number(a.hasUrgent);
      })[0] ?? null;

    // Device (charger & connector) impact
    const chargerSet = new Set<string>();
    let singleGunCount = 0;
    let dualGunCount = 0;
    let auxDeviceCount = 0;
    activeAlarms.forEach((a) => {
      chargerSet.add(`${a.stationId}-${a.chargerCode}`);
      if (a.connectorCode.includes('双枪')) {
        dualGunCount += 1;
      } else if (a.connectorCode.includes('辅源')) {
        auxDeviceCount += 1;
      } else {
        singleGunCount += 1;
      }
    });
    const chargerCount = chargerSet.size;

    // pcare ticket linkage
    const linkedActiveCount = activeAlarms.filter((a) => Boolean(a.pcareTicketId?.trim())).length;
    const unlinkedActiveCount = activeCount - linkedActiveCount;
    const urgentUnlinkedCount = activeAlarms.filter(
      (a) => a.severity === '紧急' && !a.pcareTicketId?.trim()
    ).length;
    const pcareRate = activeCount > 0 ? Math.round((linkedActiveCount / activeCount) * 100) : 100;

    // Process status breakdown
    const statusCounts: Record<ChargingAlarmProcessStatus, number> = {
      待派单: 0,
      待受理: 0,
      处理中: 0,
      挂起中: 0,
      待验收: 0,
      已闭环: closedCount,
    };
    activeAlarms.forEach((a) => {
      statusCounts[a.processStatus] += 1;
    });

    // Assignee workload concentration
    const assigneeMap = new Map<string, number>();
    activeAlarms.forEach((a) => {
      assigneeMap.set(a.assignee, (assigneeMap.get(a.assignee) ?? 0) + 1);
    });
    const assigneeCount = assigneeMap.size;
    const avgPerAssignee = assigneeCount > 0 ? (activeCount / assigneeCount).toFixed(1) : '0.0';
    const topAssignee = Array.from(assigneeMap.entries()).sort((a, b) => b[1] - a[1])[0] ?? null;

    // Progress update timeliness relative to dataset reference timestamp
    const occurredEndCandidates = activeAlarms
      .map((a) => {
        const startMs = parseTimestampMs(a.occurredAt);
        return Number.isNaN(startMs) ? NaN : startMs + a.durationHours * 3600_000;
      })
      .filter((ms) => !Number.isNaN(ms));
    const baseRefMs =
      occurredEndCandidates.length > 0 ? Math.max(...occurredEndCandidates) : NaN;

    let freshProgressCount = 0;
    let staleProgressCount = 0;
    activeAlarms.forEach((a) => {
      const updatedMs = parseTimestampMs(a.progressUpdatedAt);
      if (!Number.isNaN(baseRefMs) && !Number.isNaN(updatedMs)) {
        const diffHours = (baseRefMs - updatedMs) / 3600_000;
        if (diffHours <= 4) {
          freshProgressCount += 1;
        } else {
          staleProgressCount += 1;
        }
      } else {
        staleProgressCount += 1;
      }
    });
    const freshProgressRate =
      activeCount > 0 ? Math.round((freshProgressCount / activeCount) * 100) : 100;

    return {
      totalCount,
      activeCount,
      closedCount,
      severityCounts,
      safetyCount,
      safetyUrgentCount,
      safetyRate,
      topCategory,
      secondCategory,
      categoryCount,
      overdueCount,
      severeOverdueCount,
      lt6Count,
      b6to24Count,
      maxDurationHours,
      avgDurationHours,
      deptCount,
      officeCount,
      topOffice,
      stationCount,
      urgentStationCount,
      topStation,
      chargerCount,
      singleGunCount,
      dualGunCount,
      auxDeviceCount,
      linkedActiveCount,
      unlinkedActiveCount,
      urgentUnlinkedCount,
      pcareRate,
      statusCounts,
      assigneeCount,
      avgPerAssignee,
      topAssignee,
      freshProgressCount,
      staleProgressCount,
      freshProgressRate,
    };
  }, [alarms, activeAlarms, closedAlarms]);

  const hasFilters =
    searchQuery.trim() !== '' || severityFilter !== 'all' || statusFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSeverityFilter('all');
    setStatusFilter('all');
  };

  const handleTabChange = (tab: ListTab) => {
    setActiveTab(tab);
    if (tab === 'closed') {
      setStatusFilter('all');
    }
  };

  const filteredAlarms = useMemo(() => {
    const baseList = activeTab === 'active' ? activeAlarms : closedAlarms;
    const q = searchQuery.trim().toLowerCase();

    return baseList.filter((alarm) => {
      if (severityFilter !== 'all' && alarm.severity !== severityFilter) return false;
      if (activeTab === 'active' && statusFilter !== 'all' && alarm.processStatus !== statusFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          alarm.id,
          alarm.title,
          alarm.regionDept,
          alarm.representativeOffice,
          alarm.stationName,
          alarm.chargerCode,
          alarm.connectorCode,
          alarm.category,
          alarm.pcareTicketId ?? '',
          alarm.assignee,
          alarm.currentProgress,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [activeTab, activeAlarms, closedAlarms, searchQuery, severityFilter, statusFilter]);

  return (
    <div className="space-y-4">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-[#1F1F1F]">充电领域告警工作台</h1>
          <p className="text-xs text-[#8C8C8C] mt-0.5">
            按地区部、代表处、场站、设备维度跟踪当前告警闭环进展；已闭环告警仅支持查看。
          </p>
        </div>
        <div className="text-xs text-[#8C8C8C] flex items-center gap-3">
          <span>
            当前待处理 <strong className="font-mono text-[#1F1F1F] tabular-nums">{stats.activeCount}</strong>
          </span>
          <span className="h-3 w-px bg-[#D9D9D9]" />
          <span>
            未建单 <strong className="font-mono text-[#1F1F1F] tabular-nums">{stats.unlinkedActiveCount}</strong>
          </span>
        </div>
      </div>

      {/* Top KPI Grid (12 pure-display cards derived from active alarm columns) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Row 1: 告警总量与风险时效 */}
        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">当前告警</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span className="text-2xl font-bold text-[#1F1F1F] font-mono tabular-nums">
                {stats.activeCount}
              </span>
              <span className="text-xs text-[#8C8C8C]">条</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span>
              紧急 <strong className={stats.severityCounts.紧急 > 0 ? 'text-[#CF1322]' : 'text-[#262626]'}>{stats.severityCounts.紧急}</strong>
            </span>
            <span>
              重要 <strong>{stats.severityCounts.重要}</strong>
            </span>
            <span>
              次要 <strong>{stats.severityCounts.次要}</strong>
            </span>
            <span>
              提示 <strong>{stats.severityCounts.提示}</strong>
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">涉安高风险告警</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span
                className={`text-2xl font-bold font-mono tabular-nums ${
                  stats.safetyUrgentCount > 0 ? 'text-[#CF1322]' : 'text-[#1F1F1F]'
                }`}
              >
                {stats.safetyCount}
              </span>
              <span className="text-xs text-[#8C8C8C] tabular-nums">条</span>
              <span className="text-[11px] text-[#8C8C8C] ml-auto font-mono tabular-nums">
                占 {stats.safetyRate}%
              </span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span className="truncate">过温 / 绝缘 / 粘连</span>
            <span className="whitespace-nowrap shrink-0">
              紧急 <strong className={stats.safetyUrgentCount > 0 ? 'text-[#CF1322]' : 'text-[#262626]'}>{stats.safetyUrgentCount}</strong>
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">高频故障类别</div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2 min-h-[32px]">
              <span
                className="text-base font-bold text-[#1F1F1F] truncate"
                title={stats.topCategory ? stats.topCategory[0] : '-'}
              >
                {stats.topCategory ? stats.topCategory[0] : '-'}
              </span>
              <span className="text-xs text-[#595959] font-mono tabular-nums whitespace-nowrap shrink-0">
                {stats.topCategory ? `${stats.topCategory[1]} 条` : '0 条'}
              </span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span className="whitespace-nowrap shrink-0">共 <strong>{stats.categoryCount}</strong> 类</span>
            <span
              className="truncate text-right"
              title={stats.secondCategory ? `${stats.secondCategory[0]} (${stats.secondCategory[1]})` : ''}
            >
              {stats.secondCategory ? `次高 ${stats.secondCategory[0]} (${stats.secondCategory[1]})` : '-'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">超时未闭环 (&gt;24h)</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span
                className={`text-2xl font-bold font-mono tabular-nums ${
                  stats.overdueCount > 0 ? 'text-[#CF1322]' : 'text-[#1F1F1F]'
                }`}
              >
                {stats.overdueCount}
              </span>
              <span className="text-xs text-[#8C8C8C]">条</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span>
              &ge;48h <strong className={stats.severeOverdueCount > 0 ? 'text-[#CF1322]' : 'text-[#262626]'}>{stats.severeOverdueCount}</strong> 条
            </span>
            <span>
              最长 <strong className="font-mono text-[#262626]">{stats.maxDurationHours.toFixed(1)}h</strong>
            </span>
          </div>
        </div>

        {/* Row 2: 持续时长与影响范围 */}
        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">平均持续时长</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span className="text-2xl font-bold text-[#1F1F1F] font-mono tabular-nums">
                {stats.avgDurationHours.toFixed(1)}
              </span>
              <span className="text-xs text-[#8C8C8C]">h</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span>&lt;6h <strong>{stats.lt6Count}</strong></span>
            <span>6–24h <strong>{stats.b6to24Count}</strong></span>
            <span>
              &ge;24h <strong className={stats.overdueCount > 0 ? 'text-[#CF1322]' : 'text-[#262626]'}>{stats.overdueCount}</strong>
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">影响区域分布</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span className="text-2xl font-bold text-[#1F1F1F] font-mono tabular-nums">
                {stats.officeCount}
              </span>
              <span className="text-xs text-[#8C8C8C]">个代表处</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span className="whitespace-nowrap shrink-0"><strong>{stats.deptCount}</strong> 个地区部</span>
            <span
              className="truncate text-right"
              title={stats.topOffice ? `${stats.topOffice[0]} (${stats.topOffice[1]})` : ''}
            >
              最多 {stats.topOffice ? `${stats.topOffice[0]} (${stats.topOffice[1]})` : '-'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">受影响场站</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span className="text-2xl font-bold text-[#1F1F1F] font-mono tabular-nums">
                {stats.stationCount}
              </span>
              <span className="text-xs text-[#8C8C8C]">座</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span className="whitespace-nowrap shrink-0">
              含紧急 <strong className={stats.urgentStationCount > 0 ? 'text-[#CF1322]' : 'text-[#262626]'}>{stats.urgentStationCount}</strong> 座
            </span>
            <span
              className="truncate text-right text-[#8C8C8C]"
              title={stats.topStation ? `${stats.topStation.name} (${stats.topStation.count})` : ''}
            >
              {stats.topStation ? stats.topStation.name : '-'}
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">受影响桩 / 枪</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span className="text-2xl font-bold text-[#1F1F1F] font-mono tabular-nums">
                {stats.chargerCount}
              </span>
              <span className="text-xs text-[#8C8C8C]">台桩</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span>单枪 <strong>{stats.singleGunCount}</strong></span>
            <span>双枪 <strong>{stats.dualGunCount}</strong></span>
            <span>辅源 <strong>{stats.auxDeviceCount}</strong></span>
          </div>
        </div>

        {/* Row 3: 工单闭环与处置推进 */}
        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">pcare 建单率</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span className="text-2xl font-bold text-[#1F1F1F] font-mono tabular-nums">
                {stats.pcareRate}%
              </span>
              <span className="text-xs text-[#8C8C8C] tabular-nums font-mono">
                {stats.linkedActiveCount}/{stats.activeCount}
              </span>
            </div>
          </div>
          <div className="mt-2 space-y-1.5">
            <div className="h-1.5 w-full bg-[#F0F0F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1890FF] rounded-full transition-all"
                style={{ width: `${stats.pcareRate}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
              <span>
                未建单 <strong className="text-[#262626]">{stats.unlinkedActiveCount}</strong> 条
              </span>
              <span>
                紧急未建 <strong className={stats.urgentUnlinkedCount > 0 ? 'text-[#CF1322]' : 'text-[#262626]'}>{stats.urgentUnlinkedCount}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">处置推进中</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span className="text-2xl font-bold text-[#1F1F1F] font-mono tabular-nums">
                {stats.statusCounts.处理中 + stats.statusCounts.待验收}
              </span>
              <span className="text-xs text-[#8C8C8C]">条</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span>待派/受理 <strong>{stats.statusCounts.待派单 + stats.statusCounts.待受理}</strong></span>
            <span>挂起 <strong>{stats.statusCounts.挂起中}</strong></span>
            <span>待验收 <strong>{stats.statusCounts.待验收}</strong></span>
          </div>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">责任人待办集中度</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span className="text-2xl font-bold text-[#1F1F1F] font-mono tabular-nums">
                {stats.assigneeCount}
              </span>
              <span className="text-xs text-[#8C8C8C]">人</span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span>人均 <strong>{stats.avgPerAssignee}</strong> 条</span>
            <span className="truncate text-right">
              最高 <strong className="text-[#262626]">{stats.topAssignee ? `${stats.topAssignee[0]} (${stats.topAssignee[1]})` : '-'}</strong>
            </span>
          </div>
        </div>

        <div className="bg-white border border-[#E8E8E8] rounded-md p-3.5 flex flex-col justify-between min-w-0">
          <div>
            <div className="text-xs text-[#8C8C8C]">进展更新时效</div>
            <div className="mt-1.5 flex items-baseline gap-1.5 min-h-[32px]">
              <span className="text-2xl font-bold text-[#1F1F1F] font-mono tabular-nums">
                {stats.freshProgressRate}%
              </span>
              <span className="text-xs text-[#8C8C8C] tabular-nums font-mono">
                {stats.freshProgressCount}/{stats.activeCount}
              </span>
            </div>
          </div>
          <div className="mt-2 pt-2 border-t border-[#F0F0F0] flex items-center justify-between gap-2 text-[11px] text-[#595959] tabular-nums">
            <span>近4h已更 <strong>{stats.freshProgressCount}</strong> 条</span>
            <span>超4h <strong className="text-[#262626]">{stats.staleProgressCount}</strong> 条</span>
          </div>
        </div>
      </section>

      {/* AI Operations Briefing Card */}
      <ChargingAiBriefCard alarms={alarms} />

      {/* Main Alarm List Card */}
      <section className="bg-white border border-[#E8E8E8] rounded-md overflow-hidden">
        {/* Clean Toolbar: Tabs + Custom Filter Action */}
        <div className="px-4 py-3 border-b border-[#E8E8E8] flex items-center justify-between gap-3 bg-[#FAFAFA] flex-wrap">
          <div className="inline-flex items-center bg-[#EFEFEF] p-0.5 rounded-md border border-[#E8E8E8]">
            <button
              type="button"
              onClick={() => handleTabChange('active')}
              className={`px-3.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'active'
                  ? 'bg-white text-[#1890FF] shadow-xs'
                  : 'text-[#595959] hover:text-[#1F1F1F]'
              }`}
            >
              <span>当前告警</span>
              <span className="font-mono tabular-nums text-[#8C8C8C]">{stats.activeCount}</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('closed')}
              className={`px-3.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'closed'
                  ? 'bg-white text-[#1F1F1F] shadow-xs'
                  : 'text-[#595959] hover:text-[#1F1F1F]'
              }`}
            >
              <span>已闭环</span>
              <span className="font-mono tabular-nums text-[#8C8C8C]">{stats.closedCount}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:flex-initial sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8C8C8C]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索告警 / 地区部 / 场站 / 设备"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-[#D9D9D9] bg-white text-[#1F1F1F] focus:border-[#1890FF] focus:ring-1 focus:ring-[#1890FF]/20 outline-hidden"
              />
            </div>

            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | ChargingAlarmSeverity)}
              className="px-2.5 py-1.5 text-xs rounded border border-[#D9D9D9] bg-white text-[#595959] outline-hidden focus:border-[#1890FF] cursor-pointer"
              aria-label="筛选级别"
            >
              <option value="all">全部级别</option>
              {CHARGING_SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>

            {activeTab === 'active' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | ChargingAlarmProcessStatus)}
                className="px-2.5 py-1.5 text-xs rounded border border-[#D9D9D9] bg-white text-[#595959] outline-hidden focus:border-[#1890FF] cursor-pointer"
                aria-label="筛选状态"
              >
                <option value="all">全部状态</option>
                {CHARGING_ACTIVE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-1.5 text-xs text-[#595959] hover:text-[#1890FF] flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                重置
              </button>
            )}
          </div>
        </div>

        {/* Multi-Dimensional Alarm Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1440px]">
            <thead>
              <tr className="bg-[#FAFAFA] border-b border-[#E8E8E8] text-xs text-[#8C8C8C] font-medium">
                <th className="py-2.5 pl-4 pr-2 w-[68px]">级别</th>
                <th className="py-2.5 px-3 w-[230px]">告警</th>
                <th className="py-2.5 px-3 w-[100px]">地区部</th>
                <th className="py-2.5 px-3 w-[100px]">代表处</th>
                <th className="py-2.5 px-3 w-[170px]">场站</th>
                <th className="py-2.5 px-3 w-[140px]">设备</th>
                <th className="py-2.5 px-3 w-[120px]">
                  {activeTab === 'active' ? '发生 / 持续' : '闭环 / 耗时'}
                </th>
                <th className="py-2.5 px-3 w-[150px]">pcare 单</th>
                <th className="py-2.5 px-2 w-[72px]">责任人</th>
                <th className="py-2.5 px-2 w-[82px]">处理状态</th>
                <th className="py-2.5 px-3">当前进展</th>
                <th className="py-2.5 pl-2 pr-4 w-[76px] text-right sticky right-0 bg-[#FAFAFA] border-l border-[#F0F0F0]">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F0F0] text-xs">
              {filteredAlarms.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 text-center text-[#8C8C8C]">
                    <p>暂无符合条件的{activeTab === 'active' ? '当前告警' : '已闭环告警'}</p>
                    {hasFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-2 px-3 py-1 rounded border border-[#D9D9D9] bg-white text-[#1890FF] text-xs cursor-pointer"
                      >
                        重置筛选条件
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredAlarms.map((alarm) => {
                  const isClosed = alarm.processStatus === '已闭环';
                  const isOverdue = !isClosed && alarm.durationHours >= 24;
                  return (
                    <tr
                      key={alarm.id}
                      onClick={() => onEditAlarm(alarm)}
                      className={`group transition-colors cursor-pointer ${
                        isOverdue ? 'bg-[#FFFDFD] hover:bg-[#FFF1F0]/40' : 'hover:bg-[#FAFAFA]'
                      }`}
                    >
                      {/* Severity */}
                      <td className="py-3 pl-4 pr-2 align-top whitespace-nowrap">
                        <span
                          className={`inline-block text-[11px] px-1.5 py-0.5 rounded border font-medium ${getSeverityBadge(
                            alarm.severity
                          )}`}
                        >
                          {alarm.severity}
                        </span>
                      </td>

                      {/* Alarm Title & ID */}
                      <td className="py-3 px-3 align-top">
                        <div className="font-semibold text-[#1F1F1F] group-hover:text-[#1890FF] leading-snug transition-colors">
                          {alarm.title}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[11px] text-[#8C8C8C]">
                          <span className="font-mono">{alarm.id}</span>
                          <span>{alarm.category}</span>
                        </div>
                      </td>

                      {/* Region Dept */}
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span className="text-[#262626] font-medium">{alarm.regionDept}</span>
                      </td>

                      {/* Representative Office */}
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span className="text-[#262626]">{alarm.representativeOffice}</span>
                      </td>

                      {/* Station */}
                      <td className="py-3 px-3 align-top">
                        <div className="text-[#1F1F1F] font-medium leading-snug">
                          {alarm.stationName}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#8C8C8C]">
                          {alarm.stationId}
                        </div>
                      </td>

                      {/* Device */}
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <div className="font-mono font-medium text-[#1F1F1F]">
                          {alarm.chargerCode}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#595959]">
                          {alarm.connectorCode}
                        </div>
                      </td>

                      {/* Occurred / Closed Time */}
                      <td className="py-3 px-3 align-top font-mono tabular-nums whitespace-nowrap">
                        {isClosed ? (
                          <>
                            <div className="text-[#262626]">
                              {(alarm.closedAt ?? alarm.progressUpdatedAt).slice(5)}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#389E0D]">
                              {formatDuration(alarm.resolutionMinutes, alarm.durationHours)}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="text-[#262626]">{alarm.occurredAt.slice(5)}</div>
                            <div
                              className={`mt-0.5 text-[11px] ${
                                isOverdue ? 'text-[#CF1322] font-semibold' : 'text-[#8C8C8C]'
                              }`}
                            >
                              {alarm.durationHours.toFixed(1)}h{isOverdue ? ' 超时' : ''}
                            </div>
                          </>
                        )}
                      </td>

                      {/* PCare Ticket */}
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        {alarm.pcareTicketId ? (
                          <span className="font-mono text-[11px] text-[#262626]">
                            {alarm.pcareTicketId}
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#AD6800]">未建单</span>
                        )}
                      </td>

                      {/* Assignee */}
                      <td className="py-3 px-2 align-top whitespace-nowrap text-[#262626]">
                        {alarm.assignee}
                      </td>

                      {/* Process Status */}
                      <td className="py-3 px-2 align-top whitespace-nowrap">
                        <span
                          className={`inline-block text-[11px] px-1.5 py-0.5 rounded border font-medium ${getStatusBadge(
                            alarm.processStatus
                          )}`}
                        >
                          {alarm.processStatus}
                        </span>
                      </td>

                      {/* Current Progress */}
                      <td className="py-3 px-3 align-top">
                        <p
                          className="text-[#595959] leading-relaxed line-clamp-2 min-w-[200px] max-w-[280px]"
                          title={alarm.currentProgress}
                        >
                          {alarm.currentProgress}
                        </p>
                        <div className="mt-0.5 text-[11px] text-[#8C8C8C] font-mono">
                          {alarm.progressUpdatedAt.slice(5)}
                        </div>
                      </td>

                      {/* Action (Sticky Right) */}
                      <td className="py-3 pl-2 pr-4 align-top text-right whitespace-nowrap sticky right-0 bg-white group-hover:bg-[#FAFAFA] border-l border-[#F0F0F0]">
                        {isClosed ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditAlarm(alarm);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#E8E8E8] bg-white text-[#595959] hover:border-[#1890FF] hover:text-[#1890FF] text-xs transition-colors cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            查看
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditAlarm(alarm);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#D9D9D9] bg-white text-[#262626] hover:border-[#1890FF] hover:text-[#1890FF] text-xs transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            编辑
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[#E8E8E8] bg-[#FAFAFA] flex items-center justify-between text-xs text-[#8C8C8C]">
          <span>
            共 <strong className="font-mono text-[#262626] tabular-nums">{filteredAlarms.length}</strong> 条
            {activeTab === 'active' ? '当前告警' : '已闭环告警'}
          </span>
          <span>
            {activeTab === 'active'
              ? '点击告警行可编辑 pcare 单号、状态、责任人与当前进展'
              : '已闭环告警不支持编辑，点击可查看历史记录'}
          </span>
        </div>
      </section>
    </div>
  );
};
