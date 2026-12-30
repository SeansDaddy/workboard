import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  FileText,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { ChargingAlarmItem } from '../../types';

interface BriefFocusItem {
  title: string;
  detail: string;
  level: 'urgent' | 'normal';
}

interface ChargingAiBrief {
  headline: string;
  overview: string;
  focusItems: BriefFocusItem[];
  actionSuggestions: string[];
}

interface ChargingAiBriefCardProps {
  alarms: ChargingAlarmItem[];
}

const THINKING_STEPS = [
  '正在聚合当前未闭环告警与地区部 / 代表处分布...',
  '正在筛查超时 (>24h)、紧急级别及未建 pcare 单风险项...',
  '正在生成运维汇总结论与可执行处置建议...',
];

function buildBriefFromAlarms(alarms: ChargingAlarmItem[]): ChargingAiBrief {
  const active = alarms.filter((a) => a.processStatus !== '已闭环');
  const urgent = active.filter((a) => a.severity === '紧急');
  const overdue = active.filter((a) => a.durationHours >= 24);
  const unlinked = active.filter((a) => !a.pcareTicketId?.trim());
  const pendingAssign = active.filter(
    (a) => a.processStatus === '待派单' || a.processStatus === '待受理'
  );
  const pendingAccept = active.filter((a) => a.processStatus === '待验收');

  const pcareRate =
    active.length > 0
      ? Math.round(((active.length - unlinked.length) / active.length) * 100)
      : 100;

  // Group active alarms by regionDept / representativeOffice
  const officeMap = new Map<string, number>();
  active.forEach((a) => {
    const key = `${a.regionDept}·${a.representativeOffice}`;
    officeMap.set(key, (officeMap.get(key) ?? 0) + 1);
  });
  const topOffice = Array.from(officeMap.entries()).sort((a, b) => b[1] - a[1])[0];

  // Top assignee workload
  const assigneeMap = new Map<string, number>();
  active.forEach((a) => {
    assigneeMap.set(a.assignee, (assigneeMap.get(a.assignee) ?? 0) + 1);
  });
  const topAssignee = Array.from(assigneeMap.entries()).sort((a, b) => b[1] - a[1])[0];

  const headline =
    active.length === 0
      ? '当前所有充电告警均已处置完成，全域运行平稳'
      : `当前未闭环 ${active.length} 条，含紧急 ${urgent.length} 条、超时 ${overdue.length} 条、未建单 ${unlinked.length} 条`;

  const overview =
    active.length === 0
      ? '当前无待处理充电告警，建议继续保持日常巡检与设备温升监测。'
      : `pcare 建单率 ${pcareRate}%（未建单 ${unlinked.length} 条）。${
          topOffice ? `告警主要集中在「${topOffice[0]}」（${topOffice[1]} 条）。` : ''
        }另有 ${pendingAssign.length} 条处于待派/待受理阶段、${pendingAccept.length} 条待验收${
          topAssignee ? `，当前待办负荷最高责任人为 ${topAssignee[0]}（${topAssignee[1]} 条）。` : '。'
        }`;

  // Synthesize cross-alarm analytical themes instead of listing individual rows
  const focusItems: BriefFocusItem[] = [];

  if (active.length === 0) {
    focusItems.push({
      title: '运行态势平稳',
      detail: '当前全域无在途充电告警，各场站桩枪均处于正常状态。',
      level: 'normal',
    });
  } else {
    // 1. Safety-critical & urgent risk cluster
    const isSafety = (c: string) =>
      c.includes('过温') || c.includes('绝缘') || c.includes('粘连');
    const safetyAlarms = active.filter((a) => isSafety(a.category));
    const safetyUrgent = safetyAlarms.filter((a) => a.severity === '紧急');
    const safetySuspended = safetyAlarms.filter((a) => a.processStatus === '挂起中');
    const safetyUnlinked = safetyAlarms.filter((a) => !a.pcareTicketId?.trim());

    if (safetyAlarms.length > 0) {
      const share = Math.round((safetyAlarms.length / active.length) * 100);
      const riskNotes: string[] = [];
      if (safetyUrgent.length > 0) riskNotes.push(`${safetyUrgent.length} 条属紧急级别`);
      if (safetyUnlinked.length > 0) riskNotes.push(`${safetyUnlinked.length} 条尚未建单`);
      if (safetySuspended.length > 0) riskNotes.push(`${safetySuspended.length} 条处于挂起状态`);
      focusItems.push({
        title: '涉安类风险集中',
        detail: `枪温过温、绝缘异常及接触器粘连类共 ${safetyAlarms.length} 条（占在途 ${share}%）${
          riskNotes.length > 0 ? `，其中 ${riskNotes.join('、')}` : ''
        }，需重点防患设备停机与电气安全隐患。`,
        level: safetyUrgent.length > 0 ? 'urgent' : 'normal',
      });
    } else if (urgent.length > 0) {
      focusItems.push({
        title: '紧急告警分布',
        detail: `当前含紧急告警 ${urgent.length} 条，占在途 ${Math.round(
          (urgent.length / active.length) * 100
        )}%，暂无涉安类集中爆发迹象。`,
        level: 'urgent',
      });
    }

    // 2. Overdue backlog & process bottleneck attribution
    const suspended = active.filter((a) => a.processStatus === '挂起中');
    if (overdue.length > 0) {
      const severeCount = overdue.filter((a) => a.durationHours >= 48).length;
      const maxHours = Math.max(...overdue.map((a) => a.durationHours));
      const overdueStatusMap = new Map<string, number>();
      overdue.forEach((a) => {
        overdueStatusMap.set(a.processStatus, (overdueStatusMap.get(a.processStatus) ?? 0) + 1);
      });
      const statusSummary = Array.from(overdueStatusMap.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([st, cnt]) => `${st} ${cnt} 条`)
        .join('、');

      focusItems.push({
        title: '超时积压与卡点归因',
        detail: `超 24h 告警 ${overdue.length} 条${
          severeCount > 0 ? `（含超 48h 的 ${severeCount} 条）` : ''
        }，最长已持续 ${maxHours.toFixed(1)}h；主要卡在 ${statusSummary}${
          suspended.length > 0 ? `，另整体有 ${suspended.length} 条因外部条件或备件挂起。` : '。'
        }`,
        level: 'urgent',
      });
    } else if (suspended.length > 0) {
      focusItems.push({
        title: '外部依赖与挂起风险',
        detail: `暂无超 24h 告警，但有 ${suspended.length} 条处于挂起状态，需持续跟踪备件与场站配合进度以防超时。`,
        level: 'normal',
      });
    }

    // 3. Fault category recurrence & regional clustering
    const categoryMap = new Map<string, { count: number; stations: Set<string> }>();
    active.forEach((a) => {
      const entry = categoryMap.get(a.category) ?? { count: 0, stations: new Set<string>() };
      entry.count += 1;
      entry.stations.add(a.stationId);
      categoryMap.set(a.category, entry);
    });
    const topCategories = Array.from(categoryMap.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 2);

    if (topCategories.length > 0 || topOffice) {
      const parts: string[] = [];
      if (topCategories.length > 0) {
        const catDesc = topCategories
          .map(([cat, info]) => `「${cat}」${info.count} 条（涉 ${info.stations.size} 站）`)
          .join('、');
        parts.push(`故障类型以 ${catDesc} 为主`);
      }
      if (topOffice) {
        const officeShare = Math.round((topOffice[1] / active.length) * 100);
        parts.push(`区域上「${topOffice[0]}」最为集中（${topOffice[1]} 条，占比 ${officeShare}%）`);
      }
      focusItems.push({
        title: '故障共性与区域聚类',
        detail: `${parts.join('；')}，建议按代表处与故障类型统筹安排批量排查。`,
        level: 'normal',
      });
    }

    // 4. Ticket linkage gap & dispatch/workload bottleneck
    const urgentUnlinked = urgent.filter((a) => !a.pcareTicketId?.trim());
    if (unlinked.length > 0 || pendingAssign.length > 0) {
      const gapParts: string[] = [];
      if (unlinked.length > 0) {
        gapParts.push(
          `${unlinked.length} 条未关联 pcare 单${
            urgentUnlinked.length > 0 ? `（含紧急 ${urgentUnlinked.length} 条）` : ''
          }`
        );
      }
      if (pendingAssign.length > 0) {
        gapParts.push(`${pendingAssign.length} 条尚未进入处理（待派/待受理）`);
      }
      const assigneeNote = topAssignee
        ? `；当前「${topAssignee[0]}」待办最多（${topAssignee[1]} 条），需留意人力均衡。`
        : '。';
      focusItems.push({
        title: '建单缺口与处置衔接',
        detail: `闭环流程存在 ${gapParts.join('，')}${assigneeNote}`,
        level: urgentUnlinked.length > 0 ? 'urgent' : 'normal',
      });
    }
  }

  const actionSuggestions: string[] = [];
  if (unlinked.length > 0) {
    const first = unlinked[0];
    actionSuggestions.push(
      `优先为 ${unlinked.length} 条未建单告警补录 pcare 单号（首推 ${first.stationName}「${first.chargerCode}」）。`
    );
  }
  if (overdue.length > 0) {
    const firstOverdue = [...overdue].sort((a, b) => b.durationHours - a.durationHours)[0];
    actionSuggestions.push(
      `督办 ${overdue.length} 条超时未闭环告警，重点跟踪 ${firstOverdue.assignee} 负责的 ${firstOverdue.stationName}（已持续 ${firstOverdue.durationHours.toFixed(1)}h）。`
    );
  }
  if (pendingAccept.length > 0) {
    actionSuggestions.push(
      `尽快复核 ${pendingAccept.length} 条「待验收」告警并完成确认归档，压降当前在途量。`
    );
  }
  if (actionSuggestions.length < 3 && urgent.length > 0) {
    actionSuggestions.push(
      `针对 ${urgent.length} 条紧急告警落实停枪隔离与备件核查，避免扩大至同站其他桩体。`
    );
  }
  if (actionSuggestions.length === 0) {
    actionSuggestions.push('持续关注液冷超充终端枪温与绝缘阻抗变化，做好高峰期巡检保障。');
  }

  return {
    headline,
    overview,
    focusItems,
    actionSuggestions: actionSuggestions.slice(0, 3),
  };
}

type Phase = 'thinking' | 'typing' | 'done';

export const ChargingAiBriefCard: React.FC<ChargingAiBriefCardProps> = ({ alarms }) => {
  const [phase, setPhase] = useState<Phase>('thinking');
  const [thinkingStepIdx, setThinkingStepIdx] = useState(0);
  const [targetBrief, setTargetBrief] = useState<ChargingAiBrief | null>(null);
  const [charCursor, setCharCursor] = useState(0);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(true);

  const alarmsRef = useRef(alarms);
  alarmsRef.current = alarms;
  const timersRef = useRef<number[]>([]);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  // Compute total character budget for typewriter slicing
  const getTotalChars = useCallback((b: ChargingAiBrief) => {
    const focusLen = b.focusItems.reduce((sum, i) => sum + i.title.length + i.detail.length, 0);
    const actLen = b.actionSuggestions.reduce((sum, s) => sum + s.length, 0);
    return b.headline.length + b.overview.length + focusLen + actLen;
  }, []);

  const startGeneration = useCallback(() => {
    clearAllTimers();
    const nextBrief = buildBriefFromAlarms(alarmsRef.current);
    setTargetBrief(nextBrief);
    setCharCursor(0);
    setThinkingStepIdx(0);
    setPhase('thinking');

    // Step through simulated thinking messages
    const t1 = window.setTimeout(() => setThinkingStepIdx(1), 650);
    const t2 = window.setTimeout(() => setThinkingStepIdx(2), 1300);
    const t3 = window.setTimeout(() => {
      setPhase('typing');
    }, 1950);

    timersRef.current.push(t1, t2, t3);
  }, [clearAllTimers]);

  // Initial demo generation on mount
  useEffect(() => {
    startGeneration();
    return () => clearAllTimers();
  }, [startGeneration, clearAllTimers]);

  // Typewriter progression
  useEffect(() => {
    if (phase !== 'typing' || !targetBrief) return;
    const total = getTotalChars(targetBrief);
    if (charCursor >= total) {
      setPhase('done');
      setGeneratedAt(new Date().toTimeString().slice(0, 5));
      return;
    }

    const timerId = window.setTimeout(() => {
      // Type 2-4 characters per tick for crisp, natural streaming speed
      setCharCursor((prev) => Math.min(total, prev + 3));
    }, 28);

    timersRef.current.push(timerId);
    return () => window.clearTimeout(timerId);
  }, [phase, targetBrief, charCursor, getTotalChars]);

  // Slice text progressively according to charCursor
  const renderTypedSlices = () => {
    if (!targetBrief) return null;
    let remaining = charCursor;

    const take = (text: string) => {
      if (remaining <= 0) return { text: '', active: false, visible: false };
      if (remaining >= text.length) {
        remaining -= text.length;
        return { text, active: false, visible: true };
      }
      const sliced = text.slice(0, remaining);
      remaining = 0;
      return { text: sliced, active: true, visible: true };
    };

    const headlineSlice = take(targetBrief.headline);
    const overviewSlice = take(targetBrief.overview);
    const focusSlices = targetBrief.focusItems.map((item) => {
      const title = take(item.title);
      const detail = take(item.detail);
      return { level: item.level, title, detail, visible: title.visible || detail.visible };
    });
    const actionSlices = targetBrief.actionSuggestions.map((s) => take(s));

    const cursorSpan = (
      <span className="inline-block w-[1.5px] h-[13px] bg-[#1890FF] align-middle ml-0.5 animate-pulse" />
    );

    const anyFocusVisible = focusSlices.some((f) => f.visible);
    const anyActionVisible = actionSlices.some((a) => a.visible);

    return (
      <div className="space-y-3">
        <div>
          <div className="text-[13px] font-semibold text-[#1F1F1F] leading-snug min-h-[20px]">
            {headlineSlice.text}
            {phase === 'typing' && headlineSlice.active && cursorSpan}
          </div>
          {overviewSlice.visible && (
            <p className="mt-1 text-xs text-[#595959] leading-relaxed tabular-nums">
              {overviewSlice.text}
              {phase === 'typing' && overviewSlice.active && cursorSpan}
            </p>
          )}
        </div>

        {(anyFocusVisible || anyActionVisible) && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-3 border-t border-[#F0F0F0] text-xs">
            <div className="lg:col-span-7">
              {anyFocusVisible && (
                <div className="text-[11px] text-[#8C8C8C] mb-1.5">重点关注</div>
              )}
              <ul className="divide-y divide-[#F5F5F5]">
                {focusSlices.map((item, idx) =>
                  item.visible ? (
                    <li key={idx} className="py-1.5 first:pt-0 last:pb-0 flex items-start gap-2.5 leading-relaxed">
                      <span className="font-mono tabular-nums text-[11px] text-[#8C8C8C] w-4 shrink-0 pt-[1px]">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-[#1F1F1F]">{item.title.text}</span>
                        {phase === 'typing' && item.title.active && cursorSpan}
                        {item.detail.visible && (
                          <span className="text-[#595959] ml-1.5">
                            {item.detail.text}
                            {phase === 'typing' && item.detail.active && cursorSpan}
                          </span>
                        )}
                      </div>
                      {item.level === 'urgent' && (
                        <span className="text-[11px] font-medium text-[#CF1322] shrink-0 whitespace-nowrap pt-[1px]">
                          紧急
                        </span>
                      )}
                    </li>
                  ) : null
                )}
              </ul>
            </div>

            {anyActionVisible && (
              <div className="lg:col-span-5 lg:border-l lg:border-[#F0F0F0] lg:pl-4">
                <div className="text-[11px] text-[#8C8C8C] mb-1.5">处置建议</div>
                <ol className="divide-y divide-[#F5F5F5] text-[#595959]">
                  {actionSlices.map((act, idx) =>
                    act.visible ? (
                      <li key={idx} className="py-1.5 first:pt-0 last:pb-0 flex items-start gap-2 leading-relaxed">
                        <span className="font-mono tabular-nums text-[11px] text-[#8C8C8C] shrink-0 pt-[1px]">
                          {idx + 1}.
                        </span>
                        <span className="min-w-0">
                          {act.text}
                          {phase === 'typing' && act.active && cursorSpan}
                        </span>
                      </li>
                    ) : null
                  )}
                </ol>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="bg-white border border-[#E8E8E8] rounded-md overflow-hidden">
      {/* Header matching table toolbar style */}
      <div className="px-4 py-2.5 flex items-center justify-between gap-3 bg-[#FAFAFA] border-b border-[#E8E8E8]">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-3.5 h-3.5 text-[#595959] shrink-0" />
          <span className="text-xs font-semibold text-[#1F1F1F] whitespace-nowrap shrink-0">
            AI 运维简报
          </span>
          {phase === 'thinking' && (
            <>
              <span className="h-3 w-px bg-[#D9D9D9] shrink-0" />
              <span className="text-xs text-[#8C8C8C] truncate">
                {THINKING_STEPS[thinkingStepIdx]}
              </span>
            </>
          )}
          {!expanded && phase !== 'thinking' && targetBrief?.headline && (
            <>
              <span className="h-3 w-px bg-[#D9D9D9] shrink-0" />
              <span className="text-xs text-[#595959] truncate tabular-nums">
                {targetBrief.headline}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs">
          {phase === 'done' && generatedAt && (
            <span className="text-[11px] text-[#8C8C8C] font-mono tabular-nums hidden sm:inline">
              更新于 {generatedAt}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (!expanded) setExpanded(true);
              startGeneration();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#D9D9D9] bg-white text-[#595959] hover:border-[#1890FF] hover:text-[#1890FF] transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3 h-3 ${phase === 'thinking' ? 'animate-spin' : ''}`} />
            <span>重新生成</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-0.5 px-2 py-1 rounded text-[#595959] hover:text-[#1F1F1F] hover:bg-[#EFEFEF] transition-colors cursor-pointer whitespace-nowrap"
            aria-label={expanded ? '收起简报' : '展开简报'}
          >
            <span>{expanded ? '收起' : '展开'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Body */}
      {expanded && (
        <div className="px-4 py-3.5">
          {phase === 'thinking' ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs text-[#595959]">
                <span className="inline-block w-3 h-3 rounded-full border-[1.5px] border-[#8C8C8C] border-t-transparent animate-spin shrink-0" />
                <span>{THINKING_STEPS[thinkingStepIdx]}</span>
                <span className="text-[#8C8C8C] font-mono tabular-nums text-[11px]">
                  {thinkingStepIdx + 1}/{THINKING_STEPS.length}
                </span>
              </div>
              <div className="space-y-2 pt-0.5 animate-pulse">
                <div className="h-3 bg-[#F5F5F5] rounded w-1/2" />
                <div className="h-2.5 bg-[#F5F5F5] rounded w-4/5" />
              </div>
            </div>
          ) : (
            renderTypedSlices()
          )}
        </div>
      )}
    </section>
  );
};
