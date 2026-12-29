import React, { useMemo } from 'react';
import { X, Search, Plus } from 'lucide-react';
import type { FinalInspection, LogEntry, SampleRecord } from '../types';
import { baseStyle, dmy, formatNum, plain, statusBadgeClass, tight } from '../utils/format';

interface GlobalSearchModalProps {
  query: string;
  onQueryChange: (q: string) => void;
  finals: FinalInspection[];
  logs: LogEntry[];
  samples: SampleRecord[];
  onQuickLogForStyle: (style: string, customer: string, po: string) => void;
  onEditFinal: (f: FinalInspection) => void;
  onEditLog: (l: LogEntry) => void;
  onEditSample: (s: SampleRecord) => void;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  query,
  onQueryChange,
  finals,
  logs,
  samples,
  onQuickLogForStyle,
  onEditFinal,
  onEditLog,
  onEditSample,
  onClose,
}) => {
  const hits = useMemo(() => {
    const q = plain(query).trim();
    const t = tight(query);
    if (t.length < 2) return { finals: [], logs: [], samples: [], related: [] };

    const has = (...vals: (string | undefined)[]) => vals.some((v) => tight(v).includes(t));
    const sortNew = <T extends { date: string }>(arr: T[]) =>
      [...arr].sort((a, b) => b.date.localeCompare(a.date));

    const fHits = sortNew(finals.filter((f) => has(f.style, f.po, f.colors, f.customer)));
    const lHits = sortNew(
      logs.filter(
        (l) => has(l.style, l.po, l.customer) || plain(`${l.text} ${l.note}`).includes(q)
      )
    );
    const sHits = sortNew(samples.filter((s) => has(s.style, s.color, s.customer)));

    // 4-digit trailing style code related logs not directly matched
    const keys = new Set<string>();
    fHits.slice(0, 6).forEach((f) => {
      const m = tight(baseStyle(f.style)).match(/\d{4}$/)?.[0];
      if (m) keys.add(m);
    });
    const own = tight(baseStyle(query)).match(/\d{4}$/)?.[0];
    if (own) keys.add(own);

    const directIds = new Set(lHits.map((l) => l.id));
    const relLogs =
      keys.size > 0
        ? sortNew(
            logs.filter(
              (l) =>
                !directIds.has(l.id) &&
                [...keys].some((k) => tight(`${l.style} ${l.text}`).includes(k))
            )
          )
        : [];

    return { finals: fHits, logs: lHits, samples: sHits, related: relLogs };
  }, [query, finals, logs, samples]);

  const photoCount = hits.logs.reduce((acc, l) => acc + l.photos.length, 0);
  const failCount =
    hits.finals.filter((f) => f.status === 'Không đạt').length +
    hits.logs.filter((l) => l.result === 'Không đạt').length;

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-slate-950/55 backdrop-blur-[2px] p-3 pt-10 sm:pt-16">
      <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Tra cứu nhanh Style, PO, khách hàng… (vd: MFG-2408, 4510)"
            className="flex-1 bg-transparent text-base outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {tight(query).length < 2 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              Gõ ít nhất 2 ký tự mã hàng (Style) hoặc PO để xem toàn bộ lịch sử từ Mẫu PP → Nhật ký chuyền → Lịch Final.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs">
                <div className="text-slate-600 dark:text-slate-300 font-mono-num">
                  <b>{hits.finals.length}</b> lịch final · <b>{hits.logs.length}</b> ghi chép ({photoCount} ảnh) ·{' '}
                  <b>{hits.samples.length}</b> mẫu
                  {failCount > 0 && (
                    <span className="ml-2 text-red-700 dark:text-red-400 font-semibold">
                      · {failCount} lần Không đạt
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const f = hits.finals[0];
                    onQuickLogForStyle(f?.style || query.trim(), f?.customer || '', f?.po || '');
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Ghi phát sinh cho mã này
                </button>
              </div>

              {hits.finals.length === 0 &&
                hits.logs.length === 0 &&
                hits.samples.length === 0 &&
                hits.related.length === 0 && (
                  <p className="text-sm text-slate-500 text-center py-6">
                    Không tìm thấy “{query}”. Thử gõ ngắn hơn, ví dụ 4 số cuối của mã hàng.
                  </p>
                )}

              {hits.finals.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Lịch kiểm Final ({hits.finals.length})
                  </h4>
                  {hits.finals.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        onEditFinal(f);
                        onClose();
                      }}
                      className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {f.customer} · <span className="font-mono-num">{f.style}</span>
                        </span>
                        <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${statusBadgeClass(f.status)}`}>
                          {f.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-num">
                        {dmy(f.date)} · {f.po ? `PO ${f.po}` : 'Chưa PO'} · SL {formatNum(f.qty)} · {f.factory || '—'}
                      </div>
                    </button>
                  ))}
                </section>
              )}

              {hits.samples.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Mẫu đã kiểm ({hits.samples.length})
                  </h4>
                  {hits.samples.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onEditSample(s);
                        onClose();
                      }}
                      className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          Mẫu {s.type} · {s.customer} · <span className="font-mono-num">{s.style}</span>
                        </span>
                        {s.result && (
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${statusBadgeClass(s.result)}`}>
                            {s.result}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        {dmy(s.date)} · {s.color || '—'} {s.defect ? `· Lỗi: ${s.defect}` : ''}
                      </div>
                    </button>
                  ))}
                </section>
              )}

              {hits.logs.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Nhật ký kiểm hàng ({hits.logs.length})
                  </h4>
                  {hits.logs.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        onEditLog(l);
                        onClose();
                      }}
                      className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {dmy(l.date)} · {l.customer} · {l.type}
                        </span>
                        {l.result && (
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${statusBadgeClass(l.result)}`}>
                            {l.result}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                        {l.text}
                      </p>
                    </button>
                  ))}
                </section>
              )}

              {hits.related.length > 0 && (
                <section className="space-y-2">
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Có thể liên quan (trùng 4 số cuối)
                  </h4>
                  {hits.related.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        onEditLog(l);
                        onClose();
                      }}
                      className="w-full text-left rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {dmy(l.date)} · {l.customer} · {l.style}
                      </div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{l.text}</p>
                    </button>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
