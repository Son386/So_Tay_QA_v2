import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import JSZip from 'jszip';
import type {
  AppDatabase,
  AuditItem,
  DocItem,
  FinalInspection,
  FollowUpTask,
  LogEntry,
  PhotoItem,
  SampleRecord,
  ToolkitReading,
} from '../types';
import { DEFAULT_SETTINGS } from './storage';
import { genId, plain, today } from './format';

const TABLE = 'qa_docs';
const BUCKET = 'qa-photos';
const CFG_STORAGE_KEY = 'qa_supabase_config_override';
const QUEUE_STORAGE_KEY = 'qa_offline_sync_queue';
export const STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB Supabase free tier

export const GONE_PHOTO_SVG =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#e6ebf8"/><text x="60" y="56" font-family="sans-serif" font-size="13" text-anchor="middle" fill="#28468f">Ảnh đã dọn</text><text x="60" y="76" font-family="sans-serif" font-size="11" text-anchor="middle" fill="#5d6780">xem bản sao lưu</text></svg>'
  );

export interface SupabaseConfig {
  url: string;
  key: string;
}

declare global {
  interface Window {
    QA_CONFIG?: Partial<SupabaseConfig>;
  }
}

export function getSavedSupabaseConfig(): SupabaseConfig {
  try {
    const raw = localStorage.getItem(CFG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      if (parsed.url && parsed.key) return { url: parsed.url.trim(), key: parsed.key.trim() };
    }
  } catch {
    // ignore
  }
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (envUrl && envKey) {
    return { url: envUrl.trim(), key: envKey.trim() };
  }
  if (window.QA_CONFIG?.url && window.QA_CONFIG?.key) {
    return { url: window.QA_CONFIG.url.trim(), key: window.QA_CONFIG.key.trim() };
  }
  return { url: '', key: '' };
}

export function saveSupabaseConfigOverride(cfg: SupabaseConfig) {
  localStorage.setItem(CFG_STORAGE_KEY, JSON.stringify({ url: cfg.url.trim(), key: cfg.key.trim() }));
}

export function createQaSupabase(cfg?: SupabaseConfig): SupabaseClient | null {
  const active = cfg ?? getSavedSupabaseConfig();
  if (!active.url || !active.key) return null;
  return createClient(active.url, active.key);
}

/* ---------- Offline Sync Queue ---------- */
export interface SyncOp {
  id: string;
  op: 'upsert' | 'delete';
  col: string;
  docId: string;
  data?: Record<string, unknown>;
  createdAt: number;
}

export function loadSyncQueue(): SyncOp[] {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSyncQueue(queue: SyncOp[]) {
  try {
    localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // ignore
  }
}

export function enqueueSyncOp(op: Omit<SyncOp, 'id' | 'createdAt'>): SyncOp[] {
  const queue = loadSyncQueue();
  // Deduplicate same col+docId by keeping latest action
  const filtered = queue.filter((q) => !(q.col === op.col && q.docId === op.docId));
  const next: SyncOp[] = [...filtered, { ...op, id: genId('sq'), createdAt: Date.now() }];
  saveSyncQueue(next);
  return next;
}

export async function flushSyncQueue(
  sb: SupabaseClient,
  uid: string
): Promise<{ flushed: number; remaining: number }> {
  const queue = loadSyncQueue();
  if (queue.length === 0) return { flushed: 0, remaining: 0 };

  const remaining: SyncOp[] = [];
  let flushed = 0;

  for (const item of queue) {
    try {
      if (item.op === 'upsert' && item.data) {
        const { error } = await sb.from(TABLE).upsert({
          owner: uid,
          col: item.col,
          id: item.docId,
          data: item.data,
          updated_at: new Date().toISOString(),
        });
        if (error) throw error;
      } else if (item.op === 'delete') {
        const { error } = await sb
          .from(TABLE)
          .delete()
          .eq('col', item.col)
          .eq('id', item.docId);
        if (error) throw error;
      }
      flushed++;
    } catch {
      remaining.push(item);
    }
  }

  saveSyncQueue(remaining);
  return { flushed, remaining: remaining.length };
}

/* ---------- Fetch all rows from qa_docs (paginated 1000/page) ---------- */
export interface RawQaRow {
  col: string;
  id: string;
  data: Record<string, unknown>;
}

export async function fetchAllQaRows(sb: SupabaseClient): Promise<RawQaRow[]> {
  const rows: RawQaRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from(TABLE)
      .select('col,id,data')
      .order('col')
      .order('id')
      .range(from, from + 999);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...(data as RawQaRow[]));
    if (data.length < 1000) break;
  }
  return rows;
}

/* ---------- Storage helpers (qa-photos bucket) ---------- */
const storageKey = (uid: string, p: string) => `${uid}/${p.replace(/^\//, '')}`;

const signedUrlCache = new Map<string, { url: string; ts: number }>();

export async function signPhotoPaths(
  sb: SupabaseClient,
  uid: string,
  paths: string[]
): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  const result = new Map<string, string>();
  const missing: string[] = [];

  for (const p of unique) {
    const hit = signedUrlCache.get(p);
    if (hit && Date.now() - hit.ts < 3000_000) {
      result.set(p, hit.url);
    } else {
      missing.push(p);
    }
  }

  for (let i = 0; i < missing.length; i += 100) {
    const chunk = missing.slice(i, i + 100);
    const { data, error } = await sb.storage
      .from(BUCKET)
      .createSignedUrls(
        chunk.map((p) => storageKey(uid, p)),
        3600
      );
    if (error || !data) continue;
    data.forEach((row, idx) => {
      const p = chunk[idx];
      const url = row.signedUrl || GONE_PHOTO_SVG;
      signedUrlCache.set(p, { url, ts: Date.now() });
      result.set(p, url);
    });
  }

  return result;
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function uploadRemoteFile(
  sb: SupabaseClient,
  uid: string,
  remotePath: string,
  blob: Blob
): Promise<string> {
  const { error } = await sb.storage.from(BUCKET).upload(storageKey(uid, remotePath), blob, {
    upsert: true,
    contentType: blob.type || 'image/jpeg',
  });
  if (error) throw error;
  return remotePath;
}

export async function getRemoteDocSignedUrl(
  sb: SupabaseClient,
  uid: string,
  remotePath: string,
  downloadName?: string
): Promise<string> {
  const { data, error } = await sb.storage
    .from(BUCKET)
    .createSignedUrl(
      storageKey(uid, remotePath),
      3600,
      downloadName ? { download: downloadName } : undefined
    );
  if (error || !data?.signedUrl) throw error || new Error('Không tạo được link tải file');
  return data.signedUrl;
}

export async function removeRemoteFile(
  sb: SupabaseClient,
  uid: string,
  remotePath: string
): Promise<void> {
  const { error } = await sb.storage.from(BUCKET).remove([storageKey(uid, remotePath)]);
  if (error) throw error;
}

export async function getStorageUsage(
  sb: SupabaseClient,
  uid: string
): Promise<{ sizes: Map<string, number>; usedBytes: number }> {
  const sizes = new Map<string, number>();
  for (const dir of ['img', '_blob', 'docs']) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await sb.storage
        .from(BUCKET)
        .list(`${uid}/${dir}`, { limit: 1000, offset });
      if (error) break;
      if (!data || data.length === 0) break;
      data.forEach((f) => {
        if (f.metadata && typeof f.metadata.size === 'number') {
          const p = (dir === '_blob' ? '/_blob/' : `${dir}/`) + f.name;
          sizes.set(p, f.metadata.size);
        }
      });
      if (data.length < 1000) break;
    }
  }
  let usedBytes = 0;
  sizes.forEach((v) => {
    usedBytes += v;
  });
  return { sizes, usedBytes };
}

/* ---------- Mapping between raw qa_docs JSONB and AppDatabase ---------- */
const parseNumQty = (v: unknown): number => {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : 0;
  const n = Number(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? Math.round(n) : 0;
};

const normalizePhotos = (raw: unknown, urlMap: Map<string, string>): PhotoItem[] => {
  if (!Array.isArray(raw)) return [];
  const items: PhotoItem[] = [];
  raw.forEach((p, idx) => {
    if (typeof p === 'string') {
      const url = urlMap.get(p) || (p.startsWith('data:') ? p : GONE_PHOTO_SVG);
      items.push({
        id: `ph_${idx}_${p.slice(-8)}`,
        dataUrl: url,
        remotePath: p,
        createdAt: '',
      });
    } else if (p && typeof p === 'object') {
      const obj = p as Partial<PhotoItem>;
      const url =
        (obj.remotePath && urlMap.get(obj.remotePath)) || obj.dataUrl || GONE_PHOTO_SVG;
      const item: PhotoItem = {
        id: obj.id || genId('ph'),
        dataUrl: url,
        createdAt: obj.createdAt || '',
      };
      if (obj.remotePath !== undefined) item.remotePath = obj.remotePath;
      if (obj.note !== undefined) item.note = obj.note;
      if (obj.annotated !== undefined) item.annotated = obj.annotated;
      items.push(item);
    }
  });
  return items;
};

export async function loadDatabaseFromSupabase(
  sb: SupabaseClient,
  uid: string
): Promise<{ db: AppDatabase; docTexts: Map<string, string> }> {
  const rows = await fetchAllQaRows(sb);

  // Collect all photo paths for a single batch signed-URL request
  const photoPaths: string[] = [];
  rows.forEach((r) => {
    const ph = r.data?.photos;
    if (Array.isArray(ph)) {
      ph.forEach((p) => {
        if (typeof p === 'string' && /^(img\/|\/_blob\/)/.test(p)) photoPaths.push(p);
        else if (p && typeof p === 'object' && typeof (p as PhotoItem).remotePath === 'string') {
          photoPaths.push((p as PhotoItem).remotePath!);
        }
      });
    }
  });

  const urlMap = photoPaths.length > 0 ? await signPhotoPaths(sb, uid, photoPaths) : new Map();

  const logs: LogEntry[] = [];
  const finals: FinalInspection[] = [];
  const audits: AuditItem[] = [];
  const tasks: FollowUpTask[] = [];
  const samples: SampleRecord[] = [];
  const docs: DocItem[] = [];
  const readings: ToolkitReading[] = [];
  const docTexts = new Map<string, string>();
  let settingsData: Record<string, unknown> = {};

  for (const r of rows) {
    const d = r.data ?? {};
    if (r.col.startsWith('logs/') && r.col.endsWith('/items')) {
      logs.push({
        id: r.id,
        date: String(d.date || today()),
        customer: String(d.customer || ''),
        type: (String(d.type || 'Chuyền/Inline') as LogEntry['type']),
        result: (String(d.result || '') as LogEntry['result']),
        style: String(d.style || ''),
        po: String(d.po || ''),
        line: String(d.line || ''),
        factory: String(d.factory || ''),
        text: String(d.text || ''),
        note: String(d.note || ''),
        defects: Array.isArray(d.defects) ? (d.defects as LogEntry['defects']) : [],
        sampleChecked: typeof d.sampleChecked === 'number' ? d.sampleChecked : undefined,
        photos: normalizePhotos(d.photos, urlMap),
        capaOwner: typeof d.capaOwner === 'string' ? d.capaOwner : undefined,
        capaDue: typeof d.capaDue === 'string' ? d.capaDue : undefined,
        capaAction: typeof d.capaAction === 'string' ? d.capaAction : undefined,
        sourceFinalId: typeof d.sourceFinalId === 'string' ? d.sourceFinalId : undefined,
        seq: typeof d.seq === 'number' ? d.seq : undefined,
        createdAt: typeof d.createdAt === 'number' ? d.createdAt : Number(d.seq) || Date.now(),
      });
    } else if (r.col === 'finals') {
      // Preserve cloud.js `gop` marker (hidden superseded plan rows)
      if (d.gop) continue;
      finals.push({
        id: r.id,
        date: String(d.date || today()),
        customer: String(d.customer || ''),
        brand: String(d.brand || ''),
        style: String(d.style || ''),
        po: String(d.po || ''),
        qty: parseNumQty(d.qty),
        colors: String(d.colors || ''),
        factory: String(d.factory || ''),
        status: (String(d.status || 'Chờ kiểm') as FinalInspection['status']),
        insp:
          d.insp === 'QA' || d.insp === 'Khách'
            ? d.insp
            : /(^|; )QA kiểm/.test(String(d.note || ''))
            ? 'QA'
            : '',
        attempt: typeof d.attempt === 'number' ? d.attempt : 1,
        src: d.src === 'bc' || d.src === 'tay' || d.src === 'plan' ? d.src : undefined,
        reportMonth:
          typeof d.reportMonth === 'string'
            ? d.reportMonth
            : r.id.startsWith('bc-')
            ? r.id.slice(3, 10)
            : undefined,
        note: String(d.note || ''),
        memo: String(d.memo || ''),
        why: typeof d.why === 'string' ? d.why : undefined,
        sampleQty: typeof d.sampleQty === 'number' ? d.sampleQty : undefined,
        criticalCount: typeof d.criticalCount === 'number' ? d.criticalCount : undefined,
        majorCount: typeof d.majorCount === 'number' ? d.majorCount : undefined,
        minorCount: typeof d.minorCount === 'number' ? d.minorCount : undefined,
        checklist: d.checklist as FinalInspection['checklist'],
        rescheduleHistory: Array.isArray(d.rescheduleHistory)
          ? (d.rescheduleHistory as FinalInspection['rescheduleHistory'])
          : undefined,
        gop: typeof d.gop === 'string' ? d.gop : undefined,
        createdAt: typeof d.createdAt === 'number' ? d.createdAt : Date.now(),
      });
    } else if (r.col === 'audits') {
      audits.push({
        id: r.id,
        date: String(d.date || today()),
        customer: String(d.customer || ''),
        factory: String(d.factory || ''),
        content: String(d.content || ''),
        docq: String(d.docq || ''),
        result: (String(d.result || '') as AuditItem['result']),
        note: String(d.note || ''),
      });
    } else if (r.col === 'tasks') {
      tasks.push({
        id: r.id,
        customer: String(d.customer || ''),
        style: typeof d.style === 'string' ? d.style : undefined,
        text: String(d.text || ''),
        due: String(d.due || ''),
        done: Boolean(d.done),
        createdAt: typeof d.createdAt === 'number' ? d.createdAt : Date.now(),
      });
    } else if (r.col === 'samples') {
      samples.push({
        id: r.id,
        date: String(d.date || today()),
        customer: String(d.customer || ''),
        brand: String(d.brand || ''),
        style: String(d.style || ''),
        color: String(d.color || ''),
        type: String(d.type || 'PP'),
        size: String(d.size || ''),
        qty: parseNumQty(d.qty),
        result: (String(d.result || '') as SampleRecord['result']),
        defect: String(d.defect || ''),
        fit: String(d.fit || ''),
        pack: String(d.pack || ''),
        note: String(d.note || ''),
        riskAlert: Boolean(d.riskAlert),
        photos: normalizePhotos(d.photos, urlMap),
        seq: typeof d.seq === 'number' ? d.seq : undefined,
        createdAt: typeof d.createdAt === 'number' ? d.createdAt : Number(d.seq) || Date.now(),
      });
    } else if (r.col === 'docs') {
      const ext = String(d.ext || '');
      const name = String(d.name || r.id);
      const folder = String(d.folder || '');
      const rawKind = d.kind === 'bm' || d.kind === 'qt' ? d.kind : '';
      const inferredKind: DocItem['kind'] =
        rawKind ||
        (/(^|[^A-Z])BM[ _.\-]*\d|BIEU ?MAU/.test(plain(`${name} ${folder}`)) ? 'bm' : 'qt');
      docs.push({
        id: r.id,
        name,
        folder: folder || 'Tài liệu chung',
        kind: inferredKind,
        ext,
        size: parseNumQty(d.size),
        tags: String(d.tags || ''),
        summary: '',
        added: String(d.added || today()),
        hasFile: true,
        hasText: Boolean(d.hasText),
        remoteFilePath: `docs/${r.id}.${ext}`,
      });
    } else if (r.col === 'doctext') {
      if (typeof d.text === 'string') docTexts.set(r.id, d.text);
    } else if (r.col === 'readings') {
      readings.push({
        id: r.id,
        date: String(d.date || today()),
        kind: (String(d.kind || 'Độ ẩm') as ToolkitReading['kind']),
        customer: String(d.customer || ''),
        style: String(d.style || ''),
        value: String(d.value || ''),
        status: (String(d.status || 'Đạt') as ToolkitReading['status']),
        note: String(d.note || ''),
      });
    } else if (r.col === 'settings' && r.id === 'main') {
      settingsData = d;
    }
  }

  return {
    db: {
      logs: logs.sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt - a.createdAt)),
      finals: finals.sort((a, b) => b.date.localeCompare(a.date)),
      audits: audits.sort((a, b) => b.date.localeCompare(a.date)),
      tasks,
      samples: samples.sort((a, b) => b.date.localeCompare(a.date)),
      docs: docs.sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true })),
      readings: readings.sort((a, b) => b.date.localeCompare(a.date)),
      settings: {
        ...DEFAULT_SETTINGS,
        warnDays:
          typeof settingsData.warnDays === 'number'
            ? settingsData.warnDays
            : DEFAULT_SETTINGS.warnDays,
        qaName:
          typeof settingsData.qaName === 'string'
            ? settingsData.qaName
            : DEFAULT_SETTINGS.qaName,
        defaultCustomer:
          typeof settingsData.defaultCustomer === 'string'
            ? settingsData.defaultCustomer
            : '',
        defaultFactory:
          typeof settingsData.defaultFactory === 'string'
            ? settingsData.defaultFactory
            : '',
        aqlProfiles: Array.isArray(settingsData.aqlProfiles)
          ? (settingsData.aqlProfiles as AppDatabase['settings']['aqlProfiles'])
          : DEFAULT_SETTINGS.aqlProfiles,
      },
      isDemoSeeded: false,
      lastSavedAt: new Date().toISOString(),
    },
    docTexts,
  };
}

/* ---------- Serialization helpers matching cloud.js schema ---------- */
export async function serializePhotosForRemote(
  sb: SupabaseClient,
  uid: string,
  photos: PhotoItem[]
): Promise<{ remotePaths: string[]; updatedPhotos: PhotoItem[] }> {
  const remotePaths: string[] = [];
  const updatedPhotos: PhotoItem[] = [];
  for (const p of photos) {
    if (p.remotePath && !p.dataUrl.startsWith('data:')) {
      remotePaths.push(p.remotePath);
      updatedPhotos.push(p);
    } else if (p.dataUrl.startsWith('data:image/')) {
      const path = `/_blob/${genId('img')}.jpg`;
      const blob = await dataUrlToBlob(p.dataUrl);
      await uploadRemoteFile(sb, uid, path, blob);
      remotePaths.push(path);
      updatedPhotos.push({ ...p, remotePath: path });
    } else if (p.remotePath) {
      remotePaths.push(p.remotePath);
      updatedPhotos.push(p);
    }
  }
  return { remotePaths, updatedPhotos };
}

export function serializeLog(entry: LogEntry, remotePhotoPaths: string[]): Record<string, unknown> {
  return {
    date: entry.date,
    customer: entry.customer,
    type: entry.type,
    result: entry.result,
    style: entry.style,
    po: entry.po,
    line: entry.line,
    factory: entry.factory,
    text: entry.text,
    note: entry.note,
    defects: entry.defects,
    sampleChecked: entry.sampleChecked,
    photos: remotePhotoPaths,
    capaOwner: entry.capaOwner,
    capaDue: entry.capaDue,
    capaAction: entry.capaAction,
    sourceFinalId: entry.sourceFinalId,
    seq: entry.seq || entry.createdAt || Date.now(),
    createdAt: entry.createdAt,
  };
}

export function serializeFinal(f: FinalInspection): Record<string, unknown> {
  return {
    date: f.date,
    customer: f.customer,
    brand: f.brand,
    style: f.style,
    po: f.po,
    qty: String(f.qty || ''),
    colors: f.colors,
    factory: f.factory,
    status: f.status,
    insp: f.insp,
    attempt: f.attempt || 1,
    src: f.src,
    reportMonth: f.reportMonth,
    note: f.note,
    memo: f.memo,
    why: f.why,
    sampleQty: f.sampleQty,
    criticalCount: f.criticalCount,
    majorCount: f.majorCount,
    minorCount: f.minorCount,
    checklist: f.checklist,
    rescheduleHistory: f.rescheduleHistory,
    createdAt: f.createdAt,
  };
}

export function serializeSample(
  s: SampleRecord,
  remotePhotoPaths: string[]
): Record<string, unknown> {
  return {
    date: s.date,
    customer: s.customer,
    brand: s.brand,
    style: s.style,
    color: s.color,
    type: s.type,
    size: s.size,
    qty: s.qty,
    result: s.result,
    defect: s.defect,
    fit: s.fit,
    pack: s.pack,
    note: s.note,
    riskAlert: s.riskAlert,
    photos: remotePhotoPaths,
    seq: s.seq || s.createdAt || Date.now(),
    createdAt: s.createdAt,
  };
}

export async function remoteUpsertDoc(
  sb: SupabaseClient,
  uid: string,
  col: string,
  id: string,
  data: Record<string, unknown>
) {
  try {
    const cleanData = JSON.parse(JSON.stringify(data));
    const { error } = await sb.from(TABLE).upsert({
      owner: uid,
      col,
      id,
      data: cleanData,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
    return true;
  } catch {
    enqueueSyncOp({ op: 'upsert', col, docId: id, data });
    return false;
  }
}

export async function remoteDeleteDoc(
  sb: SupabaseClient,
  col: string,
  id: string
) {
  try {
    const { error } = await sb.from(TABLE).delete().eq('col', col).eq('id', id);
    if (error) throw error;
    return true;
  } catch {
    enqueueSyncOp({ op: 'delete', col, docId: id });
    return false;
  }
}

export async function remoteBatchUpsertDocs(
  sb: SupabaseClient,
  uid: string,
  items: Array<{ col: string; id: string; data: Record<string, unknown> }>
): Promise<boolean> {
  if (items.length === 0) return true;
  try {
    const nowIso = new Date().toISOString();
    for (let i = 0; i < items.length; i += 200) {
      const chunk = items.slice(i, i + 200).map((it) => ({
        owner: uid,
        col: it.col,
        id: it.id,
        data: JSON.parse(JSON.stringify(it.data)),
        updated_at: nowIso,
      }));
      const { error } = await sb.from(TABLE).upsert(chunk);
      if (error) throw error;
    }
    return true;
  } catch {
    items.forEach((it) => enqueueSyncOp({ op: 'upsert', col: it.col, docId: it.id, data: it.data }));
    return false;
  }
}

/* ---------- 100% cloud.js-compatible .ZIP Backup / Restore / Photo Cleanup ---------- */
const dayOfRow = (r: RawQaRow) =>
  r.col.startsWith('logs/')
    ? r.col.slice(5, 12)
    : r.col === 'finals' || r.col === 'samples'
    ? String(r.data.date || '')
    : null;

const inScope = (r: RawQaRow, scope: string) => {
  const d = dayOfRow(r);
  return !scope || d === null || d.startsWith(scope);
};

const photosOfRows = (rows: RawQaRow[]) => [
  ...new Set(
    rows.flatMap((r) => {
      const ph = r.data?.photos;
      if (!Array.isArray(ph)) return [];
      return ph
        .map((p) => (typeof p === 'string' ? p : (p as PhotoItem)?.remotePath || ''))
        .filter((p) => /^(img\/|\/_blob\/)/.test(p));
    })
  ),
];

export const scopeLabel = (s: string) =>
  !s ? 'Toàn bộ' : s.length === 4 ? `Năm ${s}` : `Tháng ${s.slice(5)}/${s.slice(0, 4)}`;

export async function createZipBackup(
  sb: SupabaseClient,
  uid: string,
  scope: string,
  onProgress: (msg: string) => void
): Promise<{ pics: string[]; rowCount: number }> {
  onProgress('Đang tải dữ liệu từ Supabase…');
  const rows = (await fetchAllQaRows(sb)).filter((r) => inScope(r, scope));
  const zip = new JSZip();
  zip.file('data.json', JSON.stringify(rows));

  const { sizes } = await getStorageUsage(sb, uid);
  const allPics = photosOfRows(rows);
  const pics = allPics.filter((p) => sizes.has(p));

  let done = 0;
  for (const p of pics) {
    const { data, error } = await sb.storage.from(BUCKET).download(storageKey(uid, p));
    if (!error && data) {
      zip.file(p.replace(/^\//, ''), data);
    }
    done++;
    onProgress(`Đang gom ảnh ${done}/${pics.length}…`);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const stamp = today();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `sao-luu-QA-${scope || 'toan-bo'}-luu-${stamp}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);

  const gone = allPics.length - pics.length;
  onProgress(
    `Đã tạo file sao lưu (${scopeLabel(scope)}): ${rows.length} bản ghi, ${pics.length} ảnh${
      gone > 0 ? `. ${gone} ảnh đã dọn trước đó.` : '.'
    }`
  );
  return { pics, rowCount: rows.length };
}

export async function importZipBackup(
  sb: SupabaseClient,
  uid: string,
  file: File,
  onProgress: (msg: string) => void
): Promise<{ inserted: number; photos: number }> {
  const zip = await JSZip.loadAsync(file);
  const entry = zip.file('data.json');
  if (!entry) throw new Error('File không đúng định dạng sao lưu QA (thiếu data.json).');
  const rows = JSON.parse(await entry.async('string')) as RawQaRow[];

  const existing = await fetchAllQaRows(sb);
  const have = new Set(existing.map((r) => `${r.col}/${r.id}`));

  const picFiles = Object.values(zip.files).filter(
    (f) => !f.dir && /^(img|_blob)\/[\w.\-]+$/.test(f.name)
  );
  let n = 0;
  for (const f of picFiles) {
    const buf = await f.async('arraybuffer');
    await uploadRemoteFile(sb, uid, f.name, new Blob([buf], { type: 'image/jpeg' }));
    onProgress(`Đang tải ảnh ${++n}/${picFiles.length}…`);
  }

  const todo = rows.filter((r) => !have.has(`${r.col}/${r.id}`));
  for (let i = 0; i < todo.length; i += 200) {
    const chunk = todo.slice(i, i + 200).map((r) => ({
      owner: uid,
      col: r.col,
      id: r.id,
      data: r.data,
      updated_at: new Date().toISOString(),
    }));
    const { error } = await sb.from(TABLE).upsert(chunk);
    if (error) throw error;
    onProgress(`Đang nạp dữ liệu ${Math.min(i + 200, todo.length)}/${todo.length}…`);
  }

  onProgress(`Hoàn tất: ${todo.length} bản ghi mới, ${picFiles.length} ảnh.`);
  return { inserted: todo.length, photos: picFiles.length };
}

export async function cleanBackedUpPhotos(
  sb: SupabaseClient,
  uid: string,
  pics: string[],
  scope: string
): Promise<number> {
  const all = await fetchAllQaRows(sb);
  const keep = new Set(
    photosOfRows(
      all.filter((r) => (r.col.startsWith('logs/') || r.col === 'samples') && !inScope(r, scope))
    )
  );
  const toDelete = pics.filter((p) => !keep.has(p));
  for (let i = 0; i < toDelete.length; i += 100) {
    const { error } = await sb.storage
      .from(BUCKET)
      .remove(toDelete.slice(i, i + 100).map((p) => storageKey(uid, p)));
    if (error) throw error;
  }
  return toDelete.length;
}

export type { Session };
