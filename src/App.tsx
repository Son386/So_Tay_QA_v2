import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ClipboardList,
  CheckSquare,
  Scissors,
  BarChart3,
  FolderOpen,
  Search,
  Calculator,
  Settings,
  Sun,
  Moon,
  Plus,
  Upload,
  Download,
  Copy,
  Undo2,
  X,
  Cloud,
  CloudOff,
} from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AppDatabase,
  AuditItem,
  CustomerAqlProfile,
  DocItem,
  FinalInspection,
  FinalStatus,
  FollowUpTask,
  LogEntry,
  LogType,
  SampleRecord,
  TabKey,
  ToolkitReading,
} from './types';
import { DEFAULT_CUSTOMERS, LOG_TYPES, SAMPLE_TYPES } from './data/defects';
import {
  addDays,
  daysFromToday,
  dm,
  dmy,
  genId,
  getAuditDueMeta,
  getDueMeta,
  isFinalOpen,
  isFinalScheduled,
  plain,
  today,
  weekLabel,
  weekdayShort,
} from './utils/format';
import {
  DEFAULT_SETTINGS,
  exportBackupJson,
  loadDatabase,
  readBackupJson,
  saveDatabase,
} from './utils/storage';
import {
  exportFinalsXlsx,
  exportSamplesXlsx,
  importGenericPlanExcel,
  importSamplesExcel,
} from './utils/excel';
import { buildDemoDatabase } from './data/seed';
import { AuditCard, FinalCard, LogCard, SampleCard } from './components/Cards';
import { LogEditorModal } from './components/LogEditorModal';
import {
  ConfirmFinalModal,
  FinalEditorModal,
  RescheduleModal,
} from './components/FinalModals';
import {
  AuditEditorModal,
  SampleEditorModal,
  SettingsBackupModal,
  TaskEditorModal,
} from './components/SampleAuditTaskModals';
import { AqlToolkitModal } from './components/AqlToolkitModal';
import { CapaReportModal } from './components/CapaReportModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { DocsView } from './components/DocsView';
import { ReportsView } from './components/ReportsView';
import { CloudAccountModal, CloudLoginModal } from './components/CloudAuthModals';
import { MonthPicker } from './components/MonthPicker';
import {
  createQaSupabase,
  flushSyncQueue,
  getRemoteDocSignedUrl,
  loadDatabaseFromSupabase,
  loadSyncQueue,
  remoteBatchUpsertDocs,
  remoteDeleteDoc,
  remoteUpsertDoc,
  removeRemoteFile,
  serializeFinal,
  serializeLog,
  serializePhotosForRemote,
  serializeSample,
  uploadRemoteFile,
} from './utils/supabaseSync';

interface ToastState {
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

export default function App() {
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase() ?? buildDemoDatabase());
  const [tab, setTab] = useState<TabKey>('today');
  const [isDark, setIsDark] = useState<boolean>(() =>
    document.documentElement.classList.contains('dark')
  );

  // Selected day on measuring tape (optional filter indicator)
  const [selectedTapeDay, setSelectedTapeDay] = useState<string>('');

  // Filters
  const [logMonth, setLogMonth] = useState<string>(today().slice(0, 7));
  const [logCust, setLogCust] = useState<string>('');
  const [logType, setLogType] = useState<string>('');
  const [logQuery, setLogQuery] = useState<string>('');

  const [finalView, setFinalView] = useState<
    'next' | 'miss' | 'fail' | 'reinsp' | 'qa' | 'done' | 'all'
  >('next');
  const [finalCust, setFinalCust] = useState<string>('');
  const [finalQuery, setFinalQuery] = useState<string>('');

  const [sampleMode, setSampleMode] = useState<'day' | 'month' | 'year'>('month');
  const [sampleDay, setSampleDay] = useState<string>(today());
  const [sampleMonth, setSampleMonth] = useState<string>(today().slice(0, 7));
  const [sampleYear, setSampleYear] = useState<string>(today().slice(0, 4));
  const [sampleCust, setSampleCust] = useState<string>('');

  const [docsInitQuery, setDocsInitQuery] = useState<string>('');

  // Last context memory for one-handed rapid logging
  const [lastLogContext, setLastLogContext] = useState<Partial<LogEntry>>({});
  const [lastSampleContext, setLastSampleContext] = useState<Partial<SampleRecord>>({});

  // Modals
  const [logModal, setLogModal] = useState<{ open: boolean; item?: Partial<LogEntry> }>({
    open: false,
  });
  const [finalModal, setFinalModal] = useState<{
    open: boolean;
    item?: Partial<FinalInspection>;
  }>({ open: false });
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    item?: FinalInspection;
    suggested?: FinalStatus;
  }>({ open: false });
  const [reschedModal, setReschedModal] = useState<{ open: boolean; item?: FinalInspection }>({
    open: false,
  });
  const [sampleModal, setSampleModal] = useState<{
    open: boolean;
    item?: Partial<SampleRecord>;
  }>({ open: false });
  const [auditModal, setAuditModal] = useState<{ open: boolean; item?: Partial<AuditItem> }>({
    open: false,
  });
  const [taskModal, setTaskModal] = useState<{ open: boolean; item?: Partial<FollowUpTask> }>({
    open: false,
  });
  const [aqlModal, setAqlModal] = useState<{
    open: boolean;
    qty?: number;
    customer?: string;
  }>({ open: false });
  const [capaLog, setCapaLog] = useState<LogEntry | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<{ url: string; label: string } | null>(null);

  // Supabase cloud sync state (optional — works seamlessly offline too)
  const [sbClient, setSbClient] = useState<SupabaseClient | null>(null);
  const [sessionUser, setSessionUser] = useState<{ id: string; email: string } | null>(null);
  const [docTexts, setDocTexts] = useState<Map<string, string>>(() => new Map());
  const [cloudLoginOpen, setCloudLoginOpen] = useState(false);
  const [cloudAccountOpen, setCloudAccountOpen] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => loadSyncQueue().length);
  const [syncingCloud, setSyncingCloud] = useState(false);

  // Toast with optional Undo
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (message: string, opts?: { undoLabel?: string; onUndo?: () => void }) => {
    setToast({ message, undoLabel: opts?.undoLabel, onUndo: opts?.onUndo });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), opts?.onUndo ? 5500 : 3200);
  };

  // Persist DB to localStorage (offline-safe)
  useEffect(() => {
    const res = saveDatabase(db);
    if (!res.ok && res.error) {
      showToast(res.error);
    }
  }, [db]);

  // Auto-restore existing Supabase session if configured
  const pullFromCloud = async (sb: SupabaseClient, uid: string) => {
    setSyncingCloud(true);
    try {
      await flushSyncQueue(sb, uid);
      setPendingSyncCount(loadSyncQueue().length);
      const { db: remoteDb, docTexts: remoteTexts } = await loadDatabaseFromSupabase(sb, uid);
      setDb(remoteDb);
      setDocTexts(remoteTexts);
    } finally {
      setSyncingCloud(false);
    }
  };

  useEffect(() => {
    const sb = createQaSupabase();
    if (!sb) return;
    setSbClient(sb);
    sb.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        const u = { id: data.session.user.id, email: data.session.user.email || '' };
        setSessionUser(u);
        pullFromCloud(sb, u.id).catch(() => {
          showToast('Đang mở bản lưu cục bộ (chưa kết nối được Supabase).');
        });
      }
    });
  }, []);

  // Flush offline queue automatically when back online + Realtime sync
  useEffect(() => {
    if (!sbClient || !sessionUser) return;
    const onOnline = () => {
      pullFromCloud(sbClient, sessionUser.id)
        .then(() => showToast('Đã có mạng trở lại và đồng bộ xong Supabase.'))
        .catch(() => {});
    };
    window.addEventListener('online', onOnline);

    const ch = sbClient
      .channel('qa_live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'qa_docs' }, () => {
        pullFromCloud(sbClient, sessionUser.id).catch(() => {});
      })
      .subscribe();

    return () => {
      window.removeEventListener('online', onOnline);
      sbClient.removeChannel(ch);
    };
  }, [sbClient, sessionUser]);

  // Apply default customer filter from shift settings on first mount
  useEffect(() => {
    if (db.settings.defaultCustomer) {
      setLogCust(db.settings.defaultCustomer);
      setFinalCust(db.settings.defaultCustomer);
      setSampleCust(db.settings.defaultCustomer);
    }
  }, []);

  // Global Cmd/Ctrl + K search shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setZoomPhoto(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    if (next) {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
      localStorage.setItem('qa_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
      localStorage.setItem('qa_theme', 'light');
    }
  };

  const customers = useMemo(
    () =>
      [
        ...new Set([
          ...DEFAULT_CUSTOMERS,
          ...db.logs.map((x) => x.customer),
          ...db.finals.map((x) => x.customer),
          ...db.samples.map((x) => x.customer),
          ...db.audits.map((x) => x.customer),
          ...db.tasks.map((x) => x.customer),
        ].filter(Boolean)),
      ].sort((a, b) => a.localeCompare(b, 'vi')),
    [db]
  );

  const knownStyles = useMemo(
    () => [...new Set([...db.finals.map((f) => f.style), ...db.samples.map((s) => s.style)].filter(Boolean))].sort(),
    [db.finals, db.samples]
  );

  const knownPos = useMemo(
    () => [...new Set(db.finals.map((f) => f.po).filter(Boolean))].sort(),
    [db.finals]
  );

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Đã sao chép, sẵn sàng dán vào Zalo hoặc email.');
    } catch {
      showToast('Không tự sao chép được trên trình duyệt này.');
    }
  };

  /* ---------- Mutations with Synced Final ↔ Log, Supabase Sync & Undo ---------- */
  const syncDocRemote = async (col: string, id: string, data: Record<string, unknown>) => {
    if (!sbClient || !sessionUser) return;
    await remoteUpsertDoc(sbClient, sessionUser.id, col, id, data);
    setPendingSyncCount(loadSyncQueue().length);
  };

  const deleteDocRemote = async (col: string, id: string) => {
    if (!sbClient || !sessionUser) return;
    await remoteDeleteDoc(sbClient, col, id);
    setPendingSyncCount(loadSyncQueue().length);
  };

  const syncBatchRemote = async (
    items: Array<{ col: string; id: string; data: Record<string, unknown> }>
  ) => {
    if (!sbClient || !sessionUser || items.length === 0) return;
    await remoteBatchUpsertDocs(sbClient, sessionUser.id, items);
    setPendingSyncCount(loadSyncQueue().length);
  };

  const handleSaveLog = (
    entry: LogEntry,
    opts: { addFollowUp: boolean; followDue: string; keepContext: boolean }
  ) => {
    const oldEntry = db.logs.find((x) => x.id === entry.id);
    const createdTask: FollowUpTask | null = opts.addFollowUp
      ? {
          id: genId('tk'),
          customer: entry.customer,
          style: entry.style || undefined,
          text: entry.text,
          due: opts.followDue,
          done: false,
          createdAt: Date.now(),
        }
      : null;

    setDb((prev) => {
      const exists = prev.logs.some((x) => x.id === entry.id);
      const nextLogs = exists
        ? prev.logs.map((x) => (x.id === entry.id ? entry : x))
        : [entry, ...prev.logs];
      const nextTasks = createdTask ? [createdTask, ...prev.tasks] : prev.tasks;
      return { ...prev, logs: nextLogs, tasks: nextTasks };
    });

    if (sbClient && sessionUser) {
      (async () => {
        try {
          const { remotePaths, updatedPhotos } = await serializePhotosForRemote(
            sbClient,
            sessionUser.id,
            entry.photos
          );
          const col = `logs/${entry.date.slice(0, 7)}/items`;
          await syncDocRemote(col, entry.id, serializeLog(entry, remotePaths));
          if (oldEntry && oldEntry.date.slice(0, 7) !== entry.date.slice(0, 7)) {
            await deleteDocRemote(`logs/${oldEntry.date.slice(0, 7)}/items`, oldEntry.id);
          }
          if (createdTask) {
            await syncDocRemote('tasks', createdTask.id, { ...createdTask });
          }
          setDb((prev) => ({
            ...prev,
            logs: prev.logs.map((l) => (l.id === entry.id ? { ...l, photos: updatedPhotos } : l)),
          }));
        } catch {
          setPendingSyncCount(loadSyncQueue().length);
        }
      })();
    }

    if (opts.keepContext) {
      const ctx = {
        date: entry.date,
        customer: entry.customer,
        type: entry.type,
        style: entry.style,
        po: entry.po,
        factory: entry.factory,
        line: entry.line,
      };
      setLastLogContext(ctx);
      setLogModal({ open: true, item: ctx });
      showToast('Đã lưu. Giữ bối cảnh để ghi tiếp lỗi cùng chuyền.');
    } else {
      setLogModal({ open: false });
      showToast(sessionUser ? 'Đã lưu & đồng bộ Supabase.' : 'Đã lưu ghi chép.');
    }
  };

  const handleDeleteLog = (id: string) => {
    const removed = db.logs.find((l) => l.id === id);
    if (!removed) return;
    setDb((prev) => ({ ...prev, logs: prev.logs.filter((l) => l.id !== id) }));
    deleteDocRemote(`logs/${removed.date.slice(0, 7)}/items`, id);
    setLogModal({ open: false });
    showToast('Đã xóa ghi chép.', {
      undoLabel: 'Hoàn tác',
      onUndo: () => {
        setDb((prev) => ({ ...prev, logs: [removed, ...prev.logs] }));
        syncDocRemote(
          `logs/${removed.date.slice(0, 7)}/items`,
          removed.id,
          serializeLog(
            removed,
            removed.photos.map((p) => p.remotePath || '').filter(Boolean)
          )
        );
      },
    });
  };

  const handleSaveFinal = (item: FinalInspection) => {
    const existingLog = db.logs.find((l) => l.sourceFinalId === item.id);
    const syncedLog: LogEntry | null = existingLog
      ? {
          ...existingLog,
          date: item.date,
          customer: item.customer,
          style: item.style,
          po: item.po,
          factory: item.factory,
          result:
            item.status === 'Đạt'
              ? 'Đạt'
              : item.status === 'Không đạt'
              ? 'Không đạt'
              : item.status === 'Pass w/ comment'
              ? 'Pass w/ comment'
              : item.status === 'Hold'
              ? 'Hold'
              : existingLog.result,
        }
      : null;

    setDb((prev) => {
      const exists = prev.finals.some((f) => f.id === item.id);
      const nextFinals = exists
        ? prev.finals.map((f) => (f.id === item.id ? item : f))
        : [item, ...prev.finals];
      const nextLogs = syncedLog
        ? prev.logs.map((l) => (l.id === syncedLog.id ? syncedLog : l))
        : prev.logs;
      return { ...prev, finals: nextFinals, logs: nextLogs };
    });
    syncDocRemote('finals', item.id, serializeFinal(item));
    if (syncedLog && existingLog) {
      syncDocRemote(
        `logs/${syncedLog.date.slice(0, 7)}/items`,
        syncedLog.id,
        serializeLog(syncedLog, syncedLog.photos.map((p) => p.remotePath || '').filter(Boolean))
      );
      if (existingLog.date.slice(0, 7) !== syncedLog.date.slice(0, 7)) {
        deleteDocRemote(`logs/${existingLog.date.slice(0, 7)}/items`, existingLog.id);
      }
    }
    setFinalModal({ open: false });
    showToast('Đã lưu lịch kiểm Final.');
  };

  const handleDeleteFinal = (id: string) => {
    const removedFinal = db.finals.find((f) => f.id === id);
    const removedLogs = db.logs.filter((l) => l.sourceFinalId === id);
    if (!removedFinal) return;
    setDb((prev) => ({
      ...prev,
      finals: prev.finals.filter((f) => f.id !== id),
      logs: prev.logs.filter((l) => l.sourceFinalId !== id),
    }));
    deleteDocRemote('finals', id);
    removedLogs.forEach((l) => deleteDocRemote(`logs/${l.date.slice(0, 7)}/items`, l.id));
    setFinalModal({ open: false });
    showToast('Đã xóa lịch Final (và đồng bộ Nhật ký).', {
      undoLabel: 'Hoàn tác',
      onUndo: () => {
        setDb((prev) => ({
          ...prev,
          finals: [removedFinal, ...prev.finals],
          logs: [...removedLogs, ...prev.logs],
        }));
        syncDocRemote('finals', removedFinal.id, serializeFinal(removedFinal));
      },
    });
  };

  const handleConfirmFinal = (updated: FinalInspection) => {
    const summaryLine = [
      `Final ${updated.style || updated.customer}`,
      updated.attempt >= 2 ? `(Kiểm lại L${updated.attempt})` : '',
      updated.po ? `PO ${updated.po}` : '',
      updated.qty ? `SL ${updated.qty}` : '',
      updated.status.toUpperCase(),
      updated.sampleQty
        ? `| C:${updated.criticalCount ?? 0} M:${updated.majorCount ?? 0} m:${updated.minorCount ?? 0}`
        : '',
      updated.why ? `| ${updated.why}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const mappedResult: LogEntry['result'] =
      updated.status === 'Đạt'
        ? 'Đạt'
        : updated.status === 'Không đạt'
        ? 'Không đạt'
        : updated.status === 'Pass w/ comment'
        ? 'Pass w/ comment'
        : updated.status === 'Hold'
        ? 'Hold'
        : 'Đang xử lý';

    const existing = db.logs.find((l) => l.sourceFinalId === updated.id);
    const linkedLog: LogEntry = existing
      ? {
          ...existing,
          date: updated.date,
          customer: updated.customer,
          style: updated.style,
          po: updated.po,
          factory: updated.factory,
          result: mappedResult,
          sampleChecked: updated.sampleQty,
          text: summaryLine,
        }
      : {
          id: `f-${updated.id}`,
          date: updated.date,
          customer: updated.customer,
          type: 'Final',
          result: mappedResult,
          style: updated.style,
          po: updated.po,
          factory: updated.factory,
          line: '',
          sampleChecked: updated.sampleQty,
          text: summaryLine,
          note: updated.note,
          defects: [],
          photos: [],
          sourceFinalId: updated.id,
          createdAt: Date.now(),
        };

    setDb((prev) => ({
      ...prev,
      finals: prev.finals.map((f) => (f.id === updated.id ? updated : f)),
      logs: existing
        ? prev.logs.map((l) => (l.id === existing.id ? linkedLog : l))
        : [linkedLog, ...prev.logs],
    }));

    syncDocRemote('finals', updated.id, serializeFinal(updated));
    syncDocRemote(
      `logs/${linkedLog.date.slice(0, 7)}/items`,
      linkedLog.id,
      serializeLog(linkedLog, linkedLog.photos.map((p) => p.remotePath || '').filter(Boolean))
    );
    if (existing && existing.date.slice(0, 7) !== linkedLog.date.slice(0, 7)) {
      deleteDocRemote(`logs/${existing.date.slice(0, 7)}/items`, existing.id);
    }

    setConfirmModal({ open: false });
    showToast(`Đã ghi kết quả "${updated.status}" và đồng bộ Nhật ký.`);
  };

  const handleRescheduleFinal = (updated: FinalInspection) => {
    setDb((prev) => ({
      ...prev,
      finals: prev.finals.map((f) => (f.id === updated.id ? updated : f)),
    }));
    syncDocRemote('finals', updated.id, serializeFinal(updated));
    setReschedModal({ open: false });
    showToast(`Đã dời lịch sang ${dmy(updated.date)}.`);
  };

  const handleSaveSample = (s: SampleRecord, addMore: boolean) => {
    setDb((prev) => {
      const exists = prev.samples.some((x) => x.id === s.id);
      return {
        ...prev,
        samples: exists ? prev.samples.map((x) => (x.id === s.id ? s : x)) : [s, ...prev.samples],
      };
    });
    if (sbClient && sessionUser) {
      (async () => {
        try {
          const { remotePaths, updatedPhotos } = await serializePhotosForRemote(
            sbClient,
            sessionUser.id,
            s.photos
          );
          await syncDocRemote('samples', s.id, serializeSample(s, remotePaths));
          setDb((prev) => ({
            ...prev,
            samples: prev.samples.map((x) => (x.id === s.id ? { ...x, photos: updatedPhotos } : x)),
          }));
        } catch {
          setPendingSyncCount(loadSyncQueue().length);
        }
      })();
    }
    if (addMore) {
      const ctx = {
        date: s.date,
        customer: s.customer,
        brand: s.brand,
        style: s.style,
        color: s.color,
        type: s.type,
      };
      setLastSampleContext(ctx);
      setSampleModal({ open: true, item: ctx });
      showToast('Đã lưu mẫu. Tiếp tục nhập mẫu khác.');
    } else {
      setSampleModal({ open: false });
      showToast('Đã lưu mẫu.');
    }
  };

  const handleDeleteSample = (id: string) => {
    const removed = db.samples.find((s) => s.id === id);
    if (!removed) return;
    setDb((prev) => ({ ...prev, samples: prev.samples.filter((s) => s.id !== id) }));
    deleteDocRemote('samples', id);
    setSampleModal({ open: false });
    showToast('Đã xóa mẫu.', {
      undoLabel: 'Hoàn tác',
      onUndo: () => {
        setDb((prev) => ({ ...prev, samples: [removed, ...prev.samples] }));
        syncDocRemote(
          'samples',
          removed.id,
          serializeSample(removed, removed.photos.map((p) => p.remotePath || '').filter(Boolean))
        );
      },
    });
  };

  const handleToggleTaskDone = (task: FollowUpTask) => {
    const updated = { ...task, done: true };
    setDb((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === task.id ? updated : t)),
    }));
    syncDocRemote('tasks', task.id, { ...updated });
    showToast('Đã đánh dấu xong.', {
      undoLabel: 'Hoàn tác',
      onUndo: () => {
        setDb((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, done: false } : t)),
        }));
        syncDocRemote('tasks', task.id, { ...task, done: false });
      },
    });
  };

  const handlePrimaryFab = () => {
    if (tab === 'final') {
      setFinalModal({
        open: true,
        item: {
          customer: db.settings.defaultCustomer || '',
          factory: db.settings.defaultFactory || '',
        },
      });
    } else if (tab === 'sample') {
      setSampleModal({
        open: true,
        item: {
          date: sampleMode === 'day' ? sampleDay : today(),
          ...lastSampleContext,
          customer: lastSampleContext.customer || db.settings.defaultCustomer || '',
        },
      });
    } else {
      setLogModal({
        open: true,
        item: {
          date: today(),
          ...lastLogContext,
          customer: lastLogContext.customer || db.settings.defaultCustomer || '',
          factory: lastLogContext.factory || db.settings.defaultFactory || '',
        },
      });
    }
  };

  const handleImportPlanExcel = async (file: File) => {
    try {
      const items = await importGenericPlanExcel(file);
      if (!items.length) {
        showToast('Không thấy dòng hợp lệ (cần cột Ngày và Khách hàng).');
        return;
      }
      setDb((prev) => ({ ...prev, finals: [...items, ...prev.finals] }));
      syncBatchRemote(items.map((f) => ({ col: 'finals', id: f.id, data: serializeFinal(f) })));
      showToast(`Đã nhập ${items.length} lịch kiểm từ Excel.`);
    } catch {
      showToast('Không đọc được file Excel kế hoạch.');
    }
  };

  const handleImportSamplesExcel = async (file: File) => {
    try {
      const items = await importSamplesExcel(file);
      if (!items.length) {
        showToast('Không tìm thấy bảng mẫu có cột "mã hàng" và "loại mẫu".');
        return;
      }
      setDb((prev) => ({ ...prev, samples: [...items, ...prev.samples] }));
      syncBatchRemote(items.map((s) => ({ col: 'samples', id: s.id, data: serializeSample(s, []) })));
      showToast(`Đã nhập ${items.length} dòng mẫu từ Excel.`);
    } catch {
      showToast('Không đọc được file Excel mẫu.');
    }
  };

  /* ---------- Views ---------- */
  const renderTodayView = () => {
    const t = today();
    const warnDays = db.settings.warnDays || 7;
    const openFinals = db.finals.filter(isFinalScheduled);
    const openAudits = db.audits.filter((a) => !a.result);

    const tapeDays = Array.from({ length: 14 }, (_, i) => {
      const d = addDays(t, i);
      const count =
        openFinals.filter((f) => f.date === d).length +
        openAudits.filter((a) => a.date === d).length;
      return { date: d, count, isToday: i === 0 };
    });

    const filteredFinals = selectedTapeDay
      ? openFinals.filter((f) => f.date === selectedTapeDay)
      : openFinals;
    const filteredAudits = selectedTapeDay
      ? openAudits.filter((a) => a.date === selectedTapeDay)
      : openAudits;

    const lateFinals = db.finals.filter(
      (f) =>
        isFinalOpen(f) &&
        (f.status === 'Chưa ghi kết quả' || daysFromToday(f.date) < 0)
    );
    const lateAudits = openAudits.filter((a) => daysFromToday(a.date) < 0);

    const todayFinals = openFinals.filter((f) => f.date === t);
    const todayAudits = openAudits.filter((a) => a.date === t);

    const nextFinals = openFinals
      .filter((f) => {
        const d = daysFromToday(f.date);
        return d > 0 && d <= warnDays;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
    const nextAudits = openAudits
      .filter((a) => {
        const d = daysFromToday(a.date);
        return d > 0 && d <= warnDays;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    const openTasks = db.tasks
      .filter((x) => !x.done)
      .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));

    const todayLogs = db.logs.filter((l) => l.date === t);
    const todaySampleCount = db.samples
      .filter((s) => s.date === t)
      .reduce((acc, s) => acc + (s.qty || 0), 0);

    return (
      <div className="space-y-6">
        {/* Signature 14-day yellow measuring tape bar */}
        <section aria-label="Thước dây lịch kiểm 14 ngày" className="space-y-1.5">
          <div className="tape-bar rounded-xl overflow-x-auto flex border border-black/15 shadow-sm">
            {tapeDays.map((td) => {
              const active = selectedTapeDay === td.date;
              return (
                <button
                  key={td.date}
                  type="button"
                  onClick={() => setSelectedTapeDay(active ? '' : td.date)}
                  className={`tape-cell flex-1 min-w-[52px] border-l first:border-l-0 border-black/20 pt-3 pb-2 px-1 text-center transition-colors ${
                    active ? 'tape-cell-active' : 'hover:bg-black/5'
                  }`}
                  aria-label={`${dmy(td.date)}: ${td.count} lịch`}
                >
                  <div className="text-[11px] font-semibold opacity-80">
                    {td.isToday ? 'H.nay' : weekdayShort(td.date)}
                  </div>
                  <div className="text-lg font-bold font-mono-num leading-tight">
                    {td.date.slice(8)}
                  </div>
                  <div className="h-5 flex items-center justify-center mt-0.5">
                    {td.count > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 rounded-full text-[11px] font-bold font-mono-num bg-[#3f3000] text-[#f6d354] dark:bg-[#1a1400] dark:text-[#e0bd38]">
                        {td.count}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          {selectedTapeDay && (
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 px-1">
              <span>
                Đang lọc lịch ngày <b className="font-mono-num">{dmy(selectedTapeDay)}</b>
              </span>
              <button
                type="button"
                onClick={() => setSelectedTapeDay('')}
                className="font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
              >
                Xem lại toàn bộ
              </button>
            </div>
          )}
        </section>

        {/* Filtered Tape Day View */}
        {selectedTapeDay ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Lịch ngày {weekdayShort(selectedTapeDay)}, {dmy(selectedTapeDay)}
              </h2>
              <button
                type="button"
                onClick={() => setFinalModal({ open: true, item: { date: selectedTapeDay } })}
                className="text-xs font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
              >
                + Thêm lịch ngày này
              </button>
            </div>
            {filteredAudits.length === 0 && filteredFinals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-sm text-slate-500">
                Ngày này chưa có lịch kiểm Final hay Audit nào.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {filteredAudits.map((a) => (
                  <AuditCard
                    key={a.id}
                    item={a}
                    warnDays={warnDays}
                    onEdit={(x) => setAuditModal({ open: true, item: x })}
                    onOpenDoc={(q) => {
                      setDocsInitQuery(q);
                      setTab('docs');
                    }}
                  />
                ))}
                {filteredFinals.map((f) => (
                  <FinalCard
                    key={f.id}
                    item={f}
                    warnDays={warnDays}
                    profiles={db.settings.aqlProfiles}
                    samples={db.samples}
                    logs={db.logs}
                    onConfirm={(x, st) => setConfirmModal({ open: true, item: x, suggested: st })}
                    onReschedule={(x) => setReschedModal({ open: true, item: x })}
                    onEdit={(x) => setFinalModal({ open: true, item: x })}
                    onOpenSearch={(q) => {
                      setSearchQuery(q);
                      setSearchOpen(true);
                    }}
                    onOpenAql={(qty, cust) => setAqlModal({ open: true, qty, customer: cust })}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Main Column: Today + Upcoming + Overdue */}
            <div className="lg:col-span-2 space-y-6">
              <section className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Hôm nay, {dmy(t)}
                  </h2>
                  <span className="text-xs text-slate-500 font-mono-num">
                    {todayFinals.length + todayAudits.length} lịch · {todaySampleCount} mẫu
                  </span>
                </div>
                {todayAudits.length === 0 && todayFinals.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-sm text-slate-500">
                    Hôm nay không có lịch kiểm Final hay Audit.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {todayAudits.map((a) => (
                      <AuditCard
                        key={a.id}
                        item={a}
                        warnDays={warnDays}
                        onEdit={(x) => setAuditModal({ open: true, item: x })}
                        onOpenDoc={(q) => {
                          setDocsInitQuery(q);
                          setTab('docs');
                        }}
                      />
                    ))}
                    {todayFinals.map((f) => (
                      <FinalCard
                        key={f.id}
                        item={f}
                        warnDays={warnDays}
                        profiles={db.settings.aqlProfiles}
                        samples={db.samples}
                        logs={db.logs}
                        onConfirm={(x, st) => setConfirmModal({ open: true, item: x, suggested: st })}
                        onReschedule={(x) => setReschedModal({ open: true, item: x })}
                        onEdit={(x) => setFinalModal({ open: true, item: x })}
                        onOpenSearch={(q) => {
                          setSearchQuery(q);
                          setSearchOpen(true);
                        }}
                        onOpenAql={(qty, cust) => setAqlModal({ open: true, qty, customer: cust })}
                      />
                    ))}
                  </div>
                )}
              </section>

              {(lateFinals.length > 0 || lateAudits.length > 0) && (
                <section className="space-y-2.5">
                  <h2 className="text-base font-bold text-red-700 dark:text-red-400">
                    Đã qua ngày, chưa ghi kết quả ({lateFinals.length + lateAudits.length})
                  </h2>
                  <div className="space-y-2.5">
                    {lateAudits.map((a) => (
                      <AuditCard
                        key={a.id}
                        item={a}
                        warnDays={warnDays}
                        onEdit={(x) => setAuditModal({ open: true, item: x })}
                        onOpenDoc={(q) => {
                          setDocsInitQuery(q);
                          setTab('docs');
                        }}
                      />
                    ))}
                    {lateFinals.map((f) => (
                      <FinalCard
                        key={f.id}
                        item={f}
                        warnDays={warnDays}
                        profiles={db.settings.aqlProfiles}
                        samples={db.samples}
                        logs={db.logs}
                        onConfirm={(x, st) => setConfirmModal({ open: true, item: x, suggested: st })}
                        onReschedule={(x) => setReschedModal({ open: true, item: x })}
                        onEdit={(x) => setFinalModal({ open: true, item: x })}
                        onOpenSearch={(q) => {
                          setSearchQuery(q);
                          setSearchOpen(true);
                        }}
                        onOpenAql={(qty, cust) => setAqlModal({ open: true, qty, customer: cust })}
                      />
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-2.5">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {warnDays} ngày tới ({nextFinals.length + nextAudits.length})
                </h2>
                {nextAudits.length === 0 && nextFinals.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-sm text-slate-500">
                    Chưa có lịch trong {warnDays} ngày tới.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {nextAudits.map((a) => (
                      <AuditCard
                        key={a.id}
                        item={a}
                        warnDays={warnDays}
                        onEdit={(x) => setAuditModal({ open: true, item: x })}
                        onOpenDoc={(q) => {
                          setDocsInitQuery(q);
                          setTab('docs');
                        }}
                      />
                    ))}
                    {nextFinals.map((f) => (
                      <FinalCard
                        key={f.id}
                        item={f}
                        warnDays={warnDays}
                        profiles={db.settings.aqlProfiles}
                        samples={db.samples}
                        logs={db.logs}
                        onConfirm={(x, st) => setConfirmModal({ open: true, item: x, suggested: st })}
                        onReschedule={(x) => setReschedModal({ open: true, item: x })}
                        onEdit={(x) => setFinalModal({ open: true, item: x })}
                        onOpenSearch={(q) => {
                          setSearchQuery(q);
                          setSearchOpen(true);
                        }}
                        onOpenAql={(qty, cust) => setAqlModal({ open: true, qty, customer: cust })}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Side Column: Follow-up Tasks + Today's Logged Defects */}
            <div className="space-y-6">
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Việc cần theo dõi ({openTasks.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTaskModal({ open: true, item: {} })}
                    className="text-xs font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
                  >
                    + Thêm
                  </button>
                </div>
                {openTasks.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-xs text-slate-500">
                    Không còn việc treo.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {openTasks.map((tk) => (
                      <div
                        key={tk.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-3.5 flex items-start gap-2.5"
                      >
                        <input
                          type="checkbox"
                          checked={false}
                          onChange={() => handleToggleTaskDone(tk)}
                          aria-label="Đánh dấu hoàn thành"
                          className="mt-1 w-4 h-4 rounded accent-[#1e3a8a]"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {tk.customer || 'Chung'}
                              {tk.style && (
                                <span className="ml-1.5 font-mono-num text-slate-500 font-normal">
                                  · {tk.style}
                                </span>
                              )}
                            </span>
                            {tk.due && (
                              <span
                                className={`font-mono-num font-semibold ${
                                  tk.due <= t
                                    ? 'text-red-700 dark:text-red-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                Hạn {dm(tk.due)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {tk.text}
                          </p>
                          <button
                            type="button"
                            onClick={() => setTaskModal({ open: true, item: tk })}
                            className="text-[11px] font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            Sửa
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Đã ghi hôm nay ({todayLogs.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('log')}
                    className="text-xs font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
                  >
                    Tất cả →
                  </button>
                </div>
                {todayLogs.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-xs text-slate-500">
                    Chưa có ghi chép phát sinh hôm nay.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {todayLogs.map((l) => (
                      <LogCard
                        key={l.id}
                        item={l}
                        onEdit={(x) => setLogModal({ open: true, item: x })}
                        onOpenCapa={(x) => setCapaLog(x)}
                        onZoomPhoto={(url, label) => setZoomPhoto({ url, label })}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderLogView = () => {
    const q = plain(logQuery).trim();
    const list = db.logs
      .filter((l) => l.date.startsWith(logMonth))
      .filter((l) => (!logCust || l.customer === logCust))
      .filter((l) => (!logType || l.type === logType))
      .filter((l) => {
        if (!q) return true;
        return plain(`${l.customer} ${l.style} ${l.po} ${l.line} ${l.factory} ${l.text} ${l.note}`).includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

    const grouped = new Map<string, LogEntry[]>();
    list.forEach((l) => {
      const arr = grouped.get(l.date) ?? [];
      arr.push(l);
      grouped.set(l.date, arr);
    });

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <MonthPicker
            value={logMonth}
            onChange={setLogMonth}
            activeMonths={new Set(db.logs.map((l) => l.date.slice(0, 7)))}
            ariaLabel="Chọn tháng nhật ký"
            className="w-full"
          />
          <select
            value={logCust}
            onChange={(e) => setLogCust(e.target.value)}
            aria-label="Khách hàng"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="">Mọi khách hàng</option>
            {customers.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={logType}
            onChange={(e) => setLogType(e.target.value)}
            aria-label="Loại việc"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="">Mọi loại việc</option>
            {LOG_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <input
            type="search"
            value={logQuery}
            onChange={(e) => setLogQuery(e.target.value)}
            placeholder="Tìm PO, mã hàng, lỗi…"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <p className="text-xs text-slate-500 font-mono-num">{list.length} mục ghi chép</p>

        {grouped.size === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
            Không có ghi chép nào trong bộ lọc này. Bấm “+ Ghi phát sinh” để thêm.
          </div>
        ) : (
          <div className="space-y-5">
            {[...grouped.entries()].map(([dateStr, items]) => (
              <section key={dateStr} className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 font-mono-num">
                  {weekdayShort(dateStr)}, {dmy(dateStr)} ({items.length})
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {items.map((l) => (
                    <LogCard
                      key={l.id}
                      item={l}
                      onEdit={(x) => setLogModal({ open: true, item: x })}
                      onOpenCapa={(x) => setCapaLog(x)}
                      onZoomPhoto={(url, label) => setZoomPhoto({ url, label })}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderFinalView = () => {
    const q = plain(finalQuery).trim();
    const base = db.finals.filter((f) => {
      if (f.src === 'bc') return false;
      if (finalCust && f.customer !== finalCust) return false;
      if (q && !plain(`${f.style} ${f.po} ${f.colors} ${f.brand} ${f.factory} ${f.note}`).includes(q))
        return false;
      return true;
    });

    const buckets = {
      next: { label: 'Cần kiểm', items: base.filter(isFinalScheduled) },
      miss: { label: 'Chưa ghi KQ', items: base.filter((f) => f.status === 'Chưa ghi kết quả') },
      fail: { label: 'Không đạt', items: base.filter((f) => f.status === 'Không đạt') },
      reinsp: { label: 'Kiểm lại', items: base.filter((f) => (f.attempt || 1) >= 2) },
      qa: { label: 'QA kiểm', items: base.filter((f) => f.insp === 'QA') },
      done: { label: 'Đạt', items: base.filter((f) => f.status === 'Đạt' || f.status === 'Pass w/ comment') },
      all: { label: 'Tất cả', items: base },
    };

    const activeList = [...buckets[finalView].items].sort((a, b) =>
      finalView === 'next' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
    );

    const groupedByWeek = new Map<string, FinalInspection[]>();
    activeList.forEach((f) => {
      const w = weekLabel(f.date);
      const arr = groupedByWeek.get(w) ?? [];
      arr.push(f);
      groupedByWeek.set(w, arr);
    });

    const openAudits = db.audits.filter((a) => !a.result).sort((a, b) => a.date.localeCompare(b.date));

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold cursor-pointer hover:opacity-90">
              <Upload className="w-3.5 h-3.5" /> Nhập kế hoạch Excel
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                hidden
                onChange={(e) => {
                  if (e.target.files?.[0]) handleImportPlanExcel(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => exportFinalsXlsx('Lich-kiem-Final.xlsx', db.finals)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151c28] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Xuất Excel
            </button>
            <button
              type="button"
              onClick={() => setAqlModal({ open: true })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151c28] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Calculator className="w-3.5 h-3.5" /> Tính AQL
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAuditModal({ open: true, item: {} })}
            className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
          >
            + Thêm lịch Audit
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={finalView}
            onChange={(e) => setFinalView(e.target.value as typeof finalView)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            {Object.entries(buckets).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label} ({v.items.length})
              </option>
            ))}
          </select>
          <select
            value={finalCust}
            onChange={(e) => setFinalCust(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          >
            <option value="">Mọi khách hàng</option>
            {customers.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="search"
            value={finalQuery}
            onChange={(e) => setFinalQuery(e.target.value)}
            placeholder="Tìm mã hàng, PO, màu…"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        {openAudits.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Lịch Audit sắp tới ({openAudits.length})
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {openAudits.map((a) => (
                <AuditCard
                  key={a.id}
                  item={a}
                  warnDays={db.settings.warnDays}
                  onEdit={(x) => setAuditModal({ open: true, item: x })}
                  onOpenDoc={(dq) => {
                    setDocsInitQuery(dq);
                    setTab('docs');
                  }}
                />
              ))}
            </div>
          </section>
        )}

        {groupedByWeek.size === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
            Không có lịch nào trong mục này.
          </div>
        ) : (
          <div className="space-y-5">
            {[...groupedByWeek.entries()].map(([week, items]) => (
              <section key={week} className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 font-mono-num">
                  {week} ({items.length})
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {items.map((f) => (
                    <FinalCard
                      key={f.id}
                      item={f}
                      warnDays={db.settings.warnDays}
                      profiles={db.settings.aqlProfiles}
                      samples={db.samples}
                      logs={db.logs}
                      onConfirm={(x, st) => setConfirmModal({ open: true, item: x, suggested: st })}
                      onReschedule={(x) => setReschedModal({ open: true, item: x })}
                      onEdit={(x) => setFinalModal({ open: true, item: x })}
                      onOpenSearch={(sq) => {
                        setSearchQuery(sq);
                        setSearchOpen(true);
                      }}
                      onOpenAql={(qty, cust) => setAqlModal({ open: true, qty, customer: cust })}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderSampleView = () => {
    const key = sampleMode === 'day' ? sampleDay : sampleMode === 'month' ? sampleMonth : sampleYear;
    const rows = db.samples
      .filter((s) => s.date.startsWith(key))
      .filter((s) => !sampleCust || s.customer === sampleCust)
      .sort((a, b) => b.date.localeCompare(a.date));

    const totalPcs = rows.reduce((a, b) => a + (b.qty || 0), 0);
    const custKeys = [...new Set(rows.map((r) => r.customer))].sort((a, b) =>
      a.localeCompare(b, 'vi')
    );
    const typeKeys = [...new Set(rows.map((r) => r.type || 'Khác'))].sort(
      (a, b) => (SAMPLE_TYPES.indexOf(a as never) + 99) % 99 - (SAMPLE_TYPES.indexOf(b as never) + 99) % 99
    );

    const buildSampleReport = () => {
      const header = `THỐNG KÊ MẪU (${key})\nTổng: ${totalPcs} cái · ${rows.length} dòng`;
      const lines = rows.map(
        (s) =>
          `- ${dm(s.date)} | ${s.customer} · ${s.style} · ${s.type} · SL ${s.qty}${
            s.result ? ` [${s.result}]` : ''
          }${s.defect ? ` · Lỗi: ${s.defect}` : ''}`
      );
      return [header, ...lines].join('\n');
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sampleMode}
              onChange={(e) => setSampleMode(e.target.value as typeof sampleMode)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="day">Theo ngày</option>
              <option value="month">Theo tháng</option>
              <option value="year">Theo năm</option>
            </select>
            {sampleMode === 'day' && (
              <input type="date" value={sampleDay} onChange={(e) => setSampleDay(e.target.value)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm" />
            )}
            {sampleMode === 'month' && (
              <MonthPicker
                value={sampleMonth}
                onChange={setSampleMonth}
                activeMonths={new Set(db.samples.map((s) => s.date.slice(0, 7)))}
                ariaLabel="Chọn tháng mẫu"
              />
            )}
            {sampleMode === 'year' && (
              <input type="number" min={2020} max={2100} value={sampleYear} onChange={(e) => setSampleYear(e.target.value)} className="w-24 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm font-mono-num" />
            )}
            <select
              value={sampleCust}
              onChange={(e) => setSampleCust(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2 text-sm"
            >
              <option value="">Mọi khách hàng</option>
              {customers.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151c28] text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="w-3.5 h-3.5" /> Nhập Excel
              <input
                type="file"
                accept=".xlsx,.xls"
                hidden
                onChange={(e) => {
                  if (e.target.files?.[0]) handleImportSamplesExcel(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => exportSamplesXlsx(`Mau-${key}.xlsx`, rows)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151c28] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Xuất Excel
            </button>
            <button
              type="button"
              onClick={() => copyText(buildSampleReport())}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151c28] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" /> Sao chép
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-3.5">
            <div className="text-xs text-slate-500">Tổng mẫu đã kiểm</div>
            <div className="text-2xl font-bold font-mono-num mt-0.5">{totalPcs}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-3.5">
            <div className="text-xs text-slate-500">Dòng ghi</div>
            <div className="text-2xl font-bold font-mono-num mt-0.5">{rows.length}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-3.5">
            <div className="text-xs text-slate-500">Mã hàng (Style)</div>
            <div className="text-2xl font-bold font-mono-num mt-0.5">
              {new Set(rows.map((r) => `${r.customer}|${r.style}`)).size}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-3.5">
            <div className="text-xs text-slate-500">Mẫu có cảnh báo rủi ro</div>
            <div className="text-2xl font-bold font-mono-num text-amber-700 dark:text-amber-400 mt-0.5">
              {rows.filter((r) => r.riskAlert || r.result === 'Sửa lại' || r.result === 'Không đạt').length}
            </div>
          </div>
        </div>

        {rows.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] p-4 overflow-x-auto">
            <h3 className="text-xs font-bold text-slate-500 mb-2">
              Ma trận Khách hàng × Loại mẫu
            </h3>
            <table className="w-full text-xs border-collapse font-mono-num">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-slate-500">
                  <th className="py-1.5 pr-3 font-sans">Khách hàng</th>
                  {typeKeys.map((t) => (
                    <th key={t} className="py-1.5 px-2 text-right font-sans">{t}</th>
                  ))}
                  <th className="py-1.5 pl-2 text-right font-sans font-bold">Tổng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {custKeys.map((c) => {
                  const arr = rows.filter((r) => r.customer === c);
                  return (
                    <tr key={c}>
                      <td className="py-1.5 pr-3 font-sans font-semibold">{c}</td>
                      {typeKeys.map((t) => {
                        const qty = arr
                          .filter((r) => (r.type || 'Khác') === t)
                          .reduce((a, b) => a + (b.qty || 0), 0);
                        return (
                          <td key={t} className="py-1.5 px-2 text-right text-slate-600 dark:text-slate-300">
                            {qty || ''}
                          </td>
                        );
                      })}
                      <td className="py-1.5 pl-2 text-right font-bold">
                        {arr.reduce((a, b) => a + (b.qty || 0), 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
            Chưa có mẫu nào trong kỳ {key}. Bấm “+ Thêm mẫu” để bắt đầu ghi.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {rows.map((s) => (
              <SampleCard
                key={s.id}
                item={s}
                onEdit={(x) => setSampleModal({ open: true, item: x })}
                onOpenSearch={(st) => {
                  setSearchQuery(st);
                  setSearchOpen(true);
                }}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  const NAV_ITEMS: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'today', label: 'Hôm nay', icon: Calendar },
    { key: 'log', label: 'Nhật ký', icon: ClipboardList },
    { key: 'final', label: 'Lịch kiểm', icon: CheckSquare },
    { key: 'sample', label: 'Mẫu', icon: Scissors },
    { key: 'sum', label: 'Tổng hợp', icon: BarChart3 },
    { key: 'docs', label: 'Tài liệu', icon: FolderOpen },
  ];

  const fabLabel =
    tab === 'final' ? '+ Thêm lịch' : tab === 'sample' ? '+ Thêm mẫu' : '+ Ghi phát sinh';

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f5f8] dark:bg-[#0e131d] text-[#172033] dark:text-[#e8ecf5]">
      {/* Top Bar Contract (single row, compact on mobile <= 56px) */}
      <header className="no-print sticky top-0 z-30 h-14 bg-white/90 dark:bg-[#121824]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-4 flex items-center justify-between gap-2 lg:gap-4">
          <button
            type="button"
            onClick={() => setTab('today')}
            className="text-base font-bold tracking-tight text-[#1e3a8a] dark:text-[#9cb4f5] whitespace-nowrap shrink-0"
          >
            Sổ tay QA
          </button>

          {/* Desktop nav links */}
          <nav className="hidden md:flex items-center gap-0.5 lg:gap-1" aria-label="Điều hướng chính">
            {NAV_ITEMS.map(({ key, label }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`px-2 lg:px-3 py-1.5 rounded-lg text-[13px] lg:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#1e3a8a]/10 text-[#1e3a8a] dark:bg-[#8ca8f0]/15 dark:text-[#9cb4f5] font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Compact Utility Actions */}
          <div className="flex items-center gap-0.5 lg:gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                sessionUser ? setCloudAccountOpen(true) : setCloudLoginOpen(true)
              }
              className={`h-9 px-2 lg:px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sessionUser
                  ? pendingSyncCount > 0
                    ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={
                sessionUser
                  ? `Đã kết nối Supabase (${sessionUser.email})`
                  : 'Đăng nhập đồng bộ Supabase (GitHub)'
              }
              aria-label="Đồng bộ Supabase"
            >
              {pendingSyncCount > 0 ? (
                <CloudOff className="w-4 h-4" />
              ) : (
                <Cloud className={`w-4 h-4 ${syncingCloud ? 'animate-pulse' : ''}`} />
              )}
              <span className="hidden lg:inline">
                {sessionUser
                  ? pendingSyncCount > 0
                    ? `${pendingSyncCount} chờ`
                    : 'Cloud'
                  : 'Đăng nhập'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="w-9 h-9 lg:w-10 lg:h-10 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Tra cứu Style / PO (Ctrl+K)"
              aria-label="Tra cứu Style / PO"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAqlModal({ open: true })}
              className="w-9 h-9 lg:w-10 lg:h-10 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Công cụ AQL Melon & Độ ẩm / cm-inch"
              aria-label="Công cụ AQL"
            >
              <Calculator className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setTab('docs')}
              className={`md:hidden w-9 h-9 flex items-center justify-center rounded-lg ${
                tab === 'docs'
                  ? 'bg-[#1e3a8a]/10 text-[#1e3a8a] dark:text-[#9cb4f5]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              aria-label="Tài liệu"
            >
              <FolderOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="w-9 h-9 lg:w-10 lg:h-10 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Cài đặt & Sao lưu offline"
              aria-label="Cài đặt"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 lg:w-10 lg:h-10 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Đổi giao diện sáng/tối"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handlePrimaryFab}
              className="hidden md:inline-flex items-center gap-1 ml-1 lg:ml-2 px-3 lg:px-3.5 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden lg:inline">
                {tab === 'final' ? 'Thêm lịch' : tab === 'sample' ? 'Thêm mẫu' : 'Ghi phát sinh'}
              </span>
              <span className="lg:hidden">
                {tab === 'final' ? 'Lịch' : tab === 'sample' ? 'Mẫu' : 'Ghi'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 pt-5 pb-28 md:pb-12">
        {tab === 'today' && renderTodayView()}
        {tab === 'log' && renderLogView()}
        {tab === 'final' && renderFinalView()}
        {tab === 'sample' && renderSampleView()}
        {tab === 'sum' && (
          <ReportsView
            logs={db.logs}
            finals={db.finals}
            samples={db.samples}
            onImportFobFinals={(items, months) => {
              const removed = db.finals.filter(
                (f) => f.src === 'bc' && f.reportMonth && months.includes(f.reportMonth)
              );
              setDb((prev) => ({
                ...prev,
                finals: [
                  ...prev.finals.filter(
                    (f) => !(f.src === 'bc' && f.reportMonth && months.includes(f.reportMonth))
                  ),
                  ...items,
                ],
              }));
              removed.forEach((f) => deleteDocRemote('finals', f.id));
              syncBatchRemote(items.map((f) => ({ col: 'finals', id: f.id, data: serializeFinal(f) })));
            }}
            onCopyText={copyText}
            onToast={(m) => showToast(m)}
          />
        )}
        {tab === 'docs' && (
          <DocsView
            docs={db.docs}
            docTexts={docTexts}
            initialQuery={docsInitQuery}
            onAddDocs={(items, rawFiles) => {
              setDb((prev) => ({ ...prev, docs: [...items, ...prev.docs] }));
              if (sbClient && sessionUser && rawFiles?.length) {
                rawFiles.forEach(({ id, file }) => {
                  const meta = items.find((d) => d.id === id);
                  if (!meta) return;
                  const path = `docs/${id}.${meta.ext}`;
                  uploadRemoteFile(sbClient, sessionUser.id, path, file)
                    .then(() =>
                      syncDocRemote('docs', id, {
                        name: meta.name,
                        folder: meta.folder,
                        ext: meta.ext,
                        size: meta.size,
                        tags: meta.tags,
                        hasText: false,
                        added: meta.added,
                        kind: meta.kind,
                      })
                    )
                    .catch(() => {});
                });
              }
            }}
            onUpdateDoc={(updated) => {
              setDb((prev) => ({
                ...prev,
                docs: prev.docs.map((d) => (d.id === updated.id ? updated : d)),
              }));
              syncDocRemote('docs', updated.id, {
                name: updated.name,
                folder: updated.folder,
                ext: updated.ext,
                size: updated.size,
                tags: updated.tags,
                hasText: Boolean(updated.hasText),
                added: updated.added,
                kind: updated.kind,
              });
            }}
            onDeleteDoc={(doc) => {
              setDb((prev) => ({ ...prev, docs: prev.docs.filter((d) => d.id !== doc.id) }));
              deleteDocRemote('docs', doc.id);
              deleteDocRemote('doctext', doc.id);
              if (sbClient && sessionUser && doc.remoteFilePath) {
                removeRemoteFile(sbClient, sessionUser.id, doc.remoteFilePath).catch(() => {});
              }
            }}
            onOpenRemoteDoc={async (doc) => {
              if (!sbClient || !sessionUser || !doc.remoteFilePath) {
                showToast('Hãy đăng nhập Supabase để mở tài liệu này.');
                return;
              }
              try {
                const url = await getRemoteDocSignedUrl(
                  sbClient,
                  sessionUser.id,
                  doc.remoteFilePath,
                  /^(pdf|jpe?g|png)$/i.test(doc.ext) ? undefined : doc.name
                );
                const a = document.createElement('a');
                a.href = url;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                a.click();
              } catch {
                showToast('Chưa mở được tài liệu từ Supabase.');
              }
            }}
            onToast={(m) => showToast(m)}
          />
        )}
      </main>

      {/* Mobile Floating Primary Action Button (thumb zone, above bottom nav) */}
      {tab !== 'docs' && (
        <button
          type="button"
          onClick={handlePrimaryFab}
          className="no-print md:hidden fixed right-4 bottom-20 z-30 inline-flex items-center gap-1.5 h-12 px-5 rounded-full bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-sm font-semibold shadow-lg shadow-slate-900/25 active:scale-95 transition-transform"
        >
          {fabLabel}
        </button>
      )}

      {/* Mobile Bottom Tab Bar (5 core destinations, thumb zone) */}
      <nav
        aria-label="Thanh tab di động"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-[#121824]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {NAV_ITEMS.slice(0, 5).map(({ key, label, icon: Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex flex-col items-center justify-center h-full gap-1 text-[10px] font-medium ${
                active
                  ? 'text-[#1e3a8a] dark:text-[#9cb4f5] font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast with Undo */}
      {toast && (
        <div
          role="status"
          className="no-print fixed left-1/2 -translate-x-1/2 bottom-20 md:bottom-6 z-[80] max-w-[92vw] flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-xl"
        >
          <span>{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                setToast(null);
              }}
              className="inline-flex items-center gap-1 font-bold text-[#f6d354] dark:text-[#1e3a8a] whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" /> {toast.undoLabel || 'Hoàn tác'}
            </button>
          )}
        </div>
      )}

      {/* Photo Zoom Modal */}
      {zoomPhoto && (
        <div
          onClick={() => setZoomPhoto(null)}
          className="fixed inset-0 z-[75] flex flex-col items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            onClick={() => setZoomPhoto(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={zoomPhoto.url}
            alt={zoomPhoto.label}
            className="max-w-full max-h-[82vh] rounded-lg object-contain"
          />
          <p className="text-xs text-slate-300 mt-3">{zoomPhoto.label}</p>
        </div>
      )}

      {/* Modals */}
      {logModal.open && (
        <LogEditorModal
          initial={logModal.item}
          customers={customers}
          knownStyles={knownStyles}
          knownPos={knownPos}
          onSave={handleSaveLog}
          onDelete={handleDeleteLog}
          onOpenCapa={(l) => {
            setLogModal({ open: false });
            setCapaLog(l);
          }}
          onClose={() => setLogModal({ open: false })}
        />
      )}

      {finalModal.open && (
        <FinalEditorModal
          initial={finalModal.item}
          customers={customers}
          onSave={handleSaveFinal}
          onDelete={handleDeleteFinal}
          onClose={() => setFinalModal({ open: false })}
        />
      )}

      {confirmModal.open && confirmModal.item && (
        <ConfirmFinalModal
          item={confirmModal.item}
          suggestedStatus={confirmModal.suggested}
          profiles={db.settings.aqlProfiles}
          onConfirm={handleConfirmFinal}
          onClose={() => setConfirmModal({ open: false })}
        />
      )}

      {reschedModal.open && reschedModal.item && (
        <RescheduleModal
          item={reschedModal.item}
          onReschedule={handleRescheduleFinal}
          onClose={() => setReschedModal({ open: false })}
        />
      )}

      {sampleModal.open && (
        <SampleEditorModal
          initial={sampleModal.item}
          customers={customers}
          onSave={handleSaveSample}
          onDelete={handleDeleteSample}
          onClose={() => setSampleModal({ open: false })}
        />
      )}

      {auditModal.open && (
        <AuditEditorModal
          initial={auditModal.item}
          customers={customers}
          onSave={(a) => {
            setDb((prev) => {
              const exists = prev.audits.some((x) => x.id === a.id);
              return {
                ...prev,
                audits: exists ? prev.audits.map((x) => (x.id === a.id ? a : x)) : [a, ...prev.audits],
              };
            });
            syncDocRemote('audits', a.id, { ...a });
            setAuditModal({ open: false });
            showToast('Đã lưu lịch Audit.');
          }}
          onDelete={(id) => {
            setDb((prev) => ({ ...prev, audits: prev.audits.filter((a) => a.id !== id) }));
            deleteDocRemote('audits', id);
            setAuditModal({ open: false });
            showToast('Đã xóa lịch Audit.');
          }}
          onClose={() => setAuditModal({ open: false })}
        />
      )}

      {taskModal.open && (
        <TaskEditorModal
          initial={taskModal.item}
          customers={customers}
          onSave={(tk) => {
            setDb((prev) => {
              const exists = prev.tasks.some((x) => x.id === tk.id);
              return {
                ...prev,
                tasks: exists ? prev.tasks.map((x) => (x.id === tk.id ? tk : x)) : [tk, ...prev.tasks],
              };
            });
            syncDocRemote('tasks', tk.id, { ...tk });
            setTaskModal({ open: false });
            showToast('Đã lưu việc cần theo dõi.');
          }}
          onDelete={(id) => {
            setDb((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
            deleteDocRemote('tasks', id);
            setTaskModal({ open: false });
            showToast('Đã xóa việc.');
          }}
          onClose={() => setTaskModal({ open: false })}
        />
      )}

      {aqlModal.open && (
        <AqlToolkitModal
          profiles={db.settings.aqlProfiles}
          readings={db.readings}
          customers={customers}
          initialLot={aqlModal.qty || 1850}
          initialCustomer={aqlModal.customer || 'Melon Fashion Group'}
          onAddReading={(r: ToolkitReading) => {
            setDb((prev) => ({ ...prev, readings: [r, ...prev.readings] }));
            syncDocRemote('readings', r.id, { ...r });
            showToast(`Đã ghi nhận ${r.kind}: ${r.value}`);
          }}
          onDeleteReading={(id) => {
            setDb((prev) => ({ ...prev, readings: prev.readings.filter((r) => r.id !== id) }));
            deleteDocRemote('readings', id);
          }}
          onUpdateProfiles={(next: CustomerAqlProfile[]) => {
            const nextSettings = { ...db.settings, aqlProfiles: next };
            setDb((prev) => ({
              ...prev,
              settings: nextSettings,
            }));
            syncDocRemote('settings', 'main', { ...nextSettings });
            showToast('Đã cập nhật mức AQL mặc định cho khách hàng.');
          }}
          onClose={() => setAqlModal({ open: false })}
        />
      )}

      {capaLog && (
        <CapaReportModal
          log={capaLog}
          qaName={db.settings.qaName}
          onCopyText={copyText}
          onClose={() => setCapaLog(null)}
        />
      )}

      {searchOpen && (
        <GlobalSearchModal
          query={searchQuery}
          onQueryChange={setSearchQuery}
          finals={db.finals}
          logs={db.logs}
          samples={db.samples}
          onQuickLogForStyle={(st, cust, po) =>
            setLogModal({
              open: true,
              item: { date: today(), style: st, customer: cust, po, type: 'Final' },
            })
          }
          onEditFinal={(f) => setFinalModal({ open: true, item: f })}
          onEditLog={(l) => setLogModal({ open: true, item: l })}
          onEditSample={(s) => setSampleModal({ open: true, item: s })}
          onClose={() => setSearchOpen(false)}
        />
      )}

      {settingsOpen && (
        <SettingsBackupModal
          settings={db.settings}
          customers={customers}
          onSaveSettings={(next) => {
            setDb((prev) => ({ ...prev, settings: next }));
            syncDocRemote('settings', 'main', { ...next });
            showToast('Đã lưu cài đặt ca làm việc.');
          }}
          onExportBackup={() => {
            exportBackupJson(db);
            showToast('Đã tải file sao lưu JSON.');
          }}
          onImportBackup={async (file) => {
            try {
              const restored = await readBackupJson(file);
              setDb(restored);
              setSettingsOpen(false);
              showToast('Đã khôi phục dữ liệu từ file JSON.');
            } catch {
              showToast('File sao lưu không hợp lệ.');
            }
          }}
          onRestoreDemo={() => {
            setDb(buildDemoDatabase());
            setSettingsOpen(false);
            showToast('Đã nạp lại dữ liệu mẫu.');
          }}
          onClearAllData={() => {
            setDb({
              logs: [],
              finals: [],
              audits: [],
              tasks: [],
              samples: [],
              docs: [],
              readings: [],
              settings: DEFAULT_SETTINGS,
              isDemoSeeded: false,
            });
            setSettingsOpen(false);
            showToast('Đã xóa sạch dữ liệu để bạn bắt đầu sổ tay mới.');
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {cloudLoginOpen && (
        <CloudLoginModal
          onLoginSuccess={async (url, key, email, pass) => {
            const sb = createQaSupabase({ url, key });
            if (!sb) throw new Error('Không khởi tạo được Supabase client.');
            const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
            if (error || !data.session?.user) {
              throw new Error(error?.message || 'Chưa đăng nhập được.');
            }
            setSbClient(sb);
            const u = { id: data.session.user.id, email: data.session.user.email || email };
            setSessionUser(u);
            await pullFromCloud(sb, u.id);
            setCloudLoginOpen(false);
            showToast('Đã đăng nhập và tải dữ liệu từ Supabase.');
          }}
          onClose={() => setCloudLoginOpen(false)}
        />
      )}

      {cloudAccountOpen && sbClient && sessionUser && (
        <CloudAccountModal
          sb={sbClient}
          uid={sessionUser.id}
          email={sessionUser.email}
          pendingCount={pendingSyncCount}
          onSyncNow={() => pullFromCloud(sbClient, sessionUser.id)}
          onAfterRestore={() => pullFromCloud(sbClient, sessionUser.id)}
          onSignOut={async () => {
            await sbClient.auth.signOut();
            setSessionUser(null);
            setCloudAccountOpen(false);
            showToast('Đã đăng xuất Supabase.');
          }}
          onClose={() => setCloudAccountOpen(false)}
        />
      )}
    </div>
  );
}
