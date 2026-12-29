import React from 'react';
import {
  AlertTriangle,
  CheckSquare,
  CalendarClock,
  FileText,
  Search,
  Check,
  X,
} from 'lucide-react';
import type {
  AuditItem,
  CustomerAqlProfile,
  FinalInspection,
  FinalStatus,
  LogEntry,
  SampleRecord,
} from '../types';
import { getCustomerAqlProfile, shortAqlSummary } from '../data/aql';
import { SEVERITY_META } from '../data/defects';
import {
  countChecklistDone,
  dm,
  dmy,
  formatNum,
  getAuditDueMeta,
  getDueMeta,
  getSampleAlertsForStyle,
  isFinalOpen,
  statusBadgeClass,
  styleMatches,
  today,
  weekdayShort,
} from '../utils/format';

export const FinalCard: React.FC<{
  item: FinalInspection;
  warnDays: number;
  profiles: CustomerAqlProfile[];
  samples: SampleRecord[];
  logs: LogEntry[];
  onConfirm: (f: FinalInspection, status?: FinalStatus) => void;
  onReschedule: (f: FinalInspection) => void;
  onEdit: (f: FinalInspection) => void;
  onOpenSearch: (query: string) => void;
  onOpenAql: (qty: number, customer: string) => void;
}> = ({
  item,
  warnDays,
  profiles,
  samples,
  logs,
  onConfirm,
  onReschedule,
  onEdit,
  onOpenSearch,
  onOpenAql,
}) => {
  const due = getDueMeta(item, warnDays);
  const open = isFinalOpen(item);
  const profile = getCustomerAqlProfile(item.customer, profiles);
  const aqlLine =
    item.qty > 0
      ? shortAqlSummary(item.qty, profile.level, profile.major, profile.minor)
      : '';
  const checklistDone = countChecklistDone(item.checklist);
  const { warnings: sampleWarnings, hasApprovedPP } = getSampleAlertsForStyle(
    item.style,
    samples
  );
  const relLogs = logs.filter((l) => l.sourceFinalId !== item.id && styleMatches(l.style, item.style));
  const showNoPpWarn = open && item.style && !hasApprovedPP && samples.some((s) => styleMatches(s.style, item.style));

  const dateText = `${weekdayShort(item.date)} ${
    item.date.slice(0, 4) === today().slice(0, 4) ? dm(item.date) : dmy(item.date)
  }`;

  return (
    <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-4 space-y-2.5 transition-colors hover:border-slate-300 dark:hover:border-slate-700">
      {/* Top quiet header row */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <span className="font-bold font-mono-num text-slate-900 dark:text-slate-100">
              {dateText}
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span className="font-bold text-slate-900 dark:text-slate-100">
              {item.customer}
            </span>
            {item.brand && (
              <>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-600 dark:text-slate-300 font-medium">{item.brand}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {item.style && <span>Mã {item.style}</span>}
            {item.po && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.po}</span>
              </>
            )}
            {item.qty > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>SL {formatNum(item.qty)}</span>
              </>
            )}
            {item.factory && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans">{item.factory}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {item.attempt >= 2 && (
            <span className="px-2 py-0.5 rounded border text-[11px] font-semibold bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70">
              Kiểm lại L{item.attempt}
            </span>
          )}
          {item.insp && (
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1.5">
              {item.insp === 'QA' ? 'QA kiểm' : 'Khách kiểm'}
            </span>
          )}
          {due ? (
            <span
              className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                due.tone === 'bad'
                  ? 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70'
                  : due.tone === 'warn'
                  ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70'
                  : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
              }`}
            >
              {due.label}
            </span>
          ) : (
            <span
              className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(
                item.status
              )}`}
            >
              {item.status}
            </span>
          )}
        </div>
      </div>

      {/* Cross-stage Risk Alerts from PP / Top Samples */}
      {(sampleWarnings.length > 0 || showNoPpWarn) && (
        <div className="rounded-lg bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/50 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 space-y-1">
          {showNoPpWarn && (
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Chưa thấy mẫu PP / Top được duyệt đạt cho mã {item.style}</span>
            </div>
          )}
          {sampleWarnings.slice(0, 2).map((w) => (
            <div key={w.id} className="leading-snug">
              <span className="font-semibold">Lưu ý từ mẫu {w.type} ({dm(w.date)}):</span>{' '}
              {[w.defect, w.fit].filter(Boolean).join(' · ')}
            </div>
          ))}
        </div>
      )}

      {/* AQL quick preview & checklist progress */}
      {(aqlLine || checklistDone > 0 || (item.rescheduleHistory?.length ?? 0) > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {aqlLine && (
            <button
              type="button"
              onClick={() => onOpenAql(item.qty, item.customer)}
              className="font-mono-num hover:text-[#1e3a8a] dark:hover:text-[#8ca8f0] hover:underline text-left"
            >
              {aqlLine}
            </button>
          )}
          {checklistDone > 0 && (
            <span className="inline-flex items-center gap-1 font-mono-num">
              <CheckSquare className="w-3.5 h-3.5" /> Checklist {checklistDone}/5
            </span>
          )}
          {item.rescheduleHistory && item.rescheduleHistory.length > 0 && (
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              Đã dời {item.rescheduleHistory.length} lần
            </span>
          )}
        </div>
      )}

      {/* Notes & Failure Reason */}
      {(item.why || item.note || item.memo) && (
        <div className="text-xs text-slate-700 dark:text-slate-300 space-y-0.5 leading-relaxed">
          {item.why && (
            <p className="text-red-700 dark:text-red-400 font-medium">Lý do: {item.why}</p>
          )}
          {item.note && <p>{item.note}</p>}
          {item.memo && <p className="text-slate-500 dark:text-slate-400">Ghi chú riêng: {item.memo}</p>}
        </div>
      )}

      {/* Colors expandable */}
      {item.colors && (
        <details className="text-xs text-slate-500 dark:text-slate-400">
          <summary className="cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 select-none">
            Màu ({item.colors.split(';').filter((x) => x.trim()).length})
          </summary>
          <p className="mt-1 pl-2 text-slate-700 dark:text-slate-300">{item.colors}</p>
        </details>
      )}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-2">
          {(item.style || item.po) && (
            <button
              type="button"
              onClick={() => onOpenSearch(item.style || item.po)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#1e3a8a] dark:hover:text-[#8ca8f0]"
            >
              <Search className="w-3.5 h-3.5" /> Hồ sơ
              {relLogs.length > 0 && ` (${relLogs.length})`}
            </button>
          )}
          {open && (
            <button
              type="button"
              onClick={() => onReschedule(item)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400"
            >
              <CalendarClock className="w-3.5 h-3.5" /> Dời lịch
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          {open && (
            <>
              <button
                type="button"
                onClick={() => onConfirm(item, 'Đạt')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
              >
                <Check className="w-3.5 h-3.5" /> Đạt
              </button>
              <button
                type="button"
                onClick={() => onConfirm(item, 'Không đạt')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-500"
              >
                <X className="w-3.5 h-3.5" /> Fail
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Sửa
          </button>
        </div>
      </div>
    </article>
  );
};

export const LogCard: React.FC<{
  item: LogEntry;
  onEdit: (l: LogEntry) => void;
  onOpenCapa: (l: LogEntry) => void;
  onZoomPhoto: (url: string, label: string) => void;
}> = ({ item, onEdit, onOpenCapa, onZoomPhoto }) => {
  const crit = item.defects.filter((d) => d.severity === 'critical').reduce((a, b) => a + b.count, 0);
  const maj = item.defects.filter((d) => d.severity === 'major').reduce((a, b) => a + b.count, 0);
  const min = item.defects.filter((d) => d.severity === 'minor').reduce((a, b) => a + b.count, 0);

  return (
    <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-4 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <span className="font-bold text-slate-900 dark:text-slate-100">{item.customer}</span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span className="text-slate-600 dark:text-slate-300 font-medium">{item.type}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {item.style && <span>Mã {item.style}</span>}
            {item.po && <span>· {item.po}</span>}
            {item.factory && <span className="font-sans">· {item.factory}</span>}
            {item.line && <span className="font-sans">· {item.line}</span>}
            {item.sampleChecked ? <span>· Mẫu {item.sampleChecked} sp</span> : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {item.result && (
            <span
              className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(
                item.result
              )}`}
            >
              {item.result}
            </span>
          )}
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Sửa
          </button>
        </div>
      </div>

      {/* Defect breakdown counts */}
      {item.defects.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num">
          {crit > 0 && (
            <span className={`px-2 py-0.5 rounded border font-semibold ${SEVERITY_META.critical.cls}`}>
              Critical: {crit}
            </span>
          )}
          {maj > 0 && (
            <span className={`px-2 py-0.5 rounded border font-semibold ${SEVERITY_META.major.cls}`}>
              Major: {maj}
            </span>
          )}
          {min > 0 && (
            <span className={`px-2 py-0.5 rounded border font-semibold ${SEVERITY_META.minor.cls}`}>
              Minor: {min}
            </span>
          )}
          <span className="text-slate-500 dark:text-slate-400 font-sans">
            {item.defects.map((d) => `${d.label} (${d.count})`).join(' · ')}
          </span>
        </div>
      )}

      <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
        {item.text}
      </p>

      {item.note && (
        <p className="text-xs text-slate-500 dark:text-slate-400">Ghi chú: {item.note}</p>
      )}

      {item.capaAction && (
        <div className="text-xs rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-slate-600 dark:text-slate-300">
          <b>CAPA:</b> {item.capaAction}
          {item.capaDue && (
            <span className="ml-2 font-mono-num text-slate-500">· Hạn {dmy(item.capaDue)}</span>
          )}
        </div>
      )}

      {item.photos.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pt-1">
          {item.photos.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onZoomPhoto(p.dataUrl, `${item.customer} · ${item.style}`)}
              className="relative shrink-0 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700"
            >
              <img
                src={p.dataUrl}
                alt={`Ảnh lỗi ${item.style || item.customer}`}
                className="w-20 h-20 object-cover"
              />
              {p.annotated && (
                <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-red-600/90 text-white text-[9px] font-semibold">
                  Đã khoanh
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-end pt-1">
        <button
          type="button"
          onClick={() => onOpenCapa(item)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
        >
          <FileText className="w-3.5 h-3.5" /> Phiếu lỗi / CAPA
        </button>
      </div>
    </article>
  );
};

export const SampleCard: React.FC<{
  item: SampleRecord;
  onEdit: (s: SampleRecord) => void;
  onOpenSearch: (style: string) => void;
}> = ({ item, onEdit, onOpenSearch }) => (
  <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-4 space-y-2">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          <span className="font-bold text-slate-900 dark:text-slate-100">{item.customer}</span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
            {item.style}
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span className="text-slate-600 dark:text-slate-300 font-medium">{item.type}</span>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
          {[item.color, item.size && `size ${item.size}`, `SL ${item.qty}`]
            .filter(Boolean)
            .join(' · ')}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {item.riskAlert && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70">
            <AlertTriangle className="w-3 h-3" /> Cảnh báo
          </span>
        )}
        {item.result && (
          <span
            className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(
              item.result
            )}`}
          >
            {item.result}
          </span>
        )}
        <button
          type="button"
          onClick={() => onEdit(item)}
          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Sửa
        </button>
      </div>
    </div>

    {(item.defect || item.fit || item.pack || item.note) && (
      <div className="text-xs text-slate-700 dark:text-slate-300 space-y-0.5 leading-relaxed">
        {item.defect && <p><b>Lỗi:</b> {item.defect}</p>}
        {item.fit && <p><b>Fit/Thông số:</b> {item.fit}</p>}
        {item.pack && <p><b>Gấp gói:</b> {item.pack}</p>}
        {item.note && <p className="text-slate-500 dark:text-slate-400">Ghi chú: {item.note}</p>}
      </div>
    )}

    <div className="flex items-center justify-between pt-1">
      {item.photos.length > 0 ? (
        <div className="flex gap-1.5">
          {item.photos.map((p) => (
            <img key={p.id} src={p.dataUrl} alt="Mẫu" className="w-12 h-12 rounded object-cover border border-slate-200 dark:border-slate-700" />
          ))}
        </div>
      ) : (
        <span />
      )}
      <button
        type="button"
        onClick={() => onOpenSearch(item.style)}
        className="text-xs font-medium text-slate-500 hover:text-[#1e3a8a] dark:hover:text-[#8ca8f0]"
      >
        Xem hồ sơ mã →
      </button>
    </div>
  </article>
);

export const AuditCard: React.FC<{
  item: AuditItem;
  warnDays: number;
  onEdit: (a: AuditItem) => void;
  onOpenDoc: (q: string) => void;
}> = ({ item, warnDays, onEdit, onOpenDoc }) => {
  const due = getAuditDueMeta(item.date, item.result, warnDays);
  return (
    <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-4 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="text-sm">
          <span className="font-bold font-mono-num">
            {weekdayShort(item.date)} {dm(item.date)}
          </span>
          <span className="mx-2 text-slate-300 dark:text-slate-600">·</span>
          <span className="font-semibold text-amber-700 dark:text-amber-400">Audit</span>
          <span className="mx-2 text-slate-300 dark:text-slate-600">·</span>
          <span className="font-bold">{item.customer}</span>
          {item.factory && <span className="text-xs text-slate-500 ml-2">{item.factory}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          {due ? (
            <span
              className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                due.tone === 'bad'
                  ? 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70'
                  : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70'
              }`}
            >
              {due.label}
            </span>
          ) : (
            <span className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(item.result)}`}>
              {item.result}
            </span>
          )}
          {item.docq && (
            <button
              type="button"
              onClick={() => onOpenDoc(item.docq)}
              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Tài liệu
            </button>
          )}
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Sửa
          </button>
        </div>
      </div>
      {item.content && <p className="text-xs text-slate-700 dark:text-slate-300">{item.content}</p>}
      {item.note && <p className="text-xs text-slate-500">Ghi chú: {item.note}</p>}
    </article>
  );
};
