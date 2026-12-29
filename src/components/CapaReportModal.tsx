import React from 'react';
import { X, Copy, Printer } from 'lucide-react';
import type { LogEntry } from '../types';
import { SEVERITY_META } from '../data/defects';
import { dmy } from '../utils/format';

interface CapaReportModalProps {
  log: LogEntry;
  qaName: string;
  onCopyText: (text: string) => void;
  onClose: () => void;
}

export const CapaReportModal: React.FC<CapaReportModalProps> = ({
  log,
  qaName,
  onCopyText,
  onClose,
}) => {
  const crit = log.defects.filter((d) => d.severity === 'critical').reduce((a, b) => a + b.count, 0);
  const maj = log.defects.filter((d) => d.severity === 'major').reduce((a, b) => a + b.count, 0);
  const min = log.defects.filter((d) => d.severity === 'minor').reduce((a, b) => a + b.count, 0);
  const total = crit + maj + min;

  const buildZaloText = () => {
    const lines = [
      `PHIẾU BÁO LỖI / CAPA - ${log.customer.toUpperCase()}`,
      `Ngày: ${dmy(log.date)} | Loại: ${log.type}`,
      [log.style && `Mã: ${log.style}`, log.po && `PO: ${log.po}`, log.factory, log.line]
        .filter(Boolean)
        .join(' · '),
      `Kết quả: ${log.result || 'Đang xử lý'}`,
      total > 0 ? `Tổng lỗi: ${total} (Critical ${crit} / Major ${maj} / Minor ${min})` : '',
      log.defects.length > 0
        ? `Chi tiết lỗi:\n${log.defects.map((d) => `  - [${SEVERITY_META[d.severity].short}] ${d.label}: ${d.count}`).join('\n')}`
        : '',
      `Mô tả: ${log.text}`,
      log.capaAction ? `Khắc phục yêu cầu: ${log.capaAction}` : '',
      log.capaOwner || log.capaDue
        ? `Phụ trách: ${log.capaOwner || '—'} | Hạn đóng: ${log.capaDue ? dmy(log.capaDue) : '—'}`
        : '',
    ];
    return lines.filter(Boolean).join('\n');
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-3">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Phiếu lỗi / CAPA 1 trang
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onCopyText(buildZaloText())}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" /> Copy gửi Zalo
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1e3a8a] text-white dark:bg-[#8ca8f0] dark:text-[#0e1424]"
            >
              <Printer className="w-3.5 h-3.5" /> In / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white text-slate-900">
          <div className="flex items-start justify-between border-b border-slate-300 pb-4">
            <div>
              <div className="text-xs font-semibold text-slate-500">BIÊN BẢN CHẤT LƯỢNG / CAPA</div>
              <h3 className="text-xl font-bold mt-0.5">{log.customer}</h3>
              <div className="text-xs text-slate-600 mt-1 font-mono-num">
                {[log.style && `Style: ${log.style}`, log.po && `PO: ${log.po}`, log.factory, log.line]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="font-mono-num font-semibold">{dmy(log.date)}</div>
              <div className="text-slate-600 mt-0.5">{log.type}</div>
              <div className="font-bold mt-1 text-sm">
                {log.result || 'Đang xử lý'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 text-center">
            {[
              { label: 'Mẫu kiểm', val: log.sampleChecked ?? '—' },
              { label: 'Critical', val: crit, cls: 'text-red-700' },
              { label: 'Major', val: maj, cls: 'text-amber-700' },
              { label: 'Minor', val: min, cls: 'text-slate-700' },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-slate-200 py-2.5 px-2">
                <div className={`text-xl font-bold font-mono-num ${item.cls ?? ''}`}>{item.val}</div>
                <div className="text-[11px] text-slate-500">{item.label}</div>
              </div>
            ))}
          </div>

          {log.defects.length > 0 && (
            <div>
              <div className="text-xs font-bold text-slate-700 mb-2">Chi tiết lỗi ghi nhận</div>
              <table className="w-full text-xs border-collapse border border-slate-200">
                <thead>
                  <tr className="bg-slate-50 text-left">
                    <th className="border border-slate-200 px-3 py-1.5">Hạng mục lỗi</th>
                    <th className="border border-slate-200 px-3 py-1.5">Mức độ</th>
                    <th className="border border-slate-200 px-3 py-1.5 text-right">Số lượng</th>
                  </tr>
                </thead>
                <tbody>
                  {log.defects.map((d) => (
                    <tr key={d.code}>
                      <td className="border border-slate-200 px-3 py-1.5">{d.label}</td>
                      <td className="border border-slate-200 px-3 py-1.5">
                        {SEVERITY_META[d.severity].short}
                      </td>
                      <td className="border border-slate-200 px-3 py-1.5 text-right font-mono-num font-semibold">
                        {d.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div>
            <div className="text-xs font-bold text-slate-700 mb-1">Mô tả phát sinh</div>
            <p className="text-sm whitespace-pre-wrap leading-relaxed">{log.text}</p>
            {log.note && <p className="text-xs text-slate-600 mt-1">Ghi chú: {log.note}</p>}
          </div>

          <div className="rounded-lg border border-slate-200 p-3.5 bg-slate-50 space-y-1.5 text-xs">
            <div className="font-bold text-slate-800">Hành động khắc phục & theo dõi (CAPA)</div>
            <div>
              <span className="text-slate-500">Yêu cầu xử lý: </span>
              <span className="text-slate-900 font-medium">
                {log.capaAction || 'Chờ xưởng phản hồi nguyên nhân gốc rễ và phương án khắc phục.'}
              </span>
            </div>
            <div className="flex flex-wrap gap-6 pt-1">
              <span>
                <span className="text-slate-500">Đơn vị/Người phụ trách: </span>
                <span className="font-medium">{log.capaOwner || log.factory || '—'}</span>
              </span>
              <span>
                <span className="text-slate-500">Hạn đóng lỗi: </span>
                <span className="font-mono-num font-medium">
                  {log.capaDue ? dmy(log.capaDue) : '—'}
                </span>
              </span>
              <span>
                <span className="text-slate-500">QA lập phiếu: </span>
                <span className="font-medium">{qaName}</span>
              </span>
            </div>
          </div>

          {log.photos.length > 0 && (
            <div>
              <div className="text-xs font-bold text-slate-700 mb-2">Hình ảnh minh chứng</div>
              <div className="grid grid-cols-2 gap-3">
                {log.photos.map((p) => (
                  <div key={p.id} className="rounded-lg border border-slate-200 overflow-hidden">
                    <img
                      src={p.dataUrl}
                      alt={p.note || 'Ảnh lỗi minh chứng'}
                      className="w-full h-48 object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
