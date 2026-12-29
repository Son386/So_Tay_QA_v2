import * as XLSX from 'xlsx';
import type { FinalInspection, LogEntry, SampleRecord } from '../types';
import { dmy, genId, pad, plain, today } from './format';

export function exportRowsToXlsx(filename: string, sheetName: string, rows: Record<string, string | number>[]) {
  if (!rows.length) return false;
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  const cols = Object.keys(rows[0]).map((key) => ({
    wch: /nội dung|ghi chú|lý do|lỗi|fit|gấp/i.test(key) ? 44 : 16,
  }));
  ws['!cols'] = cols;
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename);
  return true;
}

export function exportLogsXlsx(filename: string, logs: LogEntry[]) {
  const rows = logs.map((l) => {
    const crit = l.defects.filter((d) => d.severity === 'critical').reduce((a, b) => a + b.count, 0);
    const maj = l.defects.filter((d) => d.severity === 'major').reduce((a, b) => a + b.count, 0);
    const min = l.defects.filter((d) => d.severity === 'minor').reduce((a, b) => a + b.count, 0);
    return {
      Ngày: dmy(l.date),
      'Khách hàng': l.customer,
      'Loại việc': l.type,
      'Mã hàng': l.style,
      PO: l.po,
      'Xưởng': l.factory,
      Chuyền: l.line,
      'Nội dung': l.text,
      'Critical': crit,
      'Major': maj,
      'Minor': min,
      'Chi tiết lỗi': l.defects.map((d) => `${d.label} (${d.count})`).join('; '),
      'Kết quả': l.result,
      'Ghi chú': l.note,
      'Số ảnh': l.photos.length,
    };
  });
  return exportRowsToXlsx(filename, 'Nhat ky QA', rows);
}

export function exportFinalsXlsx(filename: string, finals: FinalInspection[]) {
  const rows = finals.map((f) => ({
    'Ngày final': dmy(f.date),
    'Khách hàng': f.customer,
    Nhãn: f.brand,
    'Mã hàng': f.style,
    PO: f.po,
    'Số lượng': f.qty,
    Màu: f.colors,
    'Xưởng/Chuyền': f.factory,
    'Lần kiểm': f.attempt || 1,
    'Người kiểm': f.insp || '',
    'Trạng thái': f.status,
    Critical: f.criticalCount ?? '',
    Major: f.majorCount ?? '',
    Minor: f.minorCount ?? '',
    'Lý do / Ghi chú': [f.why, f.note, f.memo].filter(Boolean).join('; '),
  }));
  return exportRowsToXlsx(filename, 'Final QA', rows);
}

export function exportSamplesXlsx(filename: string, samples: SampleRecord[]) {
  const rows = samples.map((s) => ({
    Ngày: dmy(s.date),
    'Khách hàng': [s.customer, s.brand].filter(Boolean).join(' '),
    'Mã hàng': s.style,
    Màu: s.color,
    'Loại mẫu': s.type,
    Size: s.size,
    'Số lượng': s.qty,
    'Kết quả': s.result,
    Lỗi: s.defect,
    'Fit / Thông số': s.fit,
    'Gấp gói': s.pack,
    'Ghi chú': s.note,
    'Số ảnh': s.photos.length,
  }));
  return exportRowsToXlsx(filename, 'Thong ke mau', rows);
}

const mkDate = (y: number, m: number, d: number) => {
  const dt = new Date(y, m - 1, d, 12);
  return dt.getMonth() === m - 1 && dt.getDate() === d
    ? `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
    : '';
};

const parseFlexDate = (v: unknown, fallbackYear: number): string => {
  if (typeof v === 'number' && v > 30000) {
    const p = XLSX.SSF.parse_date_code(v);
    if (p) return mkDate(p.y, p.m, p.d);
  }
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return mkDate(v.getFullYear(), v.getMonth() + 1, v.getDate());
  }
  const s = String(v ?? '').trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return mkDate(+iso[1], +iso[2], +iso[3]);
  const vn = s.match(/^(\d{1,2})(?:\+\d{1,2})?[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?/);
  if (vn) {
    let y = vn[3] ? +vn[3] : fallbackYear;
    if (y < 100) y += 2000;
    return mkDate(y, +vn[2], +vn[1]);
  }
  return '';
};

const splitFobCode = (raw: string) => {
  const t = String(raw)
    .trim()
    .replace(/\n\s*(\d[\d\/ ]*)$/, '\nPO $1')
    .replace(/\s+/g, ' ')
    .replace(/^(A&F) (?!-)/i, '$1 - ')
    .replace(/^TC RN/i, 'ITC RN');
  const m = t.match(/^(.+?)\s*-\s*(.*)$/);
  const head = m ? m[1] : t;
  let rest = m ? m[2] : '';
  const u = plain(head);
  let customer = head.trim();
  let brand = '';
  const rules: [RegExp, string][] = [
    [/NEWT/, 'Newtimes'],
    [/MELON/, 'Melon Fashion Group'],
    [/LI ?-?FUNG|L&F/, 'Li&Fung'],
    [/ITC|ITOCHU/, 'ITC RN Nhật'],
    [/A&F|ANF/, 'A&F'],
    [/MOTIVES/, 'Motives'],
    [/PONCHO/, 'Poncho'],
    [/EVER ?SKY/, 'EverSky'],
    [/AEO/, 'AEO'],
    [/DXL/, 'DXL'],
  ];
  const hit = rules.find(([re]) => re.test(u));
  if (hit) customer = hit[1];
  const b = u.match(/\b(GG|VV|ZARA)\b/) || plain(rest).match(/^(GG|VV|ZARA)\b/);
  if (b) {
    brand = b[1];
    rest = rest.replace(new RegExp(`^${brand}\\s*`, 'i'), '');
  }
  const p = rest.split(/\bPO\b\s*:?\s*/i);
  return { customer, brand, style: (p[0] || '').trim(), po: p.slice(1).join(' ').trim() };
};

/** Flexible import for FOB Monthly Report (fixes T01.2026 / T1-2026 / Thang 1 2026 matching!) */
export async function importFobReportExcel(file: File): Promise<{
  items: FinalInspection[];
  months: string[];
}> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const items: FinalInspection[] = [];
  const months: string[] = [];

  for (const name of wb.SheetNames) {
    const trimmed = name.trim();
    const sm =
      trimmed.match(/^T\s*0?(\d{1,2})[.\-_/\s]+(\d{4})$/i) ||
      trimmed.match(/^Th[aá]ng\s*0?(\d{1,2})[.\-_/\s]+(\d{4})$/i);
    if (!sm) continue;
    const monthNum = +sm[1];
    const yearNum = +sm[2];
    if (monthNum < 1 || monthNum > 12) continue;
    const month = `${yearNum}-${pad(monthNum)}`;
    months.push(month);

    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true });
    const hr = rows.findIndex(
      (r) =>
        r.some((x) => /ngày tháng|ngay thang/i.test(String(x))) &&
        r.some((x) => /mã hàng|ma hang|style/i.test(String(x)))
    );
    if (hr < 0) continue;

    const head = rows[hr].map((x) => String(x).trim());
    const at = (re: RegExp) => head.findIndex((h) => re.test(h));
    const c = {
      date: at(/ngày tháng|ngay/i),
      unit: at(/đơn vị|xưởng/i),
      code: at(/mã hàng|style/i),
      qty: at(/sản lượng|số lượng|qty/i),
      final: at(/^final$/i),
      why: at(/lý do/i),
      note: at(/ghi chú/i),
    };
    if (c.code < 0) continue;

    let lastDate = '';
    let lastUnit = '';
    for (const r of rows.slice(hr + 1)) {
      const parsedD = c.date >= 0 ? parseFlexDate(r[c.date], yearNum) : '';
      if (parsedD) lastDate = parsedD;
      const u = c.unit >= 0 ? String(r[c.unit] ?? '').trim() : '';
      if (u) lastUnit = u;
      const rawCode = String(r[c.code] ?? '').trim();
      if (!rawCode || !lastDate) continue;

      const parsed = splitFobCode(rawCode);
      const qtyRaw = c.qty >= 0 ? Number(String(r[c.qty] ?? '').replace(/,/g, '')) : 0;
      const one = (idx: number) => idx >= 0 && String(r[idx] ?? '').trim() !== '';
      const f = c.final;
      const status =
        f >= 0 && one(f + 3)
          ? 'Không đạt'
          : f >= 0 && one(f + 2)
          ? 'Đạt'
          : 'Chưa ghi kết quả';
      const insp = f >= 0 && one(f + 4) ? 'QA' : f >= 0 && one(f + 5) ? 'Khách' : '';

      items.push({
        id: genId('bc'),
        date: lastDate,
        customer: parsed.customer,
        brand: parsed.brand,
        style: parsed.style,
        po: parsed.po,
        qty: Number.isFinite(qtyRaw) ? Math.round(qtyRaw) : 0,
        colors: '',
        factory: lastUnit,
        status,
        insp,
        attempt: 1,
        src: 'bc',
        reportMonth: month,
        note: [
          c.why >= 0 && String(r[c.why] ?? '').trim(),
          c.note >= 0 && String(r[c.note] ?? '').trim(),
        ]
          .filter(Boolean)
          .join('; '),
        memo: '',
        createdAt: Date.now(),
      });
    }
  }
  return { items, months };
}

/** Generic Excel importer for Final Plan sheets */
export async function importGenericPlanExcel(file: File): Promise<FinalInspection[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true });
  const fallbackYear = Number(today().slice(0, 4));

  const hr = rows.findIndex((r) =>
    r.some((x) => /ngày|date|final|khách|buyer|style|mã/i.test(String(x)))
  );
  if (hr < 0) return [];
  const head = rows[hr].map((x) => String(x).toLowerCase().trim());
  const at = (re: RegExp) => head.findIndex((h) => re.test(h));
  const cDate = at(/final|lịch khách|ngày|date/);
  const cCust = at(/khách|buyer|customer|brand/);
  const cStyle = at(/mã hàng|style|item/);
  const cPo = at(/\bpo\b|order/);
  const cQty = at(/số lượng|sản lượng|qty/);
  const cFac = at(/xưởng|factory|line|chuyền/);
  const cNote = at(/ghi chú|note|remark/);

  const out: FinalInspection[] = [];
  for (const r of rows.slice(hr + 1)) {
    const d = cDate >= 0 ? parseFlexDate(r[cDate], fallbackYear) : '';
    const cust = cCust >= 0 ? String(r[cCust] ?? '').trim() : '';
    if (!d || !cust) continue;
    const qty = cQty >= 0 ? Number(String(r[cQty] ?? '').replace(/,/g, '')) : 0;
    out.push({
      id: genId('plan'),
      date: d,
      customer: cust,
      brand: '',
      style: cStyle >= 0 ? String(r[cStyle] ?? '').trim() : '',
      po: cPo >= 0 ? String(r[cPo] ?? '').trim() : '',
      qty: Number.isFinite(qty) ? Math.round(qty) : 0,
      colors: '',
      factory: cFac >= 0 ? String(r[cFac] ?? '').trim() : '',
      status: 'Chờ kiểm',
      insp: 'QA',
      attempt: 1,
      src: 'plan',
      note: cNote >= 0 ? String(r[cNote] ?? '').trim() : '',
      memo: '',
      createdAt: Date.now(),
    });
  }
  return out;
}

/** Import samples Excel table ("mã hàng" + "loại mẫu") */
export async function importSamplesExcel(file: File): Promise<SampleRecord[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const fallbackYear = Number(today().slice(0, 4));
  const out: SampleRecord[] = [];

  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true });
    const hr = rows.findIndex(
      (r) =>
        r.some((x) => /loại mẫu|loai mau/i.test(String(x))) &&
        r.some((x) => /mã hàng|ma hang|style/i.test(String(x)))
    );
    if (hr < 0) continue;
    const head = rows[hr].map((x) => String(x).toLowerCase().trim());
    const at = (re: RegExp) => head.findIndex((h) => re.test(h));
    const c = {
      date: at(/date|ngày/),
      cust: at(/khách/),
      style: at(/mã hàng|style/),
      color: at(/màu|color/),
      type: at(/loại mẫu/),
      size: at(/size|cỡ/),
      qty: at(/số lượng|qty/),
      res: at(/kết quả/),
      note: at(/ghi chú/),
    };
    let lastDate = '';
    let lastCust = '';
    for (const r of rows.slice(hr + 1)) {
      const d = c.date >= 0 ? parseFlexDate(r[c.date], fallbackYear) : '';
      if (d) lastDate = d;
      const cust = c.cust >= 0 ? String(r[c.cust] ?? '').trim() : '';
      if (cust) lastCust = cust;
      const style = c.style >= 0 ? String(r[c.style] ?? '').trim() : '';
      if (!lastDate || !lastCust || !style) continue;
      const qtyRaw = c.qty >= 0 ? Number(r[c.qty]) : 0;
      const resText = c.res >= 0 ? String(r[c.res] ?? '').trim() : '';
      const result: SampleRecord['result'] =
        /không đạt|fail|reject/i.test(resText)
          ? 'Không đạt'
          : /sửa|revise/i.test(resText)
          ? 'Sửa lại'
          : /điều kiện|comment/i.test(resText)
          ? 'Đạt có ĐK'
          : /đạt|pass|approved/i.test(resText)
          ? 'Đạt'
          : '';
      out.push({
        id: genId('sm'),
        date: lastDate,
        customer: lastCust,
        brand: '',
        style,
        color: c.color >= 0 ? String(r[c.color] ?? '').trim() : '',
        type: c.type >= 0 ? String(r[c.type] ?? '').trim() : 'PP',
        size: c.size >= 0 ? String(r[c.size] ?? '').trim() : '',
        qty: Number.isFinite(qtyRaw) ? qtyRaw : 0,
        result,
        defect: '',
        fit: '',
        pack: '',
        note: c.note >= 0 ? String(r[c.note] ?? '').trim() : '',
        photos: [],
        createdAt: Date.now(),
      });
    }
  }
  return out;
}
