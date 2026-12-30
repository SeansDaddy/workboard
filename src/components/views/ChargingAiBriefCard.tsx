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
      ? '当前充电告警已全部处置完成'
      : `当前待处理 ${active.length} 条：紧急 ${urgent.length} / 超时 ${overdue.length} / 未建单 ${unlinked.length}`;

  const overviewParts: string[] = [];
  if (active.length === 0) {
    overviewParts.push('全域运行平稳，保持日常巡检与温升监测即可');
  } else {
    overviewParts.push(`pcare 建单率 ${pcareRate}%`);
    if (topOffice) overviewParts.push(`集中于 ${topOffice[0].split('·')[1] ?? topOffice[0]}（${topOffice[1]} 条）`);
    if (topAssignee) overviewParts.push(`待办最多 ${topAssignee[0]}（${topAssignee[1]} 条）`);
    if (pendingAssign.length > 0) overviewParts.push(`待派/受理 ${pendingAssign.length} 条`);
  }
  const overview = overviewParts.join(' · ');

  // Pick top 3 most critical focus items with concise two-line structure
  const scored = [...active].sort((a, b) => {
    const score = (x: ChargingAlarmItem) =>
      (x.severity === '紧急' ? 100 : x.severity === '重要' ? 40 : 10) +
      (x.durationHours >= 24 ? 50 : 0) +
      (!x.pcareTicketId?.trim() ? 30 : 0) +
      x.durationHours;
    return score(b) - score(a);
  });

  const focusItems: BriefFocusItem[] = scored.slice(0, 3).map((a) => {
    const meta: string[] = [a.stationName, a.assignee];
    if (a.durationHours >= 24) meta.push(`持续 ${a.durationHours.toFixed(1)}h`);
    if (!a.pcareTicketId?.trim()) meta.push('未建单');

    return {
      title: a.title,
      detail: meta.join(' · '),
      level: a.severity === '紧急' || a.durationHours >= 24 ? 'urgent' : 'normal',
    };
  });

  const actionSuggestions: string[] = [];
  if (unlinked.length > 0) {
    actionSuggestions.push(`为 ${unlinked.length} 条未建单告警补录 pcare 单号`);
  }
  if (overdue.length > 0) {
    const firstOverdue = [...overdue].sort((a, b) => b.durationHours - a.durationHours)[0];
    actionSuggestions.push(`督办 ${overdue.length} 条超时告警，优先跟进 ${firstOverdue.assignee}`);
  }
  if (pendingAccept.length > 0) {
    actionSuggestions.push(`复核 ${pendingAccept.length} 条待验收告警并确认归档`);
  }
  if (actionSuggestions.length < 3 && urgent.length > 0) {
    actionSuggestions.push(`核查 ${urgent.length} 条紧急告警的停枪隔离与备件`);
  }
  if (actionSuggestions.length === 0) {
    actionSuggestions.push('持续关注液冷终端枪温与绝缘阻抗变化');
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
      <span className="inline-block w-[1.5px] h-[14px] bg-[#1890FF] align-middle ml-0.5 animate-pulse" />
    );

    const anyFocusVisible = focusSlices.some((f) => f.visible);
    const anyActionVisible = actionSlices.some((a) => a.visible);

    return (
      <div className="space-y-4">
        <div>
          <div className="text-[15px] font-semibold text-[#1F1F1F] leading-snug min-h-[22px] tabular-nums">
            {headlineSlice.text}
            {phase === 'typing' && headlineSlice.active && cursorSpan}
          </div>
          {overviewSlice.visible && (
            <p className="mt-1.5 text-[13px] text-[#595959] leading-relaxed tabular-nums">
              {overviewSlice.text}
              {phase === 'typing' && overviewSlice.active && cursorSpan}
            </p>
          )}
        </div>

        {(anyFocusVisible || anyActionVisible) && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-3.5 border-t border-[#F0F0F0]">
            <div className="lg:col-span-7">
              {anyFocusVisible && (
                <div className="text-xs font-medium text-[#8C8C8C] mb-2">重点关注</div>
              )}
              <ul className="divide-y divide-[#F5F5F5]">
                {focusSlices.map((item, idx) =>
                  item.visible ? (
                    <li key={idx} className="py-2 first:pt-0 last:pb-0 flex items-start gap-3">
                      <span className="font-mono tabular-nums text-xs text-[#8C8C8C] w-5 shrink-0 pt-[2px]">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium text-[#1F1F1F] leading-snug">
                          {item.title.text}
                          {phase === 'typing' && item.title.active && cursorSpan}
                        </div>
                        {item.detail.visible && (
                          <div className="mt-0.5 text-xs text-[#8C8C8C] tabular-nums truncate">
                            {item.detail.text}
                            {phase === 'typing' && item.detail.active && cursorSpan}
                          </div>
                        )}
                      </div>
                      {item.level === 'urgent' && (
                        <span className="text-xs font-medium text-[#CF1322] shrink-0 whitespace-nowrap pt-[2px]">
                          紧急
                        </span>
                      )}
                    </li>
                  ) : null
                )}
              </ul>
            </div>

            {anyActionVisible && (
              <div className="lg:col-span-5 lg:border-l lg:border-[#F0F0F0] lg:pl-6">
                <div className="text-xs font-medium text-[#8C8C8C] mb-2">处置建议</div>
                <ol className="divide-y divide-[#F5F5F5] text-[#595959]">
                  {actionSlices.map((act, idx) =>
                    act.visible ? (
                      <li key={idx} className="py-2 first:pt-0 last:pb-0 flex items-start gap-2.5 text-[13px] leading-relaxed">
                        <span className="font-mono tabular-nums text-xs text-[#8C8C8C] shrink-0 pt-[2px]">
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
      <div className="px-5 py-3 flex items-center justify-between gap-3 bg-[#FAFAFA] border-b border-[#E8E8E8]">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-[#595959] shrink-0" />
          <span className="text-[13px] font-semibold text-[#1F1F1F] whitespace-nowrap shrink-0">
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
            <span className="text-xs text-[#8C8C8C] font-mono tabular-nums hidden sm:inline">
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
        <div className="px-5 py-4">
          {phase === 'thinking' ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[13px] text-[#595959]">
                <span className="inline-block w-3.5 h-3.5 rounded-full border-[1.5px] border-[#8C8C8C] border-t-transparent animate-spin shrink-0" />
                <span>{THINKING_STEPS[thinkingStepIdx]}</span>
                <span className="text-[#8C8C8C] font-mono tabular-nums text-xs">
                  {thinkingStepIdx + 1}/{THINKING_STEPS.length}
                </span>
              </div>
              <div className="space-y-2.5 pt-0.5 animate-pulse">
                <div className="h-3.5 bg-[#F5F5F5] rounded w-2/5" />
                <div className="h-3 bg-[#F5F5F5] rounded w-3/4" />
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
