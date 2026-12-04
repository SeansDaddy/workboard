import React, { useId } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  DiagnosisReportContent,
  DiagnosisReportInput,
  generateStandaloneDiagnosisReportHtml
} from '../../utils/diagnosisReportBuilder';

interface StructuredDiagnosisReportViewProps {
  taskInput: DiagnosisReportInput;
  report: DiagnosisReportContent;
  compact?: boolean;
  showExportActions?: boolean;
  onNotify?: (message: string) => void;
}

export const StructuredDiagnosisReportView: React.FC<StructuredDiagnosisReportViewProps> = ({
  taskInput,
  report,
  compact = false,
  showExportActions = true,
  onNotify
}) => {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const markerArrId = `arr-${uid}`;
  const markerArrRedId = `arr-r-${uid}`;

  const handleDownloadHtml = () => {
    const html = generateStandaloneDiagnosisReportHtml(taskInput, report);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `现网诊断报告_${taskInput.id}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify?.(`已导出标准化诊断报告 HTML 文件（现网诊断报告_${taskInput.id}.html）`);
  };

  const handlePrint = () => {
    window.print();
    onNotify?.('已调起浏览器打印 / 另存为 PDF 对话框');
  };

  return (
    <div
      className={`${
        compact ? 'bg-[#f6f7f9] p-3 sm:p-4 rounded-lg border border-[#e4e4e7]' : 'bg-[#f6f7f9] px-4 py-6 sm:px-6'
      } text-[#18181b] text-[14px] leading-[1.58]`}
    >
      <div className="max-w-[1020px] mx-auto">
        {/* Header Card */}
        <header className="bg-white border border-[#e4e4e7] rounded-[10px] px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex justify-between items-start gap-3 flex-wrap">
            <div className="min-w-0 flex-1">
              <h1 className="m-0 mb-1.5 text-[18px] sm:text-[20px] font-bold text-[#18181b] leading-snug">
                {report.reportTitle}
              </h1>
              <div className="text-[#52525b] text-[13px] flex flex-wrap items-center gap-y-1 gap-x-2">
                <span>
                  任务编号：
                  <code className="font-mono text-[12.5px] bg-[#f1f3f5] px-1.5 py-0.5 rounded text-[#18181b]">
                    {taskInput.id}
                  </code>
                </span>
                <span className="text-[#d4d4d8]">|</span>
                <span>
                  组件：
                  <code className="font-mono text-[12.5px] bg-[#f1f3f5] px-1.5 py-0.5 rounded text-[#18181b]">
                    {report.componentName}
                  </code>
                </span>
                <span className="text-[#d4d4d8]">|</span>
                <span>
                  缺陷/当前状态：
                  <code className="font-mono text-[12.5px] bg-[#f1f3f5] px-1.5 py-0.5 rounded text-[#18181b]">
                    {report.defectVersion}
                  </code>
                </span>
                <span className="text-[#d4d4d8]">|</span>
                <span>
                  修复/参考基线：
                  <code className="font-mono text-[12.5px] bg-[#f1f3f5] px-1.5 py-0.5 rounded text-[#18181b]">
                    {report.fixedVersion}
                  </code>
                </span>
              </div>
            </div>

            {showExportActions && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="bg-white text-[#18181b] border border-[#e4e4e7] hover:bg-[#f1f3f5] rounded-[6px] px-3 py-1.5 text-[12.5px] font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#334155]" />
                  <span>导出 HTML</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="bg-white text-[#18181b] border border-[#e4e4e7] hover:bg-[#f1f3f5] rounded-[6px] px-3 py-1.5 text-[12.5px] font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <Printer className="w-3.5 h-3.5 text-[#334155]" />
                  <span>导出 / 打印</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* 一、基本信息与故障概览 */}
        <section className="bg-white border border-[#e4e4e7] rounded-[10px] px-5 py-4 sm:px-6 sm:py-5 mt-4">
          <h2 className="m-0 mb-3.5 text-[16px] font-bold text-[#18181b] pb-2 border-b border-[#e4e4e7]">
            一、基本信息与故障概览
          </h2>
          <ul className="m-0 pl-5 list-disc space-y-2 text-[14px] text-[#18181b]">
            <li>
              <strong>局点与环境：</strong>
              {report.stationEnv}
            </li>
            <li>
              <strong>故障现象：</strong>
              {report.faultPhenomenon}
            </li>
          </ul>
        </section>

        {/* 二、根因分析与定界 */}
        <section className="bg-white border border-[#e4e4e7] rounded-[10px] px-5 py-4 sm:px-6 sm:py-5 mt-4">
          <h2 className="m-0 mb-3.5 text-[16px] font-bold text-[#18181b] pb-2 border-b border-[#e4e4e7]">
            二、根因分析与定界
          </h2>
          <ul className="m-0 pl-5 list-disc space-y-2 text-[14px] text-[#18181b]">
            <li>
              <strong>技术根因分类：</strong>
              <code className="font-mono text-[12.5px] bg-[#f1f3f5] px-1.5 py-0.5 rounded text-[#18181b]">
                {report.rootCauseCategory}
              </code>
              （{report.rootCauseCategoryNote}）。
            </li>
            <li>
              <strong>根因结论：</strong>
              {report.rootCauseConclusion}
            </li>
            <li>
              <strong>置信度：</strong>
              <strong>{report.confidenceLabel}</strong>。
            </li>
          </ul>

          {/* 故障传播链（泳道 / 时序链路图） */}
          <h3 className="mt-5 mb-2.5 text-[14px] font-bold text-[#18181b]">
            故障传播链（泳道 / 时序链路图）
          </h3>
          <div className="border border-[#e4e4e7] rounded-[8px] p-3.5 bg-white">
            <div className="overflow-x-auto">
              <svg
                viewBox="0 0 960 275"
                className="w-full min-w-[720px] h-[275px]"
                role="img"
                aria-label="故障传播链泳道时序图"
              >
                <defs>
                  <marker
                    id={markerArrId}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155" />
                  </marker>
                  <marker
                    id={markerArrRedId}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#b91c1c" />
                  </marker>
                </defs>

                <line x1="150" y1="22" x2="940" y2="22" stroke="#cbd5e1" strokeWidth="1" />
                <text x="190" y="15" textAnchor="middle" fontSize="11" fontWeight="600" fill="#52525b">
                  {report.swimlane.timeLabels[0]}
                </text>
                <text x="395" y="15" textAnchor="middle" fontSize="11" fontWeight="600" fill="#52525b">
                  {report.swimlane.timeLabels[1]}
                </text>
                <text x="605" y="15" textAnchor="middle" fontSize="11" fontWeight="600" fill="#b91c1c">
                  {report.swimlane.timeLabels[2]}
                </text>
                <text x="825" y="15" textAnchor="middle" fontSize="11" fontWeight="600" fill="#b91c1c">
                  {report.swimlane.timeLabels[3]}
                </text>

                <rect x="10" y="28" width="940" height="76" rx="6" fill="#f8fafc" stroke="#e4e4e7" />
                <rect x="10" y="110" width="940" height="78" rx="6" fill="#ffffff" stroke="#e4e4e7" />
                <rect x="10" y="194" width="940" height="72" rx="6" fill="#f8fafc" stroke="#e4e4e7" />

                <text x="22" y="70" fontSize="12.5" fontWeight="700" fill="#18181b">
                  {report.swimlane.laneNames[0]}
                </text>
                <text x="22" y="153" fontSize="12.5" fontWeight="700" fill="#18181b">
                  {report.swimlane.laneNames[1]}
                </text>
                <text x="22" y="234" fontSize="12.5" fontWeight="700" fill="#18181b">
                  {report.swimlane.laneNames[2]}
                </text>

                <rect x="145" y="40" width="160" height="50" rx="6" fill="#ffffff" stroke="#334155" strokeWidth="1.3" />
                <text x="225" y="60" textAnchor="middle" fontSize="12" fontWeight="700" fill="#18181b">
                  {report.swimlane.nodes[0].title}
                </text>
                <text x="225" y="77" textAnchor="middle" fontSize="11" fill="#52525b">
                  {report.swimlane.nodes[0].sub}
                </text>

                <line
                  x1="225"
                  y1="90"
                  x2="225"
                  y2="122"
                  stroke="#334155"
                  strokeWidth="1.4"
                  markerEnd={`url(#${markerArrId})`}
                />

                <rect x="145" y="126" width="165" height="50" rx="6" fill="#ffffff" stroke="#334155" strokeWidth="1.3" />
                <text x="227" y="146" textAnchor="middle" fontSize="12" fontWeight="700" fill="#18181b">
                  {report.swimlane.nodes[1].title}
                </text>
                <text x="227" y="163" textAnchor="middle" fontSize="11" fill="#52525b">
                  {report.swimlane.nodes[1].sub}
                </text>

                <line
                  x1="310"
                  y1="151"
                  x2="345"
                  y2="151"
                  stroke="#b91c1c"
                  strokeWidth="1.4"
                  markerEnd={`url(#${markerArrRedId})`}
                />

                <rect x="350" y="126" width="175" height="50" rx="6" fill="#fef2f2" stroke="#b91c1c" strokeWidth="1.4" />
                <text x="437" y="146" textAnchor="middle" fontSize="12" fontWeight="700" fill="#b91c1c">
                  {report.swimlane.nodes[2].title}
                </text>
                <text x="437" y="163" textAnchor="middle" fontSize="11" fill="#7f1d1d">
                  {report.swimlane.nodes[2].sub}
                </text>

                <path
                  d="M 437 176 L 437 206 L 540 206"
                  fill="none"
                  stroke="#b91c1c"
                  strokeWidth="1.4"
                  markerEnd={`url(#${markerArrRedId})`}
                />

                <rect x="545" y="202" width="180" height="52" rx="6" fill="#fef2f2" stroke="#b91c1c" strokeWidth="1.5" />
                <text x="635" y="223" textAnchor="middle" fontSize="12" fontWeight="700" fill="#b91c1c">
                  {report.swimlane.nodes[3].title}
                </text>
                <text x="635" y="241" textAnchor="middle" fontSize="11" fill="#7f1d1d">
                  {report.swimlane.nodes[3].sub}
                </text>

                <line
                  x1="725"
                  y1="228"
                  x2="755"
                  y2="228"
                  stroke="#b91c1c"
                  strokeWidth="1.5"
                  markerEnd={`url(#${markerArrRedId})`}
                />

                <rect x="760" y="200" width="180" height="56" rx="6" fill="#fef2f2" stroke="#b91c1c" strokeWidth="1.7" />
                <text x="850" y="222" textAnchor="middle" fontSize="12" fontWeight="700" fill="#b91c1c">
                  {report.swimlane.nodes[4].title}
                </text>
                <text x="850" y="240" textAnchor="middle" fontSize="11" fontWeight="600" fill="#7f1d1d">
                  {report.swimlane.nodes[4].sub}
                </text>
              </svg>
            </div>
            <p className="mt-3 pt-2.5 border-t border-[#e4e4e7] text-[13px] text-[#52525b] leading-relaxed m-0">
              {report.swimlane.summaryNote}
            </p>
          </div>

          {/* 定界证据（纵向排列：配置 / 告警列表 / 日志 / 性能） */}
          <h3 className="mt-5 mb-2.5 text-[14px] font-bold text-[#18181b]">
            定界证据（纵向排列：配置 / 告警列表 / 日志 / 性能）
          </h3>
          <div className="flex flex-col gap-3.5 mt-2.5">
            {/* 证据 1：配置参数核对表 */}
            <div className="border border-[#e4e4e7] rounded-[8px] px-4 py-3.5 bg-white">
              <div className="text-[13.5px] font-bold text-[#18181b] mb-2.5 pb-1.5 border-b border-[#e4e4e7]">
                证据 1：配置参数核对表
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b]">
                        配置项
                      </th>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b]">
                        当前现网配置
                      </th>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b]">
                        参考/稳健基线
                      </th>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b]">
                        定界状态
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.configTable.map((row, idx) => (
                      <tr key={idx}>
                        <td className="border border-[#e4e4e7] px-2.5 py-2 text-[#18181b]">{row.item}</td>
                        <td className="border border-[#e4e4e7] px-2.5 py-2">
                          <code className="font-mono text-[12.5px] bg-[#f1f3f5] px-1.5 py-0.5 rounded text-[#18181b]">
                            {row.current}
                          </code>
                        </td>
                        <td className="border border-[#e4e4e7] px-2.5 py-2">
                          <code className="font-mono text-[12.5px] bg-[#f1f3f5] px-1.5 py-0.5 rounded text-[#18181b]">
                            {row.baseline}
                          </code>
                        </td>
                        <td
                          className={`border border-[#e4e4e7] px-2.5 py-2 ${
                            row.isAlert ? 'text-[#b91c1c] font-bold' : 'text-[#18181b]'
                          }`}
                        >
                          {row.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 证据 2：关联告警列表 */}
            <div className="border border-[#e4e4e7] rounded-[8px] px-4 py-3.5 bg-white">
              <div className="text-[13.5px] font-bold text-[#18181b] mb-2.5 pb-1.5 border-b border-[#e4e4e7]">
                证据 2：关联告警列表
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b] whitespace-nowrap">
                        告警 ID
                      </th>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b]">
                        告警名称
                      </th>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b] whitespace-nowrap">
                        告警级别
                      </th>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b]">
                        触发设备
                      </th>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b] whitespace-nowrap">
                        发生时间
                      </th>
                      <th className="border border-[#e4e4e7] px-2.5 py-2 text-left bg-[#f1f3f5] font-bold text-[#18181b]">
                        处理状态
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.alarmList.map((alarm, idx) => (
                      <tr key={idx}>
                        <td className="border border-[#e4e4e7] px-2.5 py-2 whitespace-nowrap">
                          <code className="font-mono tabular-nums text-[12.5px] bg-[#f1f3f5] px-1.5 py-0.5 rounded text-[#18181b]">
                            {alarm.alarmId}
                          </code>
                        </td>
                        <td className="border border-[#e4e4e7] px-2.5 py-2 text-[#18181b]">{alarm.alarmName}</td>
                        <td
                          className={`border border-[#e4e4e7] px-2.5 py-2 whitespace-nowrap ${
                            alarm.severity === '严重'
                              ? 'text-[#b91c1c] font-bold'
                              : alarm.severity === '重要'
                              ? 'text-[#b45309] font-semibold'
                              : 'text-[#52525b]'
                          }`}
                        >
                          {alarm.severity}
                        </td>
                        <td className="border border-[#e4e4e7] px-2.5 py-2 text-[#18181b]">{alarm.sourceDevice}</td>
                        <td className="border border-[#e4e4e7] px-2.5 py-2 whitespace-nowrap">
                          <code className="font-mono tabular-nums text-[12.5px] bg-[#f1f3f5] px-1.5 py-0.5 rounded text-[#18181b]">
                            {alarm.occurredAt}
                          </code>
                        </td>
                        <td
                          className={`border border-[#e4e4e7] px-2.5 py-2 ${
                            alarm.isRootTrigger ? 'text-[#b91c1c] font-bold' : 'text-[#18181b]'
                          }`}
                        >
                          {alarm.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 证据 3：带时间戳的关键操作与告警日志 */}
            <div className="border border-[#e4e4e7] rounded-[8px] px-4 py-3.5 bg-white">
              <div className="text-[13.5px] font-bold text-[#18181b] mb-2.5 pb-1.5 border-b border-[#e4e4e7]">
                证据 3：带时间戳的关键操作与告警日志
              </div>
              <div className="bg-[#fafafa] border border-[#e4e4e7] rounded-[6px] px-3 py-2.5 font-mono text-[12px] leading-[1.65] overflow-x-auto">
                {report.logs.map((l, idx) => (
                  <div
                    key={idx}
                    className={`whitespace-nowrap ${l.isAlert ? 'text-[#b91c1c] font-semibold' : 'text-[#18181b]'}`}
                  >
                    {l.text}
                  </div>
                ))}
              </div>
            </div>

            {/* 证据 4：性能指标时序曲线图 */}
            <div className="border border-[#e4e4e7] rounded-[8px] px-4 py-3.5 bg-white overflow-x-auto">
              <div className="text-[13.5px] font-bold text-[#18181b] mb-2.5 pb-1.5 border-b border-[#e4e4e7]">
                {report.perfChart.title}
              </div>
              <svg
                viewBox="0 0 900 220"
                className="w-full min-w-[680px] h-[220px]"
                role="img"
                aria-label="性能指标时序曲线图"
              >
                <line x1="65" y1="25" x2="65" y2="175" stroke="#94a3b8" strokeWidth="1" />
                <line x1="65" y1="175" x2="860" y2="175" stroke="#94a3b8" strokeWidth="1" />
                <line
                  x1="65"
                  y1={report.perfChart.thresholdY}
                  x2="860"
                  y2={report.perfChart.thresholdY}
                  stroke="#b91c1c"
                  strokeDasharray="5 4"
                />
                <text
                  x="856"
                  y={report.perfChart.thresholdY - 5}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="700"
                  fill="#b91c1c"
                >
                  {report.perfChart.thresholdLabel}
                </text>
                <line x1="65" y1="75" x2="860" y2="75" stroke="#e4e4e7" strokeDasharray="3 3" />
                <text x="58" y="79" textAnchor="end" fontSize="11" fill="#52525b">
                  {report.perfChart.yTicks[0]}
                </text>
                <text x="58" y="119" textAnchor="end" fontSize="11" fill="#52525b">
                  {report.perfChart.yTicks[1]}
                </text>
                <text x="58" y="179" textAnchor="end" fontSize="11" fill="#52525b">
                  {report.perfChart.yTicks[2]}
                </text>

                <text x="80" y="193" fontSize="11" fill="#52525b">
                  {report.perfChart.xTicks[0]}
                </text>
                <text x="275" y="193" fontSize="11" fill="#52525b">
                  {report.perfChart.xTicks[1]}
                </text>
                <text x="470" y="193" fontSize="11" fill="#52525b">
                  {report.perfChart.xTicks[2]}
                </text>
                <text x="665" y="193" fontSize="11" fill="#b91c1c">
                  {report.perfChart.xTicks[3]}
                </text>
                <text x="830" y="193" fontSize="11" fill="#52525b">
                  {report.perfChart.xTicks[4]}
                </text>

                {report.perfChart.series.map((s, idx) => (
                  <polyline
                    key={idx}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={s.dashed ? '1.8' : '2.2'}
                    strokeDasharray={s.dashed ? '6 3' : undefined}
                    points={s.points}
                  />
                ))}

                <line x1="70" y1="212" x2="94" y2="212" stroke={report.perfChart.series[0].color} strokeWidth="2.2" />
                <text x="100" y="216" fontSize="11.5" fill="#18181b">
                  {report.perfChart.series[0].label}
                </text>

                <line x1="330" y1="212" x2="354" y2="212" stroke={report.perfChart.series[1].color} strokeWidth="2" />
                <text x="360" y="216" fontSize="11.5" fill="#18181b">
                  {report.perfChart.series[1].label}
                </text>

                <line
                  x1="590"
                  y1="212"
                  x2="614"
                  y2="212"
                  stroke={report.perfChart.series[2].color}
                  strokeWidth="1.8"
                  strokeDasharray="6 3"
                />
                <text x="620" y="216" fontSize="11.5" fill="#18181b">
                  {report.perfChart.series[2].label}
                </text>
              </svg>
            </div>
          </div>

          {/* 已排除项 */}
          <div className="border border-[#e4e4e7] rounded-[8px] p-3.5 bg-[#fafafa] mt-3.5">
            <div className="text-[13px] font-bold text-[#18181b] mb-2">已排除项</div>
            <p className="m-0 text-[13px] text-[#18181b]">{report.excludedReason}</p>
          </div>
        </section>

        {/* 三、现场处置与恢复措施 */}
        <section className="bg-white border border-[#e4e4e7] rounded-[10px] px-5 py-4 sm:px-6 sm:py-5 mt-4">
          <h2 className="m-0 mb-3.5 text-[16px] font-bold text-[#18181b] pb-2 border-b border-[#e4e4e7]">
            三、现场处置与恢复措施
          </h2>
          <ul className="m-0 pl-5 list-disc space-y-2 text-[14px] text-[#18181b]">
            <li>
              <strong>临时规避：</strong>
              {report.remediation.temporaryWorkaround}
            </li>
            <li>
              <strong>参数/消缺与并网恢复：</strong>
              {report.remediation.recoveryAction}
              <p className="mt-1.5 mb-0 text-[#52525b] text-[13px]">{report.remediation.recoveryNote}</p>
            </li>
            <li>
              <strong>版本升级与闭环验证：</strong>
              {report.remediation.upgradeOrVerify}
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};
