import type { AqlLevel, AqlValue, CustomerAqlProfile } from '../types';

export const AQL_VALUES: AqlValue[] = ['0.1', '0.65', '1.0', '1.5', '2.5', '4.0', '6.5'];
export const AQL_LEVELS: AqlLevel[] = ['I', 'II', 'III'];

export interface AqlRow {
  label: string;
  min: number;
  max: number;
  codeLetter: { I: string; II: string; III: string };
  sample: { I: number; II: number; III: number };
  /** Maximum quantity of defective units allowed (Ac). Reject (Re) = Ac + 1 */
  ac: Record<AqlValue, { I: number; II: number; III: number }>;
  isExtension?: boolean; // true for <= 50 ISO 2859-1 fallback rows
}

/**
 * 2.1 Acceptable Quality of General Levels table
 * Transcribed verbatim from user's Melon Fashion Group reference chart (MIL-STD 105D / ISO 2859 / BS6001 / DIN 40080).
 * Rows 2-50 are clearly marked as ISO 2859-1 extension below the Melon chart's 51-90 minimum.
 */
export const MELON_AQL_TABLE: AqlRow[] = [
  {
    label: '2 – 8',
    min: 2,
    max: 8,
    codeLetter: { I: 'A', II: 'A', III: 'B' },
    sample: { I: 2, II: 2, III: 3 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 0, II: 0, III: 0 },
      '1.0': { I: 0, II: 0, III: 0 },
      '1.5': { I: 0, II: 0, III: 0 },
      '2.5': { I: 0, II: 0, III: 0 },
      '4.0': { I: 0, II: 0, III: 0 },
      '6.5': { I: 0, II: 0, III: 0 },
    },
    isExtension: true,
  },
  {
    label: '9 – 15',
    min: 9,
    max: 15,
    codeLetter: { I: 'A', II: 'B', III: 'C' },
    sample: { I: 2, II: 3, III: 5 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 0, II: 0, III: 0 },
      '1.0': { I: 0, II: 0, III: 0 },
      '1.5': { I: 0, II: 0, III: 0 },
      '2.5': { I: 0, II: 0, III: 0 },
      '4.0': { I: 0, II: 0, III: 0 },
      '6.5': { I: 0, II: 0, III: 1 },
    },
    isExtension: true,
  },
  {
    label: '16 – 25',
    min: 16,
    max: 25,
    codeLetter: { I: 'B', II: 'C', III: 'D' },
    sample: { I: 3, II: 5, III: 8 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 0, II: 0, III: 0 },
      '1.0': { I: 0, II: 0, III: 0 },
      '1.5': { I: 0, II: 0, III: 0 },
      '2.5': { I: 0, II: 0, III: 0 },
      '4.0': { I: 0, II: 0, III: 1 },
      '6.5': { I: 0, II: 1, III: 1 },
    },
    isExtension: true,
  },
  {
    label: '26 – 50',
    min: 26,
    max: 50,
    codeLetter: { I: 'C', II: 'D', III: 'E' },
    sample: { I: 5, II: 8, III: 13 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 0, II: 0, III: 0 },
      '1.0': { I: 0, II: 0, III: 0 },
      '1.5': { I: 0, II: 0, III: 0 },
      '2.5': { I: 0, II: 0, III: 1 },
      '4.0': { I: 0, II: 1, III: 1 },
      '6.5': { I: 1, II: 1, III: 2 },
    },
    isExtension: true,
  },
  // --- Exact Melon Fashion Group Chart rows below (51 to 500,001+) ---
  {
    label: '51 – 90',
    min: 51,
    max: 90,
    codeLetter: { I: 'C', II: 'E', III: 'F' },
    sample: { I: 5, II: 13, III: 20 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 0, II: 0, III: 0 },
      '1.0': { I: 0, II: 0, III: 0 },
      '1.5': { I: 0, II: 0, III: 1 },
      '2.5': { I: 0, II: 1, III: 1 },
      '4.0': { I: 0, II: 1, III: 2 },
      '6.5': { I: 1, II: 2, III: 3 },
    },
  },
  {
    label: '91 – 150',
    min: 91,
    max: 150,
    codeLetter: { I: 'D', II: 'F', III: 'G' },
    sample: { I: 8, II: 20, III: 32 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 0, II: 0, III: 0 },
      '1.0': { I: 0, II: 0, III: 1 },
      '1.5': { I: 0, II: 1, III: 1 },
      '2.5': { I: 0, II: 1, III: 2 },
      '4.0': { I: 1, II: 2, III: 3 },
      '6.5': { I: 1, II: 3, III: 5 },
    },
  },
  {
    label: '151 – 280',
    min: 151,
    max: 280,
    codeLetter: { I: 'E', II: 'G', III: 'H' },
    sample: { I: 13, II: 32, III: 50 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 0, II: 0, III: 1 },
      '1.0': { I: 0, II: 1, III: 1 },
      '1.5': { I: 0, II: 1, III: 2 },
      '2.5': { I: 1, II: 2, III: 3 },
      '4.0': { I: 1, II: 3, III: 5 },
      '6.5': { I: 2, II: 5, III: 7 },
    },
  },
  {
    label: '281 – 500',
    min: 281,
    max: 500,
    codeLetter: { I: 'F', II: 'H', III: 'J' },
    sample: { I: 20, II: 50, III: 80 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 0, II: 1, III: 1 },
      '1.0': { I: 0, II: 1, III: 2 },
      '1.5': { I: 1, II: 2, III: 3 },
      '2.5': { I: 1, II: 3, III: 5 },
      '4.0': { I: 2, II: 5, III: 7 },
      '6.5': { I: 3, II: 7, III: 10 },
    },
  },
  {
    label: '501 – 1,200',
    min: 501,
    max: 1200,
    codeLetter: { I: 'G', II: 'J', III: 'K' },
    sample: { I: 32, II: 80, III: 125 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 0, II: 1, III: 2 },
      '1.0': { I: 1, II: 2, III: 3 },
      '1.5': { I: 1, II: 3, III: 5 },
      '2.5': { I: 2, II: 5, III: 7 },
      '4.0': { I: 3, II: 7, III: 10 },
      '6.5': { I: 5, II: 10, III: 14 },
    },
  },
  {
    label: '1,201 – 3,200',
    min: 1201,
    max: 3200,
    codeLetter: { I: 'H', II: 'K', III: 'L' },
    sample: { I: 50, II: 125, III: 200 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 1, II: 2, III: 3 },
      '1.0': { I: 1, II: 3, III: 5 },
      '1.5': { I: 2, II: 5, III: 7 },
      '2.5': { I: 3, II: 7, III: 10 },
      '4.0': { I: 5, II: 10, III: 14 },
      '6.5': { I: 7, II: 14, III: 21 },
    },
  },
  {
    label: '3,201 – 10,000',
    min: 3201,
    max: 10000,
    codeLetter: { I: 'J', II: 'L', III: 'M' },
    sample: { I: 80, II: 200, III: 315 },
    ac: {
      '0.1': { I: 0, II: 0, III: 0 },
      '0.65': { I: 1, II: 3, III: 5 },
      '1.0': { I: 2, II: 5, III: 7 },
      '1.5': { I: 3, II: 7, III: 10 },
      '2.5': { I: 5, II: 10, III: 14 },
      '4.0': { I: 7, II: 14, III: 21 },
      '6.5': { I: 10, II: 21, III: 21 },
    },
  },
  {
    label: '10,001 – 35,000',
    min: 10001,
    max: 35000,
    codeLetter: { I: 'K', II: 'M', III: 'N' },
    sample: { I: 125, II: 315, III: 500 },
    ac: {
      '0.1': { I: 0, II: 0, III: 1 },
      '0.65': { I: 2, II: 5, III: 7 },
      '1.0': { I: 3, II: 7, III: 10 },
      '1.5': { I: 5, II: 10, III: 14 },
      '2.5': { I: 7, II: 14, III: 21 },
      '4.0': { I: 10, II: 21, III: 21 },
      '6.5': { I: 14, II: 21, III: 21 },
    },
  },
  {
    label: '35,001 – 150,000',
    min: 35001,
    max: 150000,
    codeLetter: { I: 'L', II: 'N', III: 'P' },
    sample: { I: 200, II: 500, III: 800 },
    ac: {
      '0.1': { I: 0, II: 1, III: 2 },
      '0.65': { I: 3, II: 7, III: 10 },
      '1.0': { I: 5, II: 10, III: 14 },
      '1.5': { I: 7, II: 14, III: 21 },
      '2.5': { I: 10, II: 21, III: 21 },
      '4.0': { I: 14, II: 21, III: 21 },
      '6.5': { I: 21, II: 21, III: 21 },
    },
  },
  {
    label: '150,001 – 500,000',
    min: 150001,
    max: 500000,
    codeLetter: { I: 'M', II: 'P', III: 'Q' },
    sample: { I: 315, II: 800, III: 1250 },
    ac: {
      '0.1': { I: 0, II: 2, III: 3 },
      '0.65': { I: 5, II: 10, III: 14 },
      '1.0': { I: 7, II: 14, III: 21 },
      '1.5': { I: 10, II: 21, III: 21 },
      '2.5': { I: 14, II: 21, III: 21 },
      '4.0': { I: 21, II: 21, III: 21 },
      '6.5': { I: 21, II: 21, III: 21 },
    },
  },
  {
    label: '500,001+',
    min: 500001,
    max: Infinity,
    codeLetter: { I: 'N', II: 'Q', III: 'R' },
    sample: { I: 500, II: 1250, III: 2000 },
    ac: {
      '0.1': { I: 1, II: 3, III: 5 },
      '0.65': { I: 7, II: 14, III: 21 },
      '1.0': { I: 10, II: 21, III: 21 },
      '1.5': { I: 14, II: 21, III: 21 },
      '2.5': { I: 21, II: 21, III: 21 },
      '4.0': { I: 21, II: 21, III: 21 },
      '6.5': { I: 21, II: 21, III: 21 },
    },
  },
];

/** Special Inspection Levels (S-1 to S-4) for measurement (POM), moisture, pull test */
export interface SpecialLevelRow {
  label: string;
  min: number;
  max: number;
  S1: number;
  S2: number;
  S3: number;
  S4: number;
}

export const SPECIAL_LEVEL_TABLE: SpecialLevelRow[] = [
  { label: '2 – 8', min: 2, max: 8, S1: 2, S2: 2, S3: 2, S4: 2 },
  { label: '9 – 15', min: 9, max: 15, S1: 2, S2: 2, S3: 2, S4: 2 },
  { label: '16 – 25', min: 16, max: 25, S1: 2, S2: 2, S3: 3, S4: 3 },
  { label: '26 – 50', min: 26, max: 50, S1: 2, S2: 3, S3: 3, S4: 5 },
  { label: '51 – 90', min: 51, max: 90, S1: 3, S2: 3, S3: 5, S4: 5 },
  { label: '91 – 150', min: 91, max: 150, S1: 3, S2: 3, S3: 5, S4: 8 },
  { label: '151 – 280', min: 151, max: 280, S1: 3, S2: 5, S3: 8, S4: 13 },
  { label: '281 – 500', min: 281, max: 500, S1: 3, S2: 5, S3: 8, S4: 13 },
  { label: '501 – 1,200', min: 501, max: 1200, S1: 5, S2: 5, S3: 13, S4: 20 },
  { label: '1,201 – 3,200', min: 1201, max: 3200, S1: 5, S2: 8, S3: 13, S4: 32 },
  { label: '3,201 – 10,000', min: 3201, max: 10000, S1: 5, S2: 8, S3: 20, S4: 32 },
  { label: '10,001 – 35,000', min: 10001, max: 35000, S1: 5, S2: 8, S3: 20, S4: 50 },
  { label: '35,001 – 150,000', min: 35001, max: 150000, S1: 8, S2: 13, S3: 32, S4: 80 },
  { label: '150,001 – 500,000', min: 150001, max: 500000, S1: 8, S2: 13, S3: 32, S4: 80 },
  { label: '500,001+', min: 500001, max: Infinity, S1: 8, S2: 13, S3: 50, S4: 125 },
];

export const DEFAULT_AQL_PROFILES: CustomerAqlProfile[] = [
  {
    customer: 'Melon Fashion Group',
    level: 'II',
    critical: '0',
    major: '2.5',
    minor: '4.0',
    note: 'Theo bảng 2.1 Melon (MIL-STD 105D / ISO 2859)',
  },
  {
    customer: 'Newtimes',
    level: 'II',
    critical: '0',
    major: '2.5',
    minor: '4.0',
    note: 'GG / VV chuẩn General II',
  },
  {
    customer: 'A&F',
    level: 'II',
    critical: '0',
    major: '1.5',
    minor: '4.0',
    note: 'Kiểm chặt ngoại quan Major 1.5',
  },
  {
    customer: 'ITC RN Nhật',
    level: 'II',
    critical: '0',
    major: '1.0',
    minor: '2.5',
    note: 'Tiêu chuẩn Nhật Bản nghiêm ngặt',
  },
  {
    customer: 'AEO',
    level: 'II',
    critical: '0',
    major: '2.5',
    minor: '4.0',
    note: 'Đo thông số theo S-3 / S-4',
  },
  {
    customer: 'DXL',
    level: 'II',
    critical: '0',
    major: '2.5',
    minor: '4.0',
  },
  {
    customer: 'Poncho',
    level: 'II',
    critical: '0',
    major: '2.5',
    minor: '4.0',
  },
];

export function lookupAqlRow(qty: number): AqlRow | null {
  const q = Math.floor(Number(qty));
  if (!Number.isFinite(q) || q <= 0) return null;
  if (q === 1) return MELON_AQL_TABLE[0];
  return MELON_AQL_TABLE.find((r) => q >= r.min && q <= r.max) ?? MELON_AQL_TABLE[MELON_AQL_TABLE.length - 1];
}

export function lookupSpecialLevel(qty: number): SpecialLevelRow | null {
  const q = Math.floor(Number(qty));
  if (!Number.isFinite(q) || q <= 0) return null;
  return SPECIAL_LEVEL_TABLE.find((r) => q >= r.min && q <= r.max) ?? SPECIAL_LEVEL_TABLE[SPECIAL_LEVEL_TABLE.length - 1];
}

export function getCustomerAqlProfile(
  customer: string,
  profiles: CustomerAqlProfile[]
): CustomerAqlProfile {
  const found = profiles.find((p) => p.customer.toLowerCase() === (customer || '').toLowerCase());
  return (
    found ?? {
      customer: customer || 'Mặc định',
      level: 'II',
      critical: '0',
      major: '2.5',
      minor: '4.0',
    }
  );
}

export function evaluateAql(params: {
  qty: number;
  level: AqlLevel;
  criticalAql: '0' | AqlValue;
  majorAql: AqlValue;
  minorAql: AqlValue;
  criticalFound: number;
  majorFound: number;
  minorFound: number;
}) {
  const row = lookupAqlRow(params.qty);
  if (!row) return null;
  const sampleQty = Math.min(Math.floor(params.qty), row.sample[params.level]);
  const codeLetter = row.codeLetter[params.level];
  const criticalAc = params.criticalAql === '0' ? 0 : row.ac[params.criticalAql][params.level];
  const majorAc = row.ac[params.majorAql][params.level];
  const minorAc = row.ac[params.minorAql][params.level];

  const criticalPass = params.criticalFound <= criticalAc;
  const majorPass = params.majorFound <= majorAc;
  const minorPass = params.minorFound <= minorAc;
  const overallPass = criticalPass && majorPass && minorPass;

  const totalDefects = params.criticalFound + params.majorFound + params.minorFound;
  const defectRate = sampleQty > 0 ? (totalDefects / sampleQty) * 100 : 0;

  return {
    row,
    sampleQty,
    codeLetter,
    criticalAc,
    majorAc,
    minorAc,
    criticalPass,
    majorPass,
    minorPass,
    overallPass,
    totalDefects,
    defectRate,
  };
}

export function shortAqlSummary(
  qty: number,
  level: AqlLevel,
  majorAql: AqlValue,
  minorAql: AqlValue
): string {
  const row = lookupAqlRow(qty);
  if (!row) return '';
  const n = Math.min(Math.floor(qty), row.sample[level]);
  const majAc = row.ac[majorAql][level];
  const minAc = row.ac[minorAql][level];
  return qty <= n
    ? `Kiểm 100% (${n} sp) · Level ${level} · Maj ${majorAql}≤${majAc} · Min ${minorAql}≤${minAc}`
    : `Lấy ${n} sp (Level ${level}, mã ${row.codeLetter[level]}) · Maj ${majorAql}: ≤${majAc}/${majAc + 1} · Min ${minorAql}: ≤${minAc}/${minAc + 1}`;
}
