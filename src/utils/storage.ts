import type { AppDatabase } from '../types';
import { DEFAULT_AQL_PROFILES } from '../data/aql';

const DB_KEY = 'qa_notebook_db_v2';
const IDB_NAME = 'qa_notebook_files';
const IDB_STORE = 'files';

export const DEFAULT_SETTINGS: AppDatabase['settings'] = {
  warnDays: 7,
  defaultAqlLevel: 'II',
  defaultMajorAql: '2.5',
  defaultMinorAql: '4.0',
  defaultCustomer: '',
  defaultFactory: '',
  qaName: 'QA phụ trách',
  aqlProfiles: DEFAULT_AQL_PROFILES,
  theme: 'system',
};

export function loadDatabase(): AppDatabase | null {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    return {
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      finals: Array.isArray(parsed.finals) ? parsed.finals : [],
      audits: Array.isArray(parsed.audits) ? parsed.audits : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      samples: Array.isArray(parsed.samples) ? parsed.samples : [],
      docs: Array.isArray(parsed.docs) ? parsed.docs : [],
      readings: Array.isArray(parsed.readings) ? parsed.readings : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        aqlProfiles:
          parsed.settings?.aqlProfiles?.length
            ? parsed.settings.aqlProfiles
            : DEFAULT_AQL_PROFILES,
      },
      isDemoSeeded: parsed.isDemoSeeded,
      lastSavedAt: parsed.lastSavedAt,
    };
  } catch {
    return null;
  }
}

export function saveDatabase(db: AppDatabase): { ok: boolean; error?: string } {
  try {
    const payload: AppDatabase = {
      ...db,
      lastSavedAt: new Date().toISOString(),
    };
    localStorage.setItem(DB_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof DOMException && err.name === 'QuotaExceededError'
        ? 'Bộ nhớ trình duyệt gần đầy. Hãy xuất bản sao lưu JSON và xóa bớt ảnh/mục cũ.'
        : 'Chưa lưu được vào bộ nhớ máy.';
    return { ok: false, error: msg };
  }
}

export function exportBackupJson(db: AppDatabase) {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `sotay-qa-backup-${stamp}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readBackupJson(file: File): Promise<AppDatabase> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<AppDatabase>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('File sao lưu không hợp lệ.');
  }
  return {
    logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    finals: Array.isArray(parsed.finals) ? parsed.finals : [],
    audits: Array.isArray(parsed.audits) ? parsed.audits : [],
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    samples: Array.isArray(parsed.samples) ? parsed.samples : [],
    docs: Array.isArray(parsed.docs) ? parsed.docs : [],
    readings: Array.isArray(parsed.readings) ? parsed.readings : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings ?? {}),
      aqlProfiles:
        parsed.settings?.aqlProfiles?.length
          ? parsed.settings.aqlProfiles
          : DEFAULT_AQL_PROFILES,
    },
    isDemoSeeded: false,
    lastSavedAt: new Date().toISOString(),
  };
}

/** Compress uploaded/captured photo into compact JPEG Data URL (max 1024px) */
export function compressImage(file: File, maxDim = 1024, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Không đọc được file ảnh.'));
    };
    img.src = url;
  });
}

/* ---------- IndexedDB for uploaded documents (PDF / Word / Excel / images) ---------- */
function openFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putDocBlob(id: string, blob: Blob): Promise<void> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getDocBlob(id: string): Promise<Blob | null> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(id);
    req.onsuccess = () => resolve((req.result as Blob) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteDocBlob(id: string): Promise<void> {
  const db = await openFilesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
