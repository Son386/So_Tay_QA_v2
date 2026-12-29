export type TabKey = 'today' | 'log' | 'final' | 'sample' | 'sum' | 'docs';

export type DefectSeverity = 'critical' | 'major' | 'minor';

export interface DefectItem {
  code: string;
  label: string;
  severity: DefectSeverity;
  count: number;
}

export interface PhotoItem {
  id: string;
  /** Data URL (local/cached) or signed Supabase URL */
  dataUrl: string;
  /** Original Supabase storage path (e.g. "/_blob/abc.jpg" or "img/abc.jpg") */
  remotePath?: string;
  note?: string;
  annotated?: boolean;
  createdAt: string;
}

export type LogType =
  | 'Final'
  | 'Chuyền/Inline'
  | 'Cắt'
  | 'May'
  | 'Là/Đóng gói'
  | 'Mẫu PPs/Top'
  | 'Vải/NPL'
  | 'Giặt'
  | 'Dò kim/Độ ẩm'
  | 'Khác';

export type InspectionResult =
  | ''
  | 'Đạt'
  | 'Pass w/ comment'
  | 'Không đạt'
  | 'Hold'
  | 'Đang xử lý';

export interface LogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  customer: string;
  type: LogType;
  result: InspectionResult;
  style: string;
  po: string;
  line: string;
  factory: string;
  text: string;
  note: string;
  defects: DefectItem[];
  sampleChecked?: number;
  photos: PhotoItem[];
  capaOwner?: string;
  capaDue?: string;
  capaAction?: string;
  /** Link to a FinalInspection when created from confirming Final */
  sourceFinalId?: string;
  seq?: number;
  createdAt: number;
}

export type FinalStatus =
  | 'Chờ kiểm'
  | 'Đạt'
  | 'Pass w/ comment'
  | 'Không đạt'
  | 'Hold'
  | 'Dời lịch'
  | 'Chưa ghi kết quả';

export interface RescheduleRecord {
  fromDate: string;
  toDate: string;
  reason: string;
  at: string;
}

export interface FinalChecklist {
  packing: boolean;     // 1. Đóng gói & Carton marking / Ratio
  labeling: boolean;    // 2. Barcode / Hangtag / Care label
  measurement: boolean; // 3. Đo thông số (POM)
  moistureMetal: boolean; // 4. Độ ẩm / Dò kim
  workmanship: boolean; // 5. Ngoại quan & AQL
}

export interface FinalInspection {
  id: string;
  date: string; // YYYY-MM-DD
  customer: string;
  brand: string;
  style: string;
  po: string;
  qty: number;
  colors: string;
  factory: string;
  status: FinalStatus;
  insp: '' | 'QA' | 'Khách';
  attempt: number; // 1 = 1st, 2 = 2nd re-inspection, etc.
  src?: 'plan' | 'bc' | 'tay';
  reportMonth?: string; // YYYY-MM for imported FOB report sheet
  note: string;
  memo: string;
  why?: string;
  sampleQty?: number;
  criticalCount?: number;
  majorCount?: number;
  minorCount?: number;
  checklist?: FinalChecklist;
  rescheduleHistory?: RescheduleRecord[];
  /** Legacy marker from cloud.js plan-to-FOB reconciliation */
  gop?: string;
  createdAt: number;
}

export interface AuditItem {
  id: string;
  date: string;
  customer: string;
  factory: string;
  content: string;
  docq: string;
  result: '' | 'Đạt' | 'Cần khắc phục' | 'Không đạt';
  note: string;
}

export interface FollowUpTask {
  id: string;
  customer: string;
  text: string;
  due: string;
  done: boolean;
  style?: string;
  createdAt: number;
}

export type SampleType =
  | 'PP'
  | 'PP-ref'
  | 'Top'
  | 'Ship'
  | 'Fit'
  | 'Photo'
  | 'Meeting'
  | 'Test';

export type SampleResult =
  | ''
  | 'Chờ duyệt'
  | 'Đạt'
  | 'Đạt có ĐK'
  | 'Sửa lại'
  | 'Không đạt';

export interface SampleRecord {
  id: string;
  date: string;
  customer: string;
  brand: string;
  style: string;
  color: string;
  type: SampleType | string;
  size: string;
  qty: number;
  result: SampleResult;
  defect: string;
  fit: string;
  pack: string;
  note: string;
  /** Risk flag surfaced automatically on matching Final inspection cards */
  riskAlert?: boolean;
  photos: PhotoItem[];
  seq?: number;
  createdAt: number;
}

export type DocKind = 'qt' | 'bm';

export type GarmentStage =
  | 'Kho NPL'
  | 'Cắt'
  | 'May'
  | 'Là'
  | 'Đóng gói'
  | 'QA/Audit';

export interface DocItem {
  id: string;
  name: string;
  folder: string;
  kind: DocKind;
  ext: string;
  size: number;
  tags: string; // comma-separated stages
  summary: string;
  added: string;
  /** Key in IndexedDB or Supabase Storage (`docs/${id}.${ext}`) if file binary exists */
  hasFile: boolean;
  hasText?: boolean;
  remoteFilePath?: string;
}

export type AqlLevel = 'I' | 'II' | 'III';
export type AqlValue = '0.1' | '0.65' | '1.0' | '1.5' | '2.5' | '4.0' | '6.5';

export interface CustomerAqlProfile {
  customer: string;
  level: AqlLevel;
  critical: '0' | AqlValue;
  major: AqlValue;
  minor: AqlValue;
  note?: string;
}

export interface ToolkitReading {
  id: string;
  date: string;
  kind: 'Độ ẩm' | 'Dò kim' | 'SPI' | 'Pull test';
  customer: string;
  style: string;
  value: string;
  status: 'Đạt' | 'Cảnh báo' | 'Không đạt';
  note: string;
}

export interface AppSettings {
  warnDays: number;
  defaultAqlLevel: AqlLevel;
  defaultMajorAql: AqlValue;
  defaultMinorAql: AqlValue;
  defaultCustomer: string;
  defaultFactory: string;
  qaName: string;
  aqlProfiles: CustomerAqlProfile[];
  theme: 'light' | 'dark' | 'system';
}

export interface AppDatabase {
  logs: LogEntry[];
  finals: FinalInspection[];
  audits: AuditItem[];
  tasks: FollowUpTask[];
  samples: SampleRecord[];
  docs: DocItem[];
  readings: ToolkitReading[];
  settings: AppSettings;
  isDemoSeeded?: boolean;
  lastSavedAt?: string;
}
