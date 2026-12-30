import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Sparkles,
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
  const closed = alarms.filter((a) => a.processStatus === '已闭环');
  const urgent = active.filter((a) => a.severity === '紧急');
  const overdue = active.filter((a) => a.durationHours >= 24);
  const unlinked = active.filter((a) => !a.pcareTicketId?.trim());
  const pendingAssign = active.filter(
    (a) => a.processStatus === '待派单' || a.processStatus === '待受理'
  );
  const pendingAccept = active.filter((a) => a.processStatus === '待验收');

  const total = alarms.length;
  const closeRate = total > 0 ? Math.round((closed.length / total) * 100) : 0;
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
      ? '当前所有充电告警均已闭环，全域运行平稳'
      : `当前未闭环 ${active.length} 条，含紧急 ${urgent.length} 条、超时 ${overdue.length} 条、未建单 ${unlinked.length} 条`;

  const overview =
    active.length === 0
      ? `累计归档已闭环告警 ${closed.length} 条，闭环率 100%。建议继续保持日常巡检与设备温升监测。`
      : `当前告警闭环率 ${closeRate}%（已闭环 ${closed.length} 条），pcare 建单率 ${pcareRate}%。${
          topOffice ? `告警主要集中在「${topOffice[0]}」（${topOffice[1]} 条）。` : ''
        }另有 ${pendingAssign.length} 条处于待派/待受理阶段、${pendingAccept.length} 条待验收${
          topAssignee ? `，当前待办负荷最高责任人为 ${topAssignee[0]}（${topAssignee[1]} 条）。` : '。'
        }`;

  // Pick up to 4 most critical focus items
  const scored = [...active].sort((a, b) => {
    const score = (x: ChargingAlarmItem) =>
      (x.severity === '紧急' ? 100 : x.severity === '重要' ? 40 : 10) +
      (x.durationHours >= 24 ? 50 : 0) +
      (!x.pcareTicketId?.trim() ? 30 : 0) +
      x.durationHours;
    return score(b) - score(a);
  });

  const focusItems: BriefFocusItem[] = scored.slice(0, 4).map((a) => {
    const tags: string[] = [];
    if (a.severity === '紧急') tags.push('紧急');
    if (a.durationHours >= 24) tags.push(`超时 ${a.durationHours.toFixed(1)}h`);
    if (!a.pcareTicketId?.trim()) tags.push('未建 pcare 单');

    return {
      title: `${a.stationName} · ${a.title}`,
      detail: `${a.chargerCode}#${a.connectorCode}，${
        tags.length > 0 ? tags.join(' / ') + '，' : ''
      }责任人 ${a.assignee}，状态「${a.processStatus}」`,
      level: a.severity === '紧急' || a.durationHours >= 24 ? 'urgent' : 'normal',
    };
  });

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
      `尽快复核 ${pendingAccept.length} 条「待验收」告警并完成闭环归档，稳步拉升闭环率。`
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
      <span className="inline-block w-[2px] h-[13px] bg-[#1890FF] align-middle ml-0.5 animate-pulse" />
    );

    const anyFocusVisible = focusSlices.some((f) => f.visible);
    const anyActionVisible = actionSlices.some((a) => a.visible);

    return (
      <div className="space-y-3">
        <div>
          <div className="text-sm font-semibold text-[#1F1F1F] leading-snug min-h-[20px]">
            {headlineSlice.text}
            {phase === 'typing' && headlineSlice.active && cursorSpan}
          </div>
          {overviewSlice.visible && (
            <p className="mt-1 text-xs text-[#595959] leading-relaxed">
              {overviewSlice.text}
              {phase === 'typing' && overviewSlice.active && cursorSpan}
            </p>
          )}
        </div>

        {(anyFocusVisible || anyActionVisible) && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2.5 border-t border-[#F0F0F0] text-xs">
            <div className="lg:col-span-2 space-y-2">
              {anyFocusVisible && <div className="font-semibold text-[#262626]">重点关注</div>}
              <ul className="space-y-1.5">
                {focusSlices.map((item, idx) =>
                  item.visible ? (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <span
                        className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                          item.level === 'urgent' ? 'bg-[#CF1322]' : 'bg-[#8C8C8C]'
                        }`}
                      />
                      <div className="min-w-0">
                        <span className="font-medium text-[#1F1F1F]">{item.title.text}</span>
                        {phase === 'typing' && item.title.active && cursorSpan}
                        {item.detail.visible && (
                          <>
                            <span className="text-[#8C8C8C] mx-1">—</span>
                            <span className="text-[#595959]">{item.detail.text}</span>
                            {phase === 'typing' && item.detail.active && cursorSpan}
                          </>
                        )}
                      </div>
                    </li>
                  ) : null
                )}
              </ul>
            </div>

            {anyActionVisible && (
              <div className="space-y-2 lg:border-l lg:border-[#F0F0F0] lg:pl-4">
                <div className="font-semibold text-[#262626]">处置建议</div>
                <ol className="space-y-1.5 text-[#595959]">
                  {actionSlices.map((act, idx) =>
                    act.visible ? (
                      <li key={idx} className="flex items-start gap-2 leading-relaxed">
                        <span className="font-mono text-[#1890FF] shrink-0">{idx + 1}.</span>
                        <span>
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

  const isBusy = phase === 'thinking' || phase === 'typing';

  return (
    <section className="bg-white border border-[#E8E8E8] border-l-2 border-l-[#1890FF] rounded-md overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 flex items-center justify-between gap-3 bg-[#FAFAFA] border-b border-[#F0F0F0]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className={`w-4 h-4 text-[#1890FF] shrink-0 ${isBusy ? 'animate-pulse' : ''}`} />
          <span className="text-xs font-semibold text-[#1F1F1F] whitespace-nowrap shrink-0">
            AI 运维简报
          </span>
          {phase === 'thinking' && (
            <span className="text-xs text-[#8C8C8C] truncate">
              思考中 · {THINKING_STEPS[thinkingStepIdx]}
            </span>
          )}
          {!expanded && phase !== 'thinking' && targetBrief?.headline && (
            <>
              <span className="h-3 w-px bg-[#D9D9D9] shrink-0" />
              <span className="text-xs text-[#595959] truncate">{targetBrief.headline}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs">
          {phase === 'done' && generatedAt && (
            <span className="text-[#8C8C8C] font-mono hidden sm:inline">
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
            className="inline-flex items-center gap-0.5 px-2 py-1 rounded text-[#595959] hover:bg-[#EFEFEF] transition-colors cursor-pointer whitespace-nowrap"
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
                <span className="inline-block w-3 h-3 rounded-full border-2 border-[#1890FF] border-t-transparent animate-spin shrink-0" />
                <span>{THINKING_STEPS[thinkingStepIdx]}</span>
                <span className="text-[#8C8C8C] font-mono text-[11px]">
                  ({thinkingStepIdx + 1}/{THINKING_STEPS.length})
                </span>
              </div>
              <div className="space-y-2 pl-5 animate-pulse">
                <div className="h-3 bg-[#F0F0F0] rounded w-3/5" />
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
