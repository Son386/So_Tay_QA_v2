import React, { useMemo, useState } from 'react';
import { X, CheckCircle2, XCircle, Plus, Minus } from 'lucide-react';
import type {
  CustomerAqlProfile,
  FinalChecklist,
  FinalInspection,
  FinalStatus,
} from '../types';
import { evaluateAql, getCustomerAqlProfile } from '../data/aql';
import { CHECKLIST_STEPS, RESCHEDULE_REASONS } from '../data/defects';
import { dmy, formatNum, genId, today } from '../utils/format';

const FINAL_STATUSES: FinalStatus[] = [
  'Chờ kiểm',
  'Đạt',
  'Pass w/ comment',
  'Không đạt',
  'Hold',
  'Dời lịch',
  'Chưa ghi kết quả',
];

interface FinalEditorModalProps {
  initial?: Partial<FinalInspection>;
  customers: string[];
  onSave: (f: FinalInspection) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}

export const FinalEditorModal: React.FC<FinalEditorModalProps> = ({
  initial,
  customers,
  onSave,
  onDelete,
  onClose,
}) => {
  const isNew = !initial?.id;
  const [date, setDate] = useState(initial?.date || today());
  const [customer, setCustomer] = useState(initial?.customer || '');
  const [brand, setBrand] = useState(initial?.brand || '');
  const [style, setStyle] = useState(initial?.style || '');
  const [po, setPo] = useState(initial?.po || '');
  const [qty, setQty] = useState(initial?.qty ? String(initial.qty) : '');
  const [colors, setColors] = useState(initial?.colors || '');
  const [factory, setFactory] = useState(initial?.factory || '');
  const [status, setStatus] = useState<FinalStatus>(initial?.status || 'Chờ kiểm');
  const [insp, setInsp] = useState<'' | 'QA' | 'Khách'>(initial?.insp || 'QA');
  const [attempt, setAttempt] = useState(initial?.attempt || 1);
  const [note, setNote] = useState(initial?.note || '');
  const [memo, setMemo] = useState(initial?.memo || '');
  const [confirmDel, setConfirmDel] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer.trim()) return;
    onSave({
      id: initial?.id || genId('fn'),
      date,
      customer: customer.trim(),
      brand: brand.trim(),
      style: style.trim(),
      po: po.trim(),
      qty: Math.max(0, Number(String(qty).replace(/,/g, '')) || 0),
      colors: colors.trim(),
      factory: factory.trim(),
      status,
      insp,
      attempt: Math.max(1, Number(attempt) || 1),
      src: initial?.src || (status === 'Đạt' || status === 'Không đạt' ? 'tay' : 'plan'),
      reportMonth: initial?.reportMonth,
      note: note.trim(),
      memo: memo.trim(),
      why: initial?.why,
      sampleQty: initial?.sampleQty,
      criticalCount: initial?.criticalCount,
      majorCount: initial?.majorCount,
      minorCount: initial?.minorCount,
      checklist: initial?.checklist,
      rescheduleHistory: initial?.rescheduleHistory,
      createdAt: initial?.createdAt || Date.now(),
    });
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isNew ? 'Thêm lịch kiểm Final' : 'Sửa lịch kiểm Final'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Ngày kiểm Final *
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Khách hàng *
              <input
                list="fn-cust"
                required
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <datalist id="fn-cust">
                {customers.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Mã hàng (Style)
              <input
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              PO
              <input
                value={po}
                onChange={(e) => setPo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400 col-span-2 sm:col-span-1">
              Số lượng (sp)
              <input
                type="number"
                min={0}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Nhãn / Brand
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="vd: Zarina, GG, VV"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Xưởng / Chuyền
              <input
                value={factory}
                onChange={(e) => setFactory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Trạng thái
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as FinalStatus)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {FINAL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Người kiểm
              <select
                value={insp}
                onChange={(e) => setInsp(e.target.value as '' | 'QA' | 'Khách')}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="QA">QA</option>
                <option value="Khách">Khách</option>
                <option value="">—</option>
              </select>
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Lần kiểm
              <select
                value={attempt}
                onChange={(e) => setAttempt(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value={1}>Lần 1 (1st)</option>
                <option value={2}>Lần 2 (Re-insp)</option>
                <option value={3}>Lần 3+</option>
              </select>
            </label>
          </div>

          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Màu sắc (cách nhau bằng dấu ;)
            <input
              value={colors}
              onChange={(e) => setColors(e.target.value)}
              placeholder="Navy; Cream; Olive"
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Ghi chú kế hoạch
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Ghi chú riêng của bạn (giữ lại khi nhập lại Excel)
            <input
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          {!isNew && onDelete ? (
            <button
              type="button"
              onClick={() => (confirmDel ? onDelete(initial!.id!) : setConfirmDel(true))}
              className="px-3 py-2 rounded-lg text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
            >
              {confirmDel ? 'Bấm lần nữa để xóa' : 'Xóa lịch'}
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              Đóng
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold"
            >
              Lưu lịch
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

/* ---------- Confirm Final Modal with LIVE embedded Melon AQL Evaluator & 5-Step Checklist ---------- */
interface ConfirmFinalModalProps {
  item: FinalInspection;
  suggestedStatus?: FinalStatus;
  profiles: CustomerAqlProfile[];
  onConfirm: (updated: FinalInspection) => void;
  onClose: () => void;
}

export const ConfirmFinalModal: React.FC<ConfirmFinalModalProps> = ({
  item,
  suggestedStatus,
  profiles,
  onConfirm,
  onClose,
}) => {
  const profile = getCustomerAqlProfile(item.customer, profiles);
  const [date, setDate] = useState(item.date <= today() ? item.date : today());
  const [qty, setQty] = useState(String(item.qty || 0));
  const [insp, setInsp] = useState<'QA' | 'Khách'>(item.insp === 'Khách' ? 'Khách' : 'QA');
  const [attempt, setAttempt] = useState(item.attempt || 1);
  const [crit, setCrit] = useState(item.criticalCount ?? 0);
  const [maj, setMaj] = useState(item.majorCount ?? 0);
  const [min, setMin] = useState(item.minorCount ?? 0);
  const [status, setStatus] = useState<FinalStatus>(
    suggestedStatus || (item.status === 'Chờ kiểm' || item.status === 'Chưa ghi kết quả' ? 'Đạt' : item.status)
  );
  const [why, setWhy] = useState(item.why || '');
  const [note, setNote] = useState(item.note || '');
  const [checklist, setChecklist] = useState<FinalChecklist>(
    item.checklist ?? {
      packing: false,
      labeling: false,
      measurement: false,
      moistureMetal: false,
      workmanship: false,
    }
  );

  const aql = useMemo(
    () =>
      evaluateAql({
        qty: Math.max(0, Number(qty) || 0),
        level: profile.level,
        criticalAql: profile.critical,
        majorAql: profile.major,
        minorAql: profile.minor,
        criticalFound: crit,
        majorFound: maj,
        minorFound: min,
      }),
    [qty, profile, crit, maj, min]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm({
      ...item,
      date,
      qty: Math.max(0, Number(qty) || 0),
      insp,
      attempt,
      status,
      src: 'tay',
      sampleQty: aql?.sampleQty,
      criticalCount: crit,
      majorCount: maj,
      minorCount: min,
      checklist,
      why: why.trim(),
      note: note.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-2xl max-h-[93vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Ghi kết quả Final · {item.customer}
            </h2>
            <p className="text-xs text-slate-500 font-mono-num">
              {item.style} {item.po ? `· PO ${item.po}` : ''} · AQL {profile.customer} (Level {profile.level}: {profile.major}/{profile.minor})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Ngày kiểm thực tế
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              SL thực tế (sp)
              <input
                type="number"
                min={0}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Người kiểm
              <select
                value={insp}
                onChange={(e) => setInsp(e.target.value as 'QA' | 'Khách')}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="QA">QA</option>
                <option value="Khách">Khách</option>
              </select>
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Lần kiểm
              <select
                value={attempt}
                onChange={(e) => setAttempt(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value={1}>Lần 1 (1st)</option>
                <option value={2}>Lần 2 (Re-insp)</option>
                <option value={3}>Lần 3+</option>
              </select>
            </label>
          </div>

          {/* Live AQL evaluator */}
          {aql && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 font-mono-num">
                  Cỡ mẫu AQL: {formatNum(aql.sampleQty)} sp (Mã {aql.codeLetter})
                </div>
                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                    aql.overallPass
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {aql.overallPass ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <XCircle className="w-4 h-4" />
                  )}
                  Gợi ý: {aql.overallPass ? 'ĐẠT (PASS)' : 'KHÔNG ĐẠT (FAIL)'}
                  <button
                    type="button"
                    onClick={() => setStatus(aql.overallPass ? 'Đạt' : 'Không đạt')}
                    className="ml-1 underline font-medium"
                  >
                    Áp dụng
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Critical', ac: aql.criticalAc, val: crit, set: setCrit },
                  { label: 'Major', ac: aql.majorAc, val: maj, set: setMaj },
                  { label: 'Minor', ac: aql.minorAc, val: min, set: setMin },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2 text-center"
                  >
                    <div className="text-[11px] font-medium text-slate-500">
                      {c.label} (≤{c.ac})
                    </div>
                    <div className="flex items-center justify-center gap-1.5 mt-1">
                      <button
                        type="button"
                        onClick={() => c.set(Math.max(0, c.val - 1))}
                        className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span
                        className={`w-7 text-sm font-bold font-mono-num ${
                          c.val > c.ac ? 'text-red-600 dark:text-red-400' : ''
                        }`}
                      >
                        {c.val}
                      </span>
                      <button
                        type="button"
                        onClick={() => c.set(c.val + 1)}
                        className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5-step Final Checklist */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Checklist Final 5 bước
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {CHECKLIST_STEPS.map((step) => (
                <label
                  key={step.key}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <input
                    type="checkbox"
                    checked={checklist[step.key]}
                    onChange={(e) =>
                      setChecklist((prev) => ({ ...prev, [step.key]: e.target.checked }))
                    }
                  />
                  <span>{step.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Decision selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['Đạt', 'Pass w/ comment', 'Hold', 'Không đạt'] as FinalStatus[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatus(st)}
                className={`py-2.5 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                  status === st
                    ? st === 'Không đạt'
                      ? 'bg-red-600 text-white border-red-600'
                      : st === 'Đạt'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-amber-600 text-white border-amber-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {(status === 'Không đạt' || status === 'Hold' || status === 'Pass w/ comment') && (
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Lý do / Điều kiện cần lưu ý
              <textarea
                rows={2}
                value={why}
                onChange={(e) => setWhy(e.target.value)}
                placeholder="Ghi rõ lỗi chính, yêu cầu lọc 100% hay kiểm lại…"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>
          )}

          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Ghi chú chung
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            Đóng
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold"
          >
            Xác nhận & đồng bộ Nhật ký
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------- Reschedule Modal with History ---------- */
interface RescheduleModalProps {
  item: FinalInspection;
  onReschedule: (updated: FinalInspection) => void;
  onClose: () => void;
}

export const RescheduleModal: React.FC<RescheduleModalProps> = ({
  item,
  onReschedule,
  onClose,
}) => {
  const [newDate, setNewDate] = useState(item.date);
  const [reason, setReason] = useState(RESCHEDULE_REASONS[0]);
  const [customNote, setCustomNote] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDate || newDate === item.date) return;
    const fullReason = customNote.trim() ? `${reason}: ${customNote.trim()}` : reason;
    const history = [
      ...(item.rescheduleHistory ?? []),
      {
        fromDate: item.date,
        toDate: newDate,
        reason: fullReason,
        at: today(),
      },
    ];
    onReschedule({
      ...item,
      date: newDate,
      status: 'Dời lịch',
      rescheduleHistory: history,
    });
  };

  return (
    <div className="fixed inset-0 z-[58] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Dời lịch kiểm Final
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <b>{item.customer}</b> · <span className="font-mono-num">{item.style}</span>
            <div>Ngày cũ: <span className="font-mono-num font-semibold">{dmy(item.date)}</span></div>
          </div>

          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Ngày kiểm mới *
            <input
              type="date"
              required
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Lý do dời lịch
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              {RESCHEDULE_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Chi tiết thêm (tùy chọn)
            <input
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="vd: Xưởng hẹn thứ 5 xong đóng thùng"
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>

          {item.rescheduleHistory && item.rescheduleHistory.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
              <div className="text-[11px] font-semibold text-slate-500">
                Lịch sử dời trước đó ({item.rescheduleHistory.length} lần)
              </div>
              {item.rescheduleHistory.map((h, i) => (
                <div key={i} className="text-[11px] text-slate-500 font-mono-num">
                  • {dmy(h.fromDate)} → {dmy(h.toDate)}: {h.reason}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!newDate || newDate === item.date}
            className="px-4 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold disabled:opacity-40"
          >
            Lưu dời lịch
          </button>
        </div>
      </form>
    </div>
  );
};
