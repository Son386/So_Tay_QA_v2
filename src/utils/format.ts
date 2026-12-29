import type { FinalInspection, SampleRecord } from '../types';

export const pad = (n: number) => String(n).padStart(2, '0');

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const today = () => isoDate(new Date());

export const addDays = (dateStr: string, days: number) => {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + days);
  return isoDate(d);
};

export const dm = (s?: string) => (s && s.length >= 10 ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '');

export const dmy = (s?: string) =>
  s && s.length >= 10 ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '';

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const weekdayShort = (s: string) => {
  if (!s || s.length < 10) return '';
  return WEEKDAYS[new Date(`${s}T12:00:00`).getDay()] ?? '';
};

export const daysFromToday = (s: string) => {
  if (!s || s.length < 10) return 0;
  const target = new Date(`${s}T12:00:00`).getTime();
  const now = new Date(`${today()}T12:00:00`).getTime();
  return Math.round((target - now) / 86400000);
};

export const weekLabel = (s: string) => {
  const d = new Date(`${s}T12:00:00`);
  const mon = addDays(s, -((d.getDay() + 6) % 7));
  const sun = addDays(mon, 6);
  const yearSuffix = s.slice(0, 4) === today().slice(0, 4) ? '' : `/${sun.slice(0, 4)}`;
  return `Tuần ${dm(mon)} – ${dm(sun)}${yearSuffix}`;
};

export const formatNum = (n: number) => (Number.isFinite(n) ? n.toLocaleString('vi-VN') : '0');

export const formatBytes = (n: number) =>
  n >= 1048576
    ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB`
    : `${Math.max(1, Math.ceil(n / 1024))} KB`;

/** Remove Vietnamese diacritics for reliable search & matching everywhere */
export const plain = (v?: string | null) =>
  String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase();

/** Remove diacritics and punctuation for fuzzy style/PO matching */
export const tight = (v?: string | null) => plain(v).replace(/[\s\-_./\\,;:]+/g, '');

export const baseStyle = (s?: string | null) =>
  plain(s)
    .replace(/\s*(SMS|TEST|MAU|INITIAL|PP|TOP|_.*|\sPO\b.*)$/g, '')
    .trim();

export const genId = (prefix = 'id') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

/** Check whether two style strings likely refer to the same garment style */
export const styleMatches = (a?: string, b?: string): boolean => {
  const ta = tight(baseStyle(a));
  const tb = tight(baseStyle(b));
  if (!ta || !tb || ta.length < 3 || tb.length < 3) return false;
  if (ta.includes(tb) || tb.includes(ta)) return true;
  // Also match trailing 4+ digit numeric code if present
  const da = ta.match(/\d{4,}$/)?.[0];
  const db = tb.match(/\d{4,}$/)?.[0];
  return Boolean(da && db && da === db);
};

export const isFinalOpen = (f: FinalInspection) =>
  f.status === 'Chờ kiểm' || f.status === 'Dời lịch' || f.status === 'Chưa ghi kết quả';

export const isFinalScheduled = (f: FinalInspection) =>
  f.status === 'Chờ kiểm' || f.status === 'Dời lịch';

export const getDueMeta = (
  f: FinalInspection,
  warnDays: number
): { tone: 'bad' | 'warn' | 'neutral'; label: string; days: number } | null => {
  if (!isFinalScheduled(f)) return null;
  const n = daysFromToday(f.date);
  if (n < 0) return { tone: 'bad', label: `Quá hạn ${-n} ngày`, days: n };
  if (n === 0) return { tone: 'bad', label: 'Hôm nay', days: 0 };
  if (n <= warnDays) return { tone: 'warn', label: `Còn ${n} ngày`, days: n };
  return { tone: 'neutral', label: `Còn ${n} ngày`, days: n };
};

export const getAuditDueMeta = (
  date: string,
  result: string,
  warnDays: number
): { tone: 'bad' | 'warn' | 'neutral'; label: string; days: number } | null => {
  if (result) return null;
  const n = daysFromToday(date);
  if (n < 0) return { tone: 'bad', label: `Quá hạn ${-n} ngày`, days: n };
  if (n === 0) return { tone: 'bad', label: 'Hôm nay', days: 0 };
  if (n <= warnDays) return { tone: 'warn', label: `Còn ${n} ngày`, days: n };
  return { tone: 'neutral', label: `Còn ${n} ngày`, days: n };
};

export const getSampleAlertsForStyle = (style: string, samples: SampleRecord[]) => {
  const related = samples.filter((s) => styleMatches(s.style, style));
  const warnings = related.filter(
    (s) =>
      s.riskAlert ||
      s.result === 'Không đạt' ||
      s.result === 'Sửa lại' ||
      Boolean(s.defect?.trim()) ||
      Boolean(s.fit?.trim())
  );
  const hasApprovedPP = related.some(
    (s) =>
      (s.type === 'PP' || s.type === 'PP-ref' || s.type === 'Top') &&
      (s.result === 'Đạt' || s.result === 'Đạt có ĐK')
  );
  return { related, warnings, hasApprovedPP };
};

export const countChecklistDone = (cl?: FinalInspection['checklist']) => {
  if (!cl) return 0;
  return [cl.packing, cl.labeling, cl.measurement, cl.moistureMetal, cl.workmanship].filter(Boolean)
    .length;
};

export const statusBadgeClass = (status: string) => {
  switch (status) {
    case 'Đạt':
    case 'Đạt có ĐK':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70';
    case 'Pass w/ comment':
      return 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70';
    case 'Không đạt':
      return 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70';
    case 'Hold':
    case 'Cần khắc phục':
    case 'Sửa lại':
    case 'Dời lịch':
    case 'Cảnh báo':
    case 'Đang xử lý':
    case 'Chưa ghi kết quả':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
};
