import React, { useMemo, useState } from 'react';
import { X, Camera, ImagePlus, Plus, Minus, PenLine, Trash2 } from 'lucide-react';
import type {
  DefectItem,
  DefectSeverity,
  InspectionResult,
  LogEntry,
  LogType,
  PhotoItem,
} from '../types';
import { DEFECT_CATALOG, LOG_TYPES, SEVERITY_META } from '../data/defects';
import { genId, today } from '../utils/format';
import { compressImage } from '../utils/storage';
import { PhotoAnnotator } from './PhotoAnnotator';

interface LogEditorModalProps {
  initial?: Partial<LogEntry>;
  customers: string[];
  knownStyles: string[];
  knownPos: string[];
  onSave: (
    entry: LogEntry,
    opts: { addFollowUp: boolean; followDue: string; keepContext: boolean }
  ) => void;
  onDelete?: (id: string) => void;
  onOpenCapa?: (entry: LogEntry) => void;
  onClose: () => void;
}

const RESULTS: InspectionResult[] = [
  '',
  'Đạt',
  'Pass w/ comment',
  'Đang xử lý',
  'Hold',
  'Không đạt',
];

export const LogEditorModal: React.FC<LogEditorModalProps> = ({
  initial,
  customers,
  knownStyles,
  knownPos,
  onSave,
  onDelete,
  onOpenCapa,
  onClose,
}) => {
  const isNew = !initial?.id;
  const [date, setDate] = useState(initial?.date || today());
  const [customer, setCustomer] = useState(initial?.customer || '');
  const [type, setType] = useState<LogType>(initial?.type || 'Chuyền/Inline');
  const [result, setResult] = useState<InspectionResult>(initial?.result || '');
  const [style, setStyle] = useState(initial?.style || '');
  const [po, setPo] = useState(initial?.po || '');
  const [factory, setFactory] = useState(initial?.factory || '');
  const [line, setLine] = useState(initial?.line || '');
  const [sampleChecked, setSampleChecked] = useState(
    initial?.sampleChecked ? String(initial.sampleChecked) : ''
  );
  const [text, setText] = useState(initial?.text || '');
  const [note, setNote] = useState(initial?.note || '');
  const [defects, setDefects] = useState<DefectItem[]>(initial?.defects ?? []);
  const [photos, setPhotos] = useState<PhotoItem[]>(initial?.photos ?? []);
  const [sevTab, setSevTab] = useState<DefectSeverity>('major');
  const [showCapa, setShowCapa] = useState(
    Boolean(initial?.capaAction || initial?.capaOwner || initial?.capaDue)
  );
  const [capaOwner, setCapaOwner] = useState(initial?.capaOwner || '');
  const [capaDue, setCapaDue] = useState(initial?.capaDue || '');
  const [capaAction, setCapaAction] = useState(initial?.capaAction || '');
  const [addFollowUp, setAddFollowUp] = useState(false);
  const [followDue, setFollowDue] = useState('');
  const [keepContext, setKeepContext] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [annotatingId, setAnnotatingId] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  const visibleCatalog = useMemo(
    () => DEFECT_CATALOG.filter((d) => d.severity === sevTab),
    [sevTab]
  );

  const defectTotals = useMemo(() => {
    const crit = defects.filter((d) => d.severity === 'critical').reduce((a, b) => a + b.count, 0);
    const maj = defects.filter((d) => d.severity === 'major').reduce((a, b) => a + b.count, 0);
    const min = defects.filter((d) => d.severity === 'minor').reduce((a, b) => a + b.count, 0);
    return { crit, maj, min, total: crit + maj + min };
  }, [defects]);

  const bumpDefect = (code: string, label: string, severity: DefectSeverity, delta: number) => {
    setDefects((prev) => {
      const idx = prev.findIndex((d) => d.code === code);
      if (idx === -1) {
        if (delta <= 0) return prev;
        return [...prev, { code, label, severity, count: delta }];
      }
      const nextCount = prev[idx].count + delta;
      if (nextCount <= 0) return prev.filter((d) => d.code !== code);
      return prev.map((d, i) => (i === idx ? { ...d, count: nextCount } : d));
    });
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setUploading(true);
    try {
      const added: PhotoItem[] = [];
      for (const file of Array.from(fileList)) {
        const dataUrl = await compressImage(file);
        added.push({
          id: genId('ph'),
          dataUrl,
          createdAt: new Date().toISOString(),
        });
      }
      setPhotos((prev) => [...prev, ...added]);
    } finally {
      setUploading(false);
    }
  };

  const buildEntry = (): LogEntry => {
    const autoText =
      text.trim() ||
      (defects.length > 0
        ? `Ghi nhận lỗi: ${defects.map((d) => `${d.label} (${d.count})`).join(', ')}.`
        : '');
    return {
      id: initial?.id || genId('lg'),
      date,
      customer: customer.trim(),
      type,
      result,
      style: style.trim(),
      po: po.trim(),
      factory: factory.trim(),
      line: line.trim(),
      sampleChecked: sampleChecked ? Math.max(0, Number(sampleChecked) || 0) : undefined,
      text: autoText,
      note: note.trim(),
      defects,
      photos,
      capaOwner: capaOwner.trim() || undefined,
      capaDue: capaDue || undefined,
      capaAction: capaAction.trim() || undefined,
      sourceFinalId: initial?.sourceFinalId,
      createdAt: initial?.createdAt || Date.now(),
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer.trim()) return;
    const entry = buildEntry();
    if (!entry.text) return;
    onSave(entry, { addFollowUp, followDue, keepContext });
  };

  const annotatingPhoto = photos.find((p) => p.id === annotatingId);

  return (
    <>
      <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4">
        <form
          onSubmit={handleSubmit}
          className="w-full sm:max-w-2xl max-h-[93vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {isNew ? 'Ghi phát sinh kiểm hàng' : 'Sửa ghi chép'}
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

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Ngày *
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
                  list="qa-customers"
                  required
                  value={customer}
                  onChange={(e) => setCustomer(e.target.value)}
                  placeholder="vd: Melon Fashion Group"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
                <datalist id="qa-customers">
                  {customers.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Loại công việc
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as LogType)}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {LOG_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Kết quả
                <select
                  value={result}
                  onChange={(e) => setResult(e.target.value as InspectionResult)}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {RESULTS.map((r) => (
                    <option key={r || 'none'} value={r}>
                      {r || '— Chưa kết luận —'}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Mã hàng (Style)
                <input
                  list="qa-styles"
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  placeholder="vd: MFG-2408"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
                <datalist id="qa-styles">
                  {knownStyles.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                PO
                <input
                  list="qa-pos"
                  value={po}
                  onChange={(e) => setPo(e.target.value)}
                  placeholder="vd: PO45012"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
                <datalist id="qa-pos">
                  {knownPos.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Xưởng / Chuyền
                <input
                  value={line}
                  onChange={(e) => setLine(e.target.value)}
                  placeholder="vd: Chuyền 5"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                SL mẫu đã kiểm
                <input
                  type="number"
                  min={0}
                  value={sampleChecked}
                  onChange={(e) => setSampleChecked(e.target.value)}
                  placeholder="sp"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            {/* One-tap Defect Chip Picker grouped by Critical / Major / Minor */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Chạm nhanh đếm lỗi (Critical / Major / Minor)
                </div>
                <div className="text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                  C:{defectTotals.crit} · M:{defectTotals.maj} · m:{defectTotals.min}
                </div>
              </div>

              {/* Severity switcher */}
              <div className="grid grid-cols-3 gap-1.5 bg-slate-200/60 dark:bg-slate-800 p-1 rounded-lg">
                {(['critical', 'major', 'minor'] as DefectSeverity[]).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSevTab(sev)}
                    className={`px-2 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                      sevTab === sev
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {SEVERITY_META[sev].short} (
                    {sev === 'critical'
                      ? defectTotals.crit
                      : sev === 'major'
                      ? defectTotals.maj
                      : defectTotals.min}
                    )
                  </button>
                ))}
              </div>

              {/* Defect chips */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {visibleCatalog.map((item) => {
                  const current = defects.find((d) => d.code === item.code)?.count ?? 0;
                  return (
                    <div
                      key={item.code}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                        current > 0
                          ? SEVERITY_META[item.severity].cls
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => bumpDefect(item.code, item.label, item.severity, 1)}
                        className="flex-1 text-left font-medium py-1"
                      >
                        {item.label}
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {current > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => bumpDefect(item.code, item.label, item.severity, -1)}
                              className="w-7 h-7 rounded-md bg-white/80 dark:bg-slate-800 flex items-center justify-center"
                              aria-label="Giảm 1"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center font-mono-num font-bold">
                              {current}
                            </span>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => bumpDefect(item.code, item.label, item.severity, 1)}
                          className="w-7 h-7 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
                          aria-label="Tăng 1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Nội dung phát sinh & hướng xử lý {defects.length === 0 ? '*' : '(có thể để trống nếu đã chọn chip lỗi)'}
              <textarea
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                required={defects.length === 0}
                placeholder="Ghi ngắn gọn vị trí lỗi, nguyên nhân sơ bộ, đã yêu cầu tổ trưởng xử lý ra sao…"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Xưởng sản xuất
                <input
                  value={factory}
                  onChange={(e) => setFactory(e.target.value)}
                  placeholder="vd: Xưởng 2"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block text-xs text-slate-500 dark:text-slate-400">
                Ghi chú thêm
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            {/* Photos + Annotate */}
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold cursor-pointer hover:opacity-90">
                  <Camera className="w-4 h-4" /> Chụp ảnh lỗi
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    hidden
                    onChange={(e) => {
                      handleFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <ImagePlus className="w-4 h-4" /> Chọn từ thư viện
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => {
                      handleFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
                {uploading && (
                  <span className="text-xs text-slate-500 self-center">Đang nén ảnh…</span>
                )}
              </div>

              {photos.length > 0 && (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {photos.map((p) => (
                    <div key={p.id} className="relative shrink-0 group">
                      <img
                        src={p.dataUrl}
                        alt="Ảnh lỗi"
                        className="w-24 h-24 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                      />
                      <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => setAnnotatingId(p.id)}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-medium"
                          title="Khoanh đỏ đánh dấu lỗi"
                        >
                          <PenLine className="w-3 h-3" /> Khoanh
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))}
                          className="p-1 rounded bg-red-600/85 text-white"
                          aria-label="Xóa ảnh"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Optional CAPA tracking */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowCapa((v) => !v)}
                className="text-xs font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
              >
                {showCapa ? '▾ Ẩn thông tin khắc phục (CAPA)' : '▸ Thêm thông tin khắc phục (CAPA)'}
              </button>
              {showCapa && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs text-slate-500 dark:text-slate-400">
                    Người / xưởng phụ trách sửa
                    <input
                      value={capaOwner}
                      onChange={(e) => setCapaOwner(e.target.value)}
                      placeholder="vd: Quản lý xưởng 3"
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block text-xs text-slate-500 dark:text-slate-400">
                    Hạn đóng lỗi
                    <input
                      type="date"
                      value={capaDue}
                      onChange={(e) => setCapaDue(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block sm:col-span-2 text-xs text-slate-500 dark:text-slate-400">
                    Hành động khắc phục yêu cầu
                    <input
                      value={capaAction}
                      onChange={(e) => setCapaAction(e.target.value)}
                      placeholder="vd: Lọc 100%, chỉnh lại chân vịt và báo kiểm lại"
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addFollowUp}
                    onChange={(e) => setAddFollowUp(e.target.checked)}
                    className="rounded"
                  />
                  Đưa vào “Việc cần theo dõi”
                </label>
                {addFollowUp && (
                  <input
                    type="date"
                    value={followDue}
                    onChange={(e) => setFollowDue(e.target.value)}
                    aria-label="Hạn theo dõi"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                  />
                )}
                {isNew && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={keepContext}
                      onChange={(e) => setKeepContext(e.target.checked)}
                      className="rounded"
                    />
                    Lưu xong giữ nguyên bối cảnh (ghi tiếp lỗi cùng chuyền)
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
            <div className="flex items-center gap-2">
              {!isNew && onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmDel) {
                      setConfirmDel(true);
                      return;
                    }
                    onDelete(initial!.id!);
                  }}
                  className="px-3 py-2 rounded-lg text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                >
                  {confirmDel ? 'Bấm lần nữa để xóa' : 'Xóa'}
                </button>
              )}
              {!isNew && onOpenCapa && (
                <button
                  type="button"
                  onClick={() => onOpenCapa(buildEntry())}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Xuất phiếu CAPA
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={uploading}
                className="px-5 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
              >
                Lưu ghi chép
              </button>
            </div>
          </div>
        </form>
      </div>

      {annotatingPhoto && (
        <PhotoAnnotator
          imageUrl={annotatingPhoto.dataUrl}
          onClose={() => setAnnotatingId(null)}
          onSave={(newUrl) => {
            setPhotos((prev) =>
              prev.map((p) =>
                p.id === annotatingPhoto.id ? { ...p, dataUrl: newUrl, annotated: true } : p
              )
            );
            setAnnotatingId(null);
          }}
        />
      )}
    </>
  );
};
