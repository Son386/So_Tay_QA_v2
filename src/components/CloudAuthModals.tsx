import React, { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Cloud, CloudOff, LogOut, RefreshCw, X, Archive, Trash2, Upload } from 'lucide-react';
import {
  STORAGE_QUOTA_BYTES,
  cleanBackedUpPhotos,
  createZipBackup,
  fetchAllQaRows,
  getSavedSupabaseConfig,
  getStorageUsage,
  importZipBackup,
  saveSupabaseConfigOverride,
  scopeLabel,
} from '../utils/supabaseSync';
import { formatBytes, today } from '../utils/format';

interface CloudLoginModalProps {
  onLoginSuccess: (url: string, key: string, email: string, pass: string) => Promise<void>;
  onClose: () => void;
}

export const CloudLoginModal: React.FC<CloudLoginModalProps> = ({
  onLoginSuccess,
  onClose,
}) => {
  const initialCfg = getSavedSupabaseConfig();
  const [url, setUrl] = useState(initialCfg.url);
  const [key, setKey] = useState(initialCfg.key);
  const [showCfg, setShowCfg] = useState(!initialCfg.url || !initialCfg.key);
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim() || !key.trim()) {
      setError('Vui lòng nhập Supabase URL và khóa publishable.');
      setShowCfg(true);
      return;
    }
    setError('');
    setBusy(true);
    try {
      saveSupabaseConfigOverride({ url: url.trim(), key: key.trim() });
      await onLoginSuccess(url.trim(), key.trim(), email.trim(), pass);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Chưa đăng nhập được.';
      setError(
        /invalid login credentials/i.test(msg)
          ? 'Sai email hoặc mật khẩu Supabase.'
          : /api key/i.test(msg)
          ? 'Khóa publishable Supabase chưa đúng.'
          : msg
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#1e3a8a] dark:text-[#8ca8f0]" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Đăng nhập đồng bộ Supabase (GitHub)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Kết nối trực tiếp tới bảng <b className="font-mono-num">qa_docs</b> và kho ảnh{' '}
            <b className="font-mono-num">qa-photos</b> trên Supabase bạn đang dùng ở GitHub. Dữ liệu
            cũ và ảnh cũ được giữ nguyên.
          </p>

          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Email tài khoản Supabase
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="truongson18990@gmail.com"
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="block text-xs text-slate-500 dark:text-slate-400">
            Mật khẩu
            <input
              type="password"
              required
              autoComplete="current-password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowCfg((v) => !v)}
            className="text-xs font-medium text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
          >
            {showCfg ? '▾ Ẩn cấu hình Supabase URL / Key' : '▸ Xem / Đổi cấu hình Supabase URL / Key'}
          </button>

          {showCfg && (
            <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-900/50">
              <label className="block text-[11px] text-slate-500">
                Supabase URL
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://xxxx.supabase.co"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block text-[11px] text-slate-500">
                Publishable / Anon Key (không dùng secret/service_role)
                <input
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder="sb_publishable_..."
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            Dùng offline
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold disabled:opacity-50"
          >
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập & đồng bộ'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------- Cloud Account, Storage Quota & ZIP Backup Manager (matches cloud.js!) ---------- */
interface CloudAccountModalProps {
  sb: SupabaseClient;
  uid: string;
  email: string;
  pendingCount: number;
  onSyncNow: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onAfterRestore: () => Promise<void>;
  onClose: () => void;
}

export const CloudAccountModal: React.FC<CloudAccountModalProps> = ({
  sb,
  uid,
  email,
  pendingCount,
  onSyncNow,
  onSignOut,
  onAfterRestore,
  onClose,
}) => {
  const [usedBytes, setUsedBytes] = useState<number>(0);
  const [scopes, setScopes] = useState<string[]>(['']);
  const [scope, setScope] = useState<string>('');
  const [savedBackup, setSavedBackup] = useState<{ scope: string; pics: string[] } | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const thisMonth = today().slice(0, 7);
  const isPastScope = (s: string) => Boolean(s) && s < thisMonth.slice(0, s.length);

  const loadQuota = async () => {
    try {
      const [rows, usage] = await Promise.all([fetchAllQaRows(sb), getStorageUsage(sb, uid)]);
      setUsedBytes(usage.usedBytes);
      const months = [
        ...new Set(
          rows
            .map((r) =>
              r.col.startsWith('logs/')
                ? r.col.slice(5, 12)
                : r.col === 'finals' || r.col === 'samples'
                ? String(r.data.date || '').slice(0, 7)
                : ''
            )
            .filter((x) => x.length === 7)
        ),
      ].sort((a, b) => b.localeCompare(a));
      const years = [...new Set(months.map((m) => m.slice(0, 4)))];
      setScopes(['', ...years, ...months]);
    } catch {
      setStatusMsg('Không tính được dung lượng kho ảnh lúc này.');
    }
  };

  useEffect(() => {
    loadQuota();
  }, []);

  const pct = Math.min(100, Math.round((usedBytes / STORAGE_QUOTA_BYTES) * 100));
  const canClean =
    !busy &&
    isPastScope(scope) &&
    savedBackup?.scope === scope &&
    savedBackup.pics.length > 0;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Tài khoản Supabase & Sao lưu .ZIP
            </h3>
            <p className="text-[11px] text-slate-500 font-mono-num">{email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Storage meter */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Dung lượng kho ảnh & tài liệu (1 GB)
              </span>
              <span className="font-mono-num text-slate-500">
                {formatBytes(usedBytes)} ({pct}%)
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  pct >= 80
                    ? 'bg-red-600'
                    : pct >= 60
                    ? 'bg-amber-500'
                    : 'bg-[#1e3a8a] dark:bg-[#8ca8f0]'
                }`}
                style={{ width: `${Math.max(2, pct)}%` }}
              />
            </div>
          </div>

          {/* Pending offline queue indicator */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              {pendingCount > 0 ? (
                <CloudOff className="w-4 h-4 text-amber-600" />
              ) : (
                <Cloud className="w-4 h-4 text-emerald-600" />
              )}
              <span>
                {pendingCount > 0
                  ? `${pendingCount} thay đổi đang chờ đẩy lên mạng`
                  : 'Đã đồng bộ đầy đủ với Supabase'}
              </span>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onSyncNow();
                  setStatusMsg('Đã đồng bộ lại dữ liệu mới nhất.');
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex items-center gap-1 font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Đồng bộ
            </button>
          </div>

          {/* Backup & Clean */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="block text-xs text-slate-500">
              Phạm vi sao lưu / dọn ảnh (chuẩn cloud.js)
              <select
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value);
                  setStatusMsg('');
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {scopes.map((s) => (
                  <option key={s || 'all'} value={s}>
                    {scopeLabel(s)}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setSavedBackup(null);
                  try {
                    const res = await createZipBackup(sb, uid, scope, setStatusMsg);
                    setSavedBackup({ scope, pics: res.pics });
                  } catch (e) {
                    setStatusMsg(`Lỗi sao lưu: ${e instanceof Error ? e.message : 'thử lại'}`);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold disabled:opacity-50"
              >
                <Archive className="w-3.5 h-3.5" /> Sao lưu .ZIP
              </button>

              <button
                type="button"
                disabled={!canClean}
                onClick={async () => {
                  if (!savedBackup) return;
                  setBusy(true);
                  try {
                    const n = await cleanBackedUpPhotos(sb, uid, savedBackup.pics, scope);
                    setSavedBackup(null);
                    await loadQuota();
                    setStatusMsg(`Đã dọn ${n} ảnh. Chữ vẫn giữ nguyên.`);
                  } catch (e) {
                    setStatusMsg(`Chưa dọn được: ${e instanceof Error ? e.message : 'thử lại'}`);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-400 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" /> Dọn ảnh đã lưu
              </button>
            </div>
            {!isPastScope(scope) && (
              <p className="text-[11px] text-slate-500">
                Chỉ dọn được ảnh của tháng hoặc năm đã qua sau khi đã sao lưu .ZIP.
              </p>
            )}

            <label className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" /> Nạp / Khôi phục file sao lưu (.zip)
              <input
                type="file"
                accept=".zip"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setBusy(true);
                  try {
                    await importZipBackup(sb, uid, file, setStatusMsg);
                    await loadQuota();
                    await onAfterRestore();
                  } catch (err) {
                    setStatusMsg(
                      `Chưa nạp được: ${err instanceof Error ? err.message : 'kiểm tra file'}`
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
          </div>

          {statusMsg && (
            <p className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg px-3 py-2">
              {statusMsg}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 hover:underline"
          >
            <LogOut className="w-3.5 h-3.5" /> Đăng xuất
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
