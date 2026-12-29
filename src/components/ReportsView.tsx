import React, { useMemo, useState } from 'react';
import { Copy, Download, Upload } from 'lucide-react';
import type { FinalInspection, LogEntry, SampleRecord } from '../types';
import { SEVERITY_META } from '../data/defects';
import { dmy, formatNum, tight, today } from '../utils/format';
import { exportFinalsXlsx, exportLogsXlsx, importFobReportExcel } from '../utils/excel';
import { MonthPicker } from './MonthPicker';

interface ReportsViewProps {
  logs: LogEntry[];
  finals: FinalInspection[];
  samples: SampleRecord[];
  onImportFobFinals: (items: FinalInspection[], months: string[]) => void;
  onCopyText: (text: string) => void;
  onToast: (msg: string) => void;
}

type PeriodMode = 'day' | 'month' | 'year';

export const ReportsView: React.FC<ReportsViewProps> = ({
  logs,
  finals,
  samples,
  onImportFobFinals,
  onCopyText,
  onToast,
}) => {
  const [mode, setMode] = useState<PeriodMode>('month');
  const [dayVal, setDayVal] = useState(today());
  const [monthVal, setMonthVal] = useState(today().slice(0, 7));
  const [yearVal, setYearVal] = useState(today().slice(0, 4));

  const periodPrefix = mode === 'day' ? dayVal : mode === 'month' ? monthVal : yearVal;

  const activeMonths = useMemo(() => {
    const s = new Set<string>();
    logs.forEach((l) => l.date && s.add(l.date.slice(0, 7)));
    samples.forEach((sp) => sp.date && s.add(sp.date.slice(0, 7)));
    finals.forEach((f) => {
      const k = f.reportMonth || f.date;
      if (k && k.length >= 7) s.add(k.slice(0, 7));
    });
    return s;
  }, [logs, finals, samples]);

  const periodLogs = useMemo(
    () => logs.filter((l) => l.date.startsWith(periodPrefix)),
    [logs, periodPrefix]
  );

  const periodSamples = useMemo(
    () => samples.filter((s) => s.date.startsWith(periodPrefix)),
    [samples, periodPrefix]
  );

  const doneFinals = useMemo(
    () =>
      finals.filter((f) => {
        const key = mode !== 'day' && f.reportMonth ? f.reportMonth : f.date;
        return key.startsWith(periodPrefix) && (f.src === 'bc' || f.src === 'tay' || f.status === 'Đạt' || f.status === 'Không đạt' || f.status === 'Pass w/ comment');
      }),
    [finals, mode, periodPrefix]
  );

  // KPI metrics including FPY (First Pass Yield) & real Defect Rate %
  const kpi = useMemo(() => {
    const firstAttempt = doneFinals.filter((f) => (f.attempt || 1) === 1);
    const firstPass = firstAttempt.filter(
      (f) => f.status === 'Đạt' || f.status === 'Pass w/ comment'
    );
    const fpy = firstAttempt.length > 0 ? (firstPass.length / firstAttempt.length) * 100 : null;

    let totalDefects = 0;
    let totalSampleChecked = 0;
    periodLogs.forEach((l) => {
      totalDefects += l.defects.reduce((a, b) => a + b.count, 0);
      totalSampleChecked += l.sampleChecked || 0;
    });
    const defectRate =
      totalSampleChecked > 0 ? (totalDefects / totalSampleChecked) * 100 : null;

    const samplePcs = periodSamples.reduce((a, b) => a + (b.qty || 0), 0);
    const fails = doneFinals.filter((f) => f.status === 'Không đạt').length;

    return {
      finalLots: doneFinals.length,
      fpy,
      defectRate,
      totalDefects,
      totalSampleChecked,
      fails,
      samplePcs,
      logCount: periodLogs.length,
    };
  }, [doneFinals, periodLogs, periodSamples]);

  // Pareto Top Defects from real structured defect quantities
  const paretoDefects = useMemo(() => {
    const map = new Map<
      string,
      { label: string; severity: 'critical' | 'major' | 'minor'; count: number }
    >();
    periodLogs.forEach((l) => {
      l.defects.forEach((d) => {
        const cur = map.get(d.code);
        if (cur) cur.count += d.count;
        else map.set(d.code, { label: d.label, severity: d.severity, count: d.count });
      });
    });
    const list = [...map.values()].sort((a, b) => b.count - a.count);
    const grand = list.reduce((a, b) => a + b.count, 0);
    return { list: list.slice(0, 8), grand };
  }, [periodLogs]);

  // Factory / Line defect count
  const lineStats = useMemo(() => {
    const map = new Map<string, number>();
    periodLogs.forEach((l) => {
      const k = [l.factory, l.line].filter(Boolean).join(' – ') || 'Chưa ghi chuyền';
      const cnt = l.defects.reduce((a, b) => a + b.count, 0) || 1;
      map.set(k, (map.get(k) ?? 0) + cnt);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [periodLogs]);

  // By-Customer Final Summary Table
  const custRows = useMemo(() => {
    const custs = [...new Set(doneFinals.map((f) => f.customer))].sort((a, b) =>
      a.localeCompare(b, 'vi')
    );
    const summarize = (name: string, arr: FinalInspection[]) => {
      const qa = arr.filter((f) => f.insp === 'QA');
      const st = new Set<string>();
      const po = new Set<string>();
      arr.forEach((f) => {
        const k = tight(f.style);
        if (k) st.add(k);
        String(f.po || '')
          .split(/[\/,;&+\s]+/)
          .filter((x) => /\d{3,}/.test(x))
          .forEach((x) => po.add(`${k}|${x}`));
      });
      return {
        name,
        qaLots: qa.length,
        buyerLots: arr.length - qa.length,
        totalLots: arr.length,
        styles: st.size,
        pos: po.size,
        qty: arr.reduce((a, b) => a + (b.qty || 0), 0),
        qaQty: qa.reduce((a, b) => a + (b.qty || 0), 0),
        fails: arr.filter((f) => f.status === 'Không đạt').length,
      };
    };
    return {
      rows: custs.map((c) => summarize(c, doneFinals.filter((f) => f.customer === c))),
      total: summarize('Tổng cộng', doneFinals),
    };
  }, [doneFinals]);

  const buildZaloReport = () => {
    const periodLabel =
      mode === 'day'
        ? `ngày ${dmy(dayVal)}`
        : mode === 'month'
        ? `tháng ${monthVal.slice(5)}/${monthVal.slice(0, 4)}`
        : `năm ${yearVal}`;
    const lines = [
      `BÁO CÁO QA MAY MẶC - ${periodLabel.toUpperCase()}`,
      `• Lượt Final đã kiểm: ${kpi.finalLots} (Không đạt: ${kpi.fails}${kpi.fpy !== null ? `, FPY: ${kpi.fpy.toFixed(1)}%` : ''})`,
      `• Nhật ký phát sinh: ${kpi.logCount} mục (${kpi.totalDefects} lỗi${kpi.defectRate !== null ? `, tỷ lệ lỗi ${kpi.defectRate.toFixed(1)}%` : ''})`,
      `• Mẫu đã kiểm: ${kpi.samplePcs} cái`,
      paretoDefects.list.length > 0
        ? `\nTop lỗi ghi nhận:\n${paretoDefects.list
            .slice(0, 5)
            .map((d, i) => `  ${i + 1}. ${d.label} (${SEVERITY_META[d.severity].short}): ${d.count}`)
            .join('\n')}`
        : '',
    ];
    return lines.filter(Boolean).join('\n');
  };

  const handleFobUpload = async (file: File) => {
    try {
      const res = await importFobReportExcel(file);
      if (!res.items.length) {
        onToast('Không tìm thấy sheet tháng dạng T1.2026 / T01-2026 trong file này.');
        return;
      }
      onImportFobFinals(res.items, res.months);
      onToast(`Đã nhập ${res.items.length} lượt Final từ ${res.months.length} tháng.`);
    } catch {
      onToast('Không đọc được file Excel báo cáo.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as PeriodMode)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="day">Theo ngày</option>
            <option value="month">Theo tháng</option>
            <option value="year">Theo năm</option>
          </select>
          {mode === 'day' && (
            <input
              type="date"
              value={dayVal}
              onChange={(e) => setDayVal(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          )}
          {mode === 'month' && (
            <MonthPicker
              value={monthVal}
              onChange={setMonthVal}
              activeMonths={activeMonths}
              ariaLabel="Chọn tháng báo cáo"
            />
          )}
          {mode === 'year' && (
            <input
              type="number"
              min={2020}
              max={2100}
              value={yearVal}
              onChange={(e) => setYearVal(e.target.value)}
              className="w-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold cursor-pointer hover:opacity-90">
            <Upload className="w-3.5 h-3.5" /> Nhập FOB Excel
            <input
              type="file"
              accept=".xlsx,.xls"
              hidden
              onChange={(e) => {
                if (e.target.files?.[0]) handleFobUpload(e.target.files[0]);
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => onCopyText(buildZaloReport())}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151c28] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Copy className="w-3.5 h-3.5" /> Copy gửi Zalo
          </button>
          <button
            type="button"
            onClick={() => {
              const ok = exportLogsXlsx(`QA-nhat-ky-${periodPrefix}.xlsx`, periodLogs);
              if (!ok) onToast('Kỳ này chưa có nhật ký để xuất Excel.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151c28] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Xuất Excel
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Tỷ lệ đạt lần đầu (FPY)',
            value: kpi.fpy !== null ? `${kpi.fpy.toFixed(1)}%` : '—',
            sub: `${kpi.finalLots} lượt Final đã chốt`,
          },
          {
            label: 'Tỷ lệ lỗi mẫu kiểm',
            value: kpi.defectRate !== null ? `${kpi.defectRate.toFixed(1)}%` : '—',
            sub:
              kpi.totalSampleChecked > 0
                ? `${kpi.totalDefects} lỗi / ${formatNum(kpi.totalSampleChecked)} sp`
                : `${kpi.totalDefects} lỗi có đếm số lượng`,
          },
          {
            label: 'Lượt Final Không đạt',
            value: String(kpi.fails),
            sub: `Trên ${kpi.finalLots} lượt kiểm`,
          },
          {
            label: 'Mẫu đã kiểm (cái)',
            value: formatNum(kpi.samplePcs),
            sub: `${kpi.logCount} ghi chép phát sinh`,
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-4"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{card.label}</div>
            <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-1">
              {card.value}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Customer Final Summary Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Tổng hợp kiểm Final theo khách hàng
          </h3>
          {doneFinals.length > 0 && (
            <button
              type="button"
              onClick={() => exportFinalsXlsx(`Final-${periodPrefix}.xlsx`, doneFinals)}
              className="text-xs font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
            >
              Xuất Excel phần Final
            </button>
          )}
        </div>

        {doneFinals.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            Kỳ này chưa có lượt Final nào đã xác nhận kết quả hoặc nhập từ báo cáo FOB.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse font-mono-num">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-left">
                  <th className="py-2 pr-3 font-sans">Khách hàng</th>
                  <th className="py-2 px-2 text-right">QA kiểm</th>
                  <th className="py-2 px-2 text-right">Khách</th>
                  <th className="py-2 px-2 text-right">Tổng lượt</th>
                  <th className="py-2 px-2 text-right">Mã</th>
                  <th className="py-2 px-2 text-right">PO</th>
                  <th className="py-2 px-2 text-right">Sản lượng</th>
                  <th className="py-2 pl-2 text-right">Không đạt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {custRows.rows.map((r) => (
                  <tr key={r.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2 pr-3 font-sans font-semibold text-slate-900 dark:text-slate-100">
                      {r.name}
                    </td>
                    <td className="py-2 px-2 text-right">{r.qaLots}</td>
                    <td className="py-2 px-2 text-right">{r.buyerLots}</td>
                    <td className="py-2 px-2 text-right font-semibold">{r.totalLots}</td>
                    <td className="py-2 px-2 text-right">{r.styles}</td>
                    <td className="py-2 px-2 text-right">{r.pos}</td>
                    <td className="py-2 px-2 text-right">{formatNum(r.qty)}</td>
                    <td
                      className={`py-2 pl-2 text-right font-semibold ${
                        r.fails > 0 ? 'text-red-700 dark:text-red-400' : 'text-slate-400'
                      }`}
                    >
                      {r.fails}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50 dark:bg-slate-900/60 font-bold text-slate-900 dark:text-white">
                  <td className="py-2 pr-3 font-sans">{custRows.total.name}</td>
                  <td className="py-2 px-2 text-right">{custRows.total.qaLots}</td>
                  <td className="py-2 px-2 text-right">{custRows.total.buyerLots}</td>
                  <td className="py-2 px-2 text-right">{custRows.total.totalLots}</td>
                  <td className="py-2 px-2 text-right">{custRows.total.styles}</td>
                  <td className="py-2 px-2 text-right">{custRows.total.pos}</td>
                  <td className="py-2 px-2 text-right">{formatNum(custRows.total.qty)}</td>
                  <td className="py-2 pl-2 text-right text-red-700 dark:text-red-400">
                    {custRows.total.fails}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pareto Top Defects & Factory/Line Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Biểu đồ Pareto lỗi (theo số lượng thực tế)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tổng cộng {paretoDefects.grand} lỗi phân loại Critical / Major / Minor
            </p>
          </div>
          {paretoDefects.list.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">Chưa có lỗi nào được đếm trong kỳ này.</p>
          ) : (
            <div className="space-y-2.5">
              {paretoDefects.list.map((d) => {
                const max = paretoDefects.list[0].count;
                const pct = paretoDefects.grand > 0 ? (d.count / paretoDefects.grand) * 100 : 0;
                const barColor =
                  d.severity === 'critical'
                    ? 'bg-red-600 dark:bg-red-500'
                    : d.severity === 'major'
                    ? 'bg-amber-500 dark:bg-amber-400'
                    : 'bg-[#1e3a8a] dark:bg-[#8ca8f0]';
                return (
                  <div key={d.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 dark:text-slate-200 truncate">
                        {d.label}
                      </span>
                      <span className="font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                        <b className="text-slate-900 dark:text-white">{d.count}</b> ({pct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${Math.max(4, (d.count / max) * 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Phát sinh theo xưởng / chuyền may
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Nhận diện nhanh chuyền cần ưu tiên kiểm soát chất lượng
            </p>
          </div>
          {lineStats.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">Chưa có dữ liệu chuyền may trong kỳ này.</p>
          ) : (
            <div className="space-y-2.5">
              {lineStats.map(([label, cnt]) => {
                const max = lineStats[0][1];
                return (
                  <div key={label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 dark:text-slate-200 truncate">{label}</span>
                      <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                        {cnt} lỗi
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1e3a8a] dark:bg-[#8ca8f0]"
                        style={{ width: `${Math.max(5, (cnt / max) * 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
