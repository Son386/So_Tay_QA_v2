import React, { useState } from 'react';
import { X, Download, Upload, Trash2, RotateCcw } from 'lucide-react';
import type {
  AppSettings,
  AuditItem,
  FollowUpTask,
  PhotoItem,
  SampleRecord,
  SampleResult,
} from '../types';
import { SAMPLE_TYPES } from '../data/defects';
import { genId, today } from '../utils/format';
import { compressImage } from '../utils/storage';

const SAMPLE_RESULTS: SampleResult[] = [
  '',
  'Chờ duyệt',
  'Đạt',
  'Đạt có ĐK',
  'Sửa lại',
  'Không đạt',
];

/* ---------- Sample Editor ---------- */
export const SampleEditorModal: React.FC<{
  initial?: Partial<SampleRecord>;
  customers: string[];
  onSave: (s: SampleRecord, addMore: boolean) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}> = ({ initial, customers, onSave, onDelete, onClose }) => {
  const isNew = !initial?.id;
  const [date, setDate] = useState(initial?.date || today());
  const [customer, setCustomer] = useState(initial?.customer || '');
  const [brand, setBrand] = useState(initial?.brand || '');
  const [style, setStyle] = useState(initial?.style || '');
  const [color, setColor] = useState(initial?.color || '');
  const [type, setType] = useState<string>(initial?.type || 'PP');
  const [size, setSize] = useState(initial?.size || '');
  const [qty, setQty] = useState(initial?.qty ? String(initial.qty) : '1');
  const [result, setResult] = useState<SampleResult>(initial?.result || '');
  const [defect, setDefect] = useState(initial?.defect || '');
  const [fit, setFit] = useState(initial?.fit || '');
  const [pack, setPack] = useState(initial?.pack || '');
  const [note, setNote] = useState(initial?.note || '');
  const [riskAlert, setRiskAlert] = useState(Boolean(initial?.riskAlert));
  const [photos, setPhotos] = useState<PhotoItem[]>(initial?.photos ?? []);
  const [addMore, setAddMore] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  const handlePhoto = async (files: FileList | null) => {
    if (!files?.length) return;
    const next: PhotoItem[] = [];
    for (const f of Array.from(files)) {
      const dataUrl = await compressImage(f);
      next.push({ id: genId('ph'), dataUrl, createdAt: new Date().toISOString() });
    }
    setPhotos((p) => [...p, ...next]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer.trim() || !style.trim()) return;
    onSave(
      {
        id: initial?.id || genId('sm'),
        date,
        customer: customer.trim(),
        brand: brand.trim(),
        style: style.trim(),
        color: color.trim(),
        type: type.trim() || 'PP',
        size: size.trim(),
        qty: Math.max(0, Number(qty) || 0),
        result,
        defect: defect.trim(),
        fit: fit.trim(),
        pack: pack.trim(),
        note: note.trim(),
        riskAlert,
        photos,
        createdAt: initial?.createdAt || Date.now(),
      },
      addMore
    );
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isNew ? 'Thêm mẫu kiểm' : 'Sửa mẫu kiểm'}
          </h2>
          <button type="button" onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Ngày *
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Khách hàng *
              <input list="sm-cust" required value={customer} onChange={(e) => setCustomer(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
              <datalist id="sm-cust">
                {customers.map((c) => <option key={c} value={c} />)}
              </datalist>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Mã hàng (Style) *
              <input required value={style} onChange={(e) => setStyle(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100" />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Màu
              <input value={color} onChange={(e) => setColor(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Loại mẫu
              <input list="sm-types" required value={type} onChange={(e) => setType(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100" />
              <datalist id="sm-types">
                {SAMPLE_TYPES.map((t) => <option key={t} value={t} />)}
              </datalist>
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Size
              <input value={size} onChange={(e) => setSize(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100" />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Số lượng
              <input type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100" />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Kết luận
              <select value={result} onChange={(e) => setResult(e.target.value as SampleResult)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-sm text-slate-900 dark:text-slate-100">
                {SAMPLE_RESULTS.map((r) => <option key={r || 'none'} value={r}>{r || '—'}</option>)}
              </select>
            </label>
          </div>

          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Lỗi phát sinh
            <textarea rows={2} value={defect} onChange={(e) => setDefect(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
          </label>
          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Fit / Thông số đo
            <textarea rows={2} value={fit} onChange={(e) => setFit(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Gấp gói / Nhãn mác
              <input value={pack} onChange={(e) => setPack(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
            </label>
            <label className="block text-xs text-slate-500 dark:text-slate-400">
              Nhãn phụ / Brand
              <input value={brand} onChange={(e) => setBrand(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
            </label>
          </div>
          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Ghi chú
            <input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
          </label>

          <label className="inline-flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 font-medium cursor-pointer">
            <input type="checkbox" checked={riskAlert} onChange={(e) => setRiskAlert(e.target.checked)} />
            Ghim cảnh báo này lên thẻ lịch kiểm Final của cùng mã hàng
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              + Đính ảnh mẫu
              <input type="file" accept="image/*" multiple hidden onChange={(e) => { handlePhoto(e.target.files); e.target.value = ''; }} />
            </label>
            {photos.map((p) => (
              <img key={p.id} src={p.dataUrl} alt="Ảnh mẫu" className="w-12 h-12 rounded object-cover border border-slate-200 dark:border-slate-700" />
            ))}
          </div>

          {isNew && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input type="checkbox" checked={addMore} onChange={(e) => setAddMore(e.target.checked)} />
              Lưu xong giữ nguyên khách/mã để thêm tiếp mẫu khác
            </label>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
          {!isNew && onDelete ? (
            <button type="button" onClick={() => (confirmDel ? onDelete(initial!.id!) : setConfirmDel(true))} className="px-3 py-2 rounded-lg text-xs font-semibold text-red-700 dark:text-red-400">
              {confirmDel ? 'Bấm lần nữa để xóa' : 'Xóa'}
            </button>
          ) : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold">Đóng</button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold">Lưu mẫu</button>
          </div>
        </div>
      </form>
    </div>
  );
};

/* ---------- Audit Editor ---------- */
export const AuditEditorModal: React.FC<{
  initial?: Partial<AuditItem>;
  customers: string[];
  onSave: (a: AuditItem) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}> = ({ initial, customers, onSave, onDelete, onClose }) => {
  const isNew = !initial?.id;
  const [date, setDate] = useState(initial?.date || today());
  const [customer, setCustomer] = useState(initial?.customer || '');
  const [factory, setFactory] = useState(initial?.factory || '');
  const [content, setContent] = useState(initial?.content || '');
  const [docq, setDocq] = useState(initial?.docq || '');
  const [result, setResult] = useState<AuditItem['result']>(initial?.result || '');
  const [note, setNote] = useState(initial?.note || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer.trim()) return;
    onSave({
      id: initial?.id || genId('au'),
      date,
      customer: customer.trim(),
      factory: factory.trim(),
      content: content.trim(),
      docq: docq.trim(),
      result,
      note: note.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{isNew ? 'Thêm lịch Audit' : 'Sửa lịch Audit'}</h3>
          <button type="button" onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500">Ngày audit<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" /></label>
            <label className="block text-xs text-slate-500">Khách hàng<input list="au-cust" required value={customer} onChange={(e) => setCustomer(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" /><datalist id="au-cust">{customers.map((c) => <option key={c} value={c} />)}</datalist></label>
          </div>
          <label className="block text-xs text-slate-500">Xưởng / đơn vị<input value={factory} onChange={(e) => setFactory(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" /></label>
          <label className="block text-xs text-slate-500">Nội dung đánh giá<textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500">Tài liệu liên quan<input value={docq} onChange={(e) => setDocq(e.target.value)} placeholder="vd: QT10" className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" /></label>
            <label className="block text-xs text-slate-500">Kết quả<select value={result} onChange={(e) => setResult(e.target.value as AuditItem['result'])} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-sm text-slate-900 dark:text-slate-100"><option value="">Chưa đánh giá</option><option value="Đạt">Đạt</option><option value="Cần khắc phục">Cần khắc phục</option><option value="Không đạt">Không đạt</option></select></label>
          </div>
          <label className="block text-xs text-slate-500">Ghi chú<input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" /></label>
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 dark:border-slate-800">
          {!isNew && onDelete ? <button type="button" onClick={() => onDelete(initial!.id!)} className="text-xs font-semibold text-red-600">Xóa</button> : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold">Đóng</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold">Lưu</button>
          </div>
        </div>
      </form>
    </div>
  );
};

/* ---------- Follow-Up Task Editor ---------- */
export const TaskEditorModal: React.FC<{
  initial?: Partial<FollowUpTask>;
  customers: string[];
  onSave: (t: FollowUpTask) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}> = ({ initial, customers, onSave, onDelete, onClose }) => {
  const isNew = !initial?.id;
  const [customer, setCustomer] = useState(initial?.customer || '');
  const [style, setStyle] = useState(initial?.style || '');
  const [text, setText] = useState(initial?.text || '');
  const [due, setDue] = useState(initial?.due || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSave({
      id: initial?.id || genId('tk'),
      customer: customer.trim(),
      style: style.trim() || undefined,
      text: text.trim(),
      due,
      done: Boolean(initial?.done),
      createdAt: initial?.createdAt || Date.now(),
    });
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{isNew ? 'Thêm việc cần theo dõi' : 'Sửa việc'}</h3>
          <button type="button" onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500">Khách hàng<input list="tk-cust" value={customer} onChange={(e) => setCustomer(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" /><datalist id="tk-cust">{customers.map((c) => <option key={c} value={c} />)}</datalist></label>
            <label className="block text-xs text-slate-500">Mã hàng (nếu có)<input value={style} onChange={(e) => setStyle(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100" /></label>
          </div>
          <label className="block text-xs text-slate-500">Nội dung công việc *<textarea rows={3} required value={text} onChange={(e) => setText(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" /></label>
          <label className="block text-xs text-slate-500">Hạn hoàn thành<input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" /></label>
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 dark:border-slate-800">
          {!isNew && onDelete ? <button type="button" onClick={() => onDelete(initial!.id!)} className="text-xs font-semibold text-red-600">Xóa</button> : <span />}
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold">Đóng</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold">Lưu</button>
          </div>
        </div>
      </form>
    </div>
  );
};

/* ---------- Settings & Backup Modal ---------- */
export const SettingsBackupModal: React.FC<{
  settings: AppSettings;
  customers: string[];
  onSaveSettings: (next: AppSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onClearAllData: () => void;
  onRestoreDemo: () => void;
  onClose: () => void;
}> = ({
  settings,
  customers,
  onSaveSettings,
  onExportBackup,
  onImportBackup,
  onClearAllData,
  onRestoreDemo,
  onClose,
}) => {
  const [qaName, setQaName] = useState(settings.qaName);
  const [warnDays, setWarnDays] = useState(String(settings.warnDays));
  const [defaultCustomer, setDefaultCustomer] = useState(settings.defaultCustomer);
  const [defaultFactory, setDefaultFactory] = useState(settings.defaultFactory);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...settings,
      qaName: qaName.trim() || 'QA phụ trách',
      warnDays: Math.min(60, Math.max(1, Number(warnDays) || 7)),
      defaultCustomer,
      defaultFactory: defaultFactory.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[58] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Cài đặt ca làm việc & Sao lưu offline
          </h3>
          <button type="button" onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500">
              Tên QA phụ trách
              <input value={qaName} onChange={(e) => setQaName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
            </label>
            <label className="block text-xs text-slate-500">
              Nhắc lịch trước (ngày)
              <input type="number" min={1} max={60} value={warnDays} onChange={(e) => setWarnDays(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100" />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500">
              Khách hàng mặc định đầu ca
              <select value={defaultCustomer} onChange={(e) => setDefaultCustomer(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100">
                <option value="">Tất cả khách hàng</option>
                {customers.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="block text-xs text-slate-500">
              Xưởng mặc định
              <input value={defaultFactory} onChange={(e) => setDefaultFactory(e.target.value)} placeholder="vd: Xưởng 2" className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
            </label>
          </div>

          <button type="submit" className="w-full py-2.5 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold">
            Lưu cài đặt
          </button>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Sao lưu & Phục hồi dữ liệu trên máy (Offline)
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Dữ liệu được lưu tức thì ngay trên trình duyệt để bạn dùng cả khi mất sóng trong kho vải/xưởng đóng thùng. Nên tải file sao lưu JSON định kỳ.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" /> Tải JSON
              </button>
              <label className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="w-3.5 h-3.5" /> Khôi phục JSON
                <input
                  type="file"
                  accept="application/json,.json"
                  hidden
                  onChange={(e) => {
                    if (e.target.files?.[0]) onImportBackup(e.target.files[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={onRestoreDemo}
                className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Nạp dữ liệu mẫu
              </button>
              <button
                type="button"
                onClick={() => (confirmClear ? onClearAllData() : setConfirmClear(true))}
                className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
              >
                <Trash2 className="w-3.5 h-3.5" /> {confirmClear ? 'Xác nhận xóa hết' : 'Xóa dữ liệu mẫu'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
