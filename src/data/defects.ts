import type { DefectSeverity, GarmentStage, LogType, SampleType } from '../types';

export interface DefectCatalogItem {
  code: string;
  label: string;
  severity: DefectSeverity;
}

export const DEFECT_CATALOG: DefectCatalogItem[] = [
  // Critical (nguy hiểm / mất an toàn)
  { code: 'CRI_NEEDLE', label: 'Kim gãy / dị vật kim loại', severity: 'critical' },
  { code: 'CRI_MOLD', label: 'Nấm mốc / ẩm nặng', severity: 'critical' },
  { code: 'CRI_INSECT', label: 'Côn trùng / dị vật', severity: 'critical' },
  { code: 'CRI_SHARP', label: 'Cạnh sắc / kéo gắt / ghim', severity: 'critical' },
  { code: 'CRI_BLOOD', label: 'Vết máu / hóa chất lạ', severity: 'critical' },

  // Major (lỗi nặng ảnh hưởng sử dụng / thẩm mỹ / thông số)
  { code: 'MAJ_HOLE', label: 'Lỗ kim / rách vải', severity: 'major' },
  { code: 'MAJ_SKIP', label: 'Bỏ mũi / đứt chỉ', severity: 'major' },
  { code: 'MAJ_SPEC', label: 'Lệch thông số vượt dung sai', severity: 'major' },
  { code: 'MAJ_TWIST', label: 'Vặn sườn / bùng / xô lệch', severity: 'major' },
  { code: 'MAJ_SHADE', label: 'Loang / lệch ánh màu', severity: 'major' },
  { code: 'MAJ_FABRIC', label: 'Lỗi sợi / rút sợi / vệt dệt', severity: 'major' },
  { code: 'MAJ_PUCKER', label: 'Nhăn / bai / rút đường may', severity: 'major' },
  { code: 'MAJ_LABEL', label: 'Sai nhãn / care label / barcode', severity: 'major' },
  { code: 'MAJ_TRIM', label: 'Cúc / khóa / phụ liệu hỏng', severity: 'major' },
  { code: 'MAJ_OPEN', label: 'Hở đường may / xỏa mép', severity: 'major' },

  // Minor (lỗi nhẹ)
  { code: 'MIN_THREAD', label: 'Chỉ thừa / chỉ chưa cắt', severity: 'minor' },
  { code: 'MIN_BAST', label: 'Sót chỉ ghim / phấn', severity: 'minor' },
  { code: 'MIN_DIRT', label: 'Bẩn nhẹ / dầu nhẹ (tẩy được)', severity: 'minor' },
  { code: 'MIN_PRESS', label: 'Nhăn nhẹ / gấp gói chưa phẳng', severity: 'minor' },
  { code: 'MIN_SLIGHT', label: 'Lệch nhẹ trong dung sai', severity: 'minor' },
  { code: 'MIN_FEEL', label: 'Handfeel hơi khác nhẹ', severity: 'minor' },
];

export const LOG_TYPES: LogType[] = [
  'Final',
  'Chuyền/Inline',
  'Cắt',
  'May',
  'Là/Đóng gói',
  'Mẫu PPs/Top',
  'Vải/NPL',
  'Giặt',
  'Dò kim/Độ ẩm',
  'Khác',
];

export const SAMPLE_TYPES: SampleType[] = [
  'PP',
  'PP-ref',
  'Top',
  'Ship',
  'Fit',
  'Photo',
  'Meeting',
  'Test',
];

export const DEFAULT_CUSTOMERS = [
  'Newtimes',
  'Melon Fashion Group',
  'A&F',
  'AEO',
  'DXL',
  'Poncho',
  'ITC RN Nhật',
  'Motives',
  'EverSky',
  'Hà Quảng',
];

export const RESCHEDULE_REASONS = [
  'Xưởng chưa hoàn thiện / chưa đóng thùng đủ',
  'Khách đổi lịch kiểm',
  'Chờ nguyên phụ liệu / nhãn / thùng carton',
  'Chờ duyệt mẫu PP / Top',
  'Kiểm lại sau khi tái chế (Re-inspection)',
  'Lý do khác',
];

export const GARMENT_STAGES: Record<GarmentStage, string[]> = {
  'Kho NPL': ['kho nguyên', 'nguyên phụ liệu', 'npl', 'kiểm vải', '4 điểm'],
  Cắt: ['công đoạn cắt', 'trải vải', 'bàn cắt', 'tổ cắt', 'rập'],
  May: ['công đoạn may', 'chuyền may', 'tổ may', 'mũi chỉ', 'kim gãy'],
  Là: ['công đoạn là', 'bàn là', 'là hơi', 'ủi'],
  'Đóng gói': ['đóng gói', 'đóng hòm', 'đóng thùng', 'gấp gói', 'barcode', 'carton'],
  'QA/Audit': ['đánh giá', 'audit', 'kiểm final', 'aql', 'dò kim', 'độ ẩm'],
};

export const SEVERITY_META: Record<
  DefectSeverity,
  { label: string; short: string; cls: string; dot: string }
> = {
  critical: {
    label: 'Critical (Nguy hiểm)',
    short: 'Critical',
    cls: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/70',
    dot: 'bg-red-600 dark:bg-red-400',
  },
  major: {
    label: 'Major (Lỗi nặng)',
    short: 'Major',
    cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    dot: 'bg-amber-500 dark:bg-amber-400',
  },
  minor: {
    label: 'Minor (Lỗi nhẹ)',
    short: 'Minor',
    cls: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dot: 'bg-slate-400',
  },
};

export const CHECKLIST_STEPS = [
  { key: 'packing', label: 'Đóng gói & Carton marking (Ratio / Assortment)' },
  { key: 'labeling', label: 'Barcode / Hangtag / Care label / Giá' },
  { key: 'measurement', label: 'Đo thông số (Measurement / POM spec)' },
  { key: 'moistureMetal', label: 'Độ ẩm / Kiểm tra dò kim (Metal detector)' },
  { key: 'workmanship', label: 'Ngoại quan & Chấm lỗi theo AQL' },
] as const;

/** Standard Garment Measurement Tolerance Quick Reference (cm) */
export const TOLERANCE_REF = [
  { part: 'Rộng ngực (1/2 Chest / Bust)', tolCm: '± 1.0 – 1.5 cm', tolIn: '± 3/8 – 1/2"' },
  { part: 'Dài thân (HPS / CB Length)', tolCm: '± 1.5 – 2.0 cm', tolIn: '± 1/2 – 3/4"' },
  { part: 'Rộng vai (Shoulder Width)', tolCm: '± 0.5 – 1.0 cm', tolIn: '± 1/4 – 3/8"' },
  { part: 'Dài tay (Sleeve Length)', tolCm: '± 1.0 – 1.5 cm', tolIn: '± 3/8 – 1/2"' },
  { part: 'Rộng eo / gấu (Waist / Bottom)', tolCm: '± 1.0 – 1.5 cm', tolIn: '± 3/8 – 1/2"' },
  { part: 'Rộng cổ / hạ cổ (Neck Width / Drop)', tolCm: '± 0.5 cm', tolIn: '± 1/4"' },
  { part: 'Dài quần (Inseam)', tolCm: '± 1.5 cm', tolIn: '± 1/2"' },
];
