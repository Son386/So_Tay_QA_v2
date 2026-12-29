import React, { useMemo, useState } from 'react';
import {
  Folder,
  FolderOpen,
  Upload,
  Trash2,
  ArrowLeftRight,
  FileText,
  ChevronRight,
  ChevronDown,
  Pencil,
  X,
  FolderPlus,
} from 'lucide-react';
import type { DocItem, DocKind, GarmentStage } from '../types';
import { GARMENT_STAGES } from '../data/defects';
import { formatBytes, genId, pad, plain, today } from '../utils/format';
import { deleteDocBlob, getDocBlob, putDocBlob } from '../utils/storage';

interface DocsViewProps {
  docs: DocItem[];
  docTexts?: Map<string, string>;
  initialQuery?: string;
  onAddDocs: (items: DocItem[], files?: { id: string; file: File }[]) => void;
  onUpdateDoc: (doc: DocItem) => void;
  onDeleteDoc: (doc: DocItem) => void;
  onOpenRemoteDoc?: (doc: DocItem) => Promise<void>;
  onToast: (msg: string) => void;
}

const DOC_EXT_RE = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png)$/i;

/** Auto-detect whether a document belongs to Quy trình (qt) or Biểu mẫu (bm) */
export const inferDocKind = (d: DocItem): DocKind => {
  if (d.kind === 'bm' || d.kind === 'qt') return d.kind;
  return /(^|[^A-Z])BM[ _.\-]*\d|BIEU ?MAU/.test(plain(`${d.name} ${d.folder}`)) ? 'bm' : 'qt';
};

/**
 * Determine the parent group key so QT10 and all its nested HD10.xx / folder children
 * collapse cleanly under a single accordion row.
 */
const groupKeyOf = (d: DocItem, kind: DocKind): string => {
  const folder = (d.folder || '').trim();
  const folderClean = folder === 'Tài liệu chung' ? '' : folder;

  const qtMatch =
    folderClean.match(/QT\s*\.?\s*0*(\d+)/i) || d.name.match(/QT\s*\.?\s*0*(\d+)/i);
  if (qtMatch) return `QT${pad(+qtMatch[1])}`;

  // Group HD10.01 / HD 10-2 under parent QT10 automatically
  const hdMatch =
    folderClean.match(/HD\s*\.?\s*0*(\d+)(?:\s*[.\-_]\s*\d+)?/i) ||
    d.name.match(/(?:^|[^A-Z])HD\s*\.?\s*0*(\d+)(?:\s*[.\-_]\s*\d+)?/i);
  if (hdMatch && kind === 'qt') return `QT${pad(+hdMatch[1])}`;

  // Group BM09.01 under QT09 (in BM tab) if no QT folder was set
  const bmMatch =
    folderClean.match(/BM\s*\.?\s*0*(\d+)/i) || d.name.match(/(?:^|[^A-Z])BM\s*\.?\s*0*(\d+)/i);
  if (bmMatch && kind === 'bm') return `BM${pad(+bmMatch[1])}`;

  if (/(^|[^A-Z])STQL|SO TAY QUAN LY/i.test(plain(`${folderClean} ${d.name}`))) {
    return 'STQL';
  }

  return folderClean || 'Tài liệu chung';
};

const isSubInstruction = (d: DocItem): boolean => {
  const p = plain(d.name);
  return /(^|[^A-Z])HD[\s._-]*\d/.test(p) || /HUONG DAN/.test(p);
};

const isMainQtDoc = (d: DocItem): boolean => {
  const p = plain(d.name);
  return !isSubInstruction(d) && /(^|[^A-Z])QT[\s._-]*\d/.test(p);
};

/** Clean human-readable title for each collapsed group row */
const groupTitleOf = (key: string, items: DocItem[]): string => {
  if (key === 'STQL') return 'Sổ tay quản lý (STQL)';
  if (key === 'Tài liệu chung') return 'Tài liệu chung';

  // Prefer an explicit descriptive folder name if any item has one
  const descriptiveFolder = items
    .map((x) => (x.folder || '').trim())
    .find((f) => f && f !== 'Tài liệu chung' && f.length > key.length + 1 && !/^Dịch BM/i.test(f));
  if (descriptiveFolder) {
    return descriptiveFolder.toUpperCase().startsWith(key)
      ? descriptiveFolder
      : `${key} — ${descriptiveFolder}`;
  }

  // Otherwise derive short title from the main QT file name
  const mainDoc = items.find(isMainQtDoc);
  if (mainDoc) {
    const cleaned = mainDoc.name
      .replace(/\.[^.]+$/, '')
      .replace(/^\d+[\s._-]+/, '')
      .replace(/^QT\s*\.?\s*\d+[\s.\-_]*/i, '')
      .replace(/\s*\([^)]*\)\s*$/g, '')
      .trim();
    if (cleaned) return `${key} — ${cleaned}`;
  }

  return key;
};

/** Sort docs inside a group: main QT file first, then HD sub-instructions, then other files */
const sortDocsInGroup = (items: DocItem[]): DocItem[] =>
  [...items].sort((a, b) => {
    const rank = (d: DocItem) => (isMainQtDoc(d) ? 0 : isSubInstruction(d) ? 2 : 1);
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name, 'vi', { numeric: true });
  });

const folderRank = (key: string): number => {
  if (key === 'STQL') return 0;
  if (/^QT\d+$/i.test(key)) return 1;
  if (/^BM\d+$/i.test(key)) return 2;
  if (key === 'Tài liệu chung') return 9;
  return 3;
};

export const DocsView: React.FC<DocsViewProps> = ({
  docs,
  docTexts,
  initialQuery = '',
  onAddDocs,
  onUpdateDoc,
  onDeleteDoc,
  onOpenRemoteDoc,
  onToast,
}) => {
  const [kind, setKind] = useState<DocKind>('qt');
  const [query, setQuery] = useState(initialQuery);
  const [stage, setStage] = useState<'' | GarmentStage>('');
  const [busy, setBusy] = useState(false);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const [editingDoc, setEditingDoc] = useState<DocItem | null>(null);
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);

  // Edit form fields
  const [editName, setEditName] = useState('');
  const [editKind, setEditKind] = useState<DocKind>('qt');
  const [editFolder, setEditFolder] = useState('');
  const [editTags, setEditTags] = useState('');

  const searching = query.trim().length >= 2 || Boolean(stage);

  const qtCount = useMemo(() => docs.filter((d) => inferDocKind(d) === 'qt').length, [docs]);
  const bmCount = useMemo(() => docs.filter((d) => inferDocKind(d) === 'bm').length, [docs]);

  const searchResults = useMemo(() => {
    const q = plain(query).trim();
    const stageKeys = stage ? [stage, ...GARMENT_STAGES[stage]].map(plain) : null;

    return docs
      .filter((d) => inferDocKind(d) === kind)
      .map((d) => {
        const rawBody = docTexts?.get(d.id) || '';
        const body = plain(rawBody);
        const head = plain(`${d.name} ${d.folder} ${d.tags}`);

        if (
          stageKeys &&
          !plain(d.tags).includes(plain(stage)) &&
          !stageKeys.slice(1).some((k) => head.includes(k) || body.includes(k))
        ) {
          return null;
        }

        let snip = '';
        let score = 1;
        if (q) {
          const hitBodyIdx = body.indexOf(q);
          if (head.includes(q)) score = 0;
          if (hitBodyIdx >= 0) {
            snip = `…${rawBody.slice(Math.max(0, hitBodyIdx - 50), hitBodyIdx + q.length + 80)}…`;
          } else if (!q.split(/\s+/).every((w) => head.includes(w))) {
            return null;
          }
        }
        return { d, snip, score };
      })
      .filter((x): x is { d: DocItem; snip: string; score: number } => Boolean(x))
      .sort(
        (a, b) =>
          a.score - b.score || a.d.name.localeCompare(b.d.name, 'vi', { numeric: true })
      );
  }, [docs, docTexts, kind, query, stage]);

  const otherCount = useMemo(() => {
    const q = plain(query).trim();
    if (!q && !stage) return 0;
    const other: DocKind = kind === 'qt' ? 'bm' : 'qt';
    const stageKeys = stage ? [stage, ...GARMENT_STAGES[stage]].map(plain) : null;
    return docs.filter((d) => {
      if (inferDocKind(d) !== other) return false;
      const body = plain(docTexts?.get(d.id) || '');
      const head = plain(`${d.name} ${d.folder} ${d.tags}`);
      if (
        stageKeys &&
        !plain(d.tags).includes(plain(stage)) &&
        !stageKeys.slice(1).some((k) => head.includes(k) || body.includes(k))
      ) {
        return false;
      }
      return !q || q.split(/\s+/).every((w) => head.includes(w) || body.includes(w));
    }).length;
  }, [docs, docTexts, kind, query, stage]);

  const groupedFolders = useMemo(() => {
    const map = new Map<string, DocItem[]>();
    docs
      .filter((d) => inferDocKind(d) === kind)
      .forEach((d) => {
        const key = groupKeyOf(d, kind);
        const list = map.get(key) ?? [];
        list.push(d);
        map.set(key, list);
      });

    return [...map.entries()]
      .sort((a, b) => {
        const ra = folderRank(a[0]);
        const rb = folderRank(b[0]);
        if (ra !== rb) return ra - rb;
        return a[0].localeCompare(b[0], 'vi', { numeric: true });
      })
      .map(([key, items]) => ({
        key,
        title: groupTitleOf(key, items),
        items: sortDocsInGroup(items),
        hdCount: items.filter(isSubInstruction).length,
      }));
  }, [docs, kind]);

  const allExpanded =
    groupedFolders.length > 0 && groupedFolders.every((g) => openGroups.has(g.key));

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAllGroups = () => {
    if (allExpanded) {
      setOpenGroups(new Set());
    } else {
      setOpenGroups(new Set(groupedFolders.map((g) => g.key)));
    }
  };

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    const valid = Array.from(fileList).filter(
      (f) => DOC_EXT_RE.test(f.name) && !f.name.startsWith('~$')
    );
    if (!valid.length) {
      onToast('Không thấy file PDF, Word, Excel hoặc ảnh hợp lệ.');
      return;
    }

    setBusy(true);
    try {
      const added: DocItem[] = [];
      const rawFiles: { id: string; file: File }[] = [];
      for (const f of valid) {
        const id = genId('doc');
        await putDocBlob(id, f);
        rawFiles.push({ id, file: f });
        const ext = f.name.split('.').pop()?.toLowerCase() || '';
        const name = f.name.normalize('NFC');
        const parts = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || name).split('/');
        const pathFolder = (
          parts.length > 2
            ? parts[1]
            : parts.length === 2 && /QT\s*\.?\s*\d|BM\s*\.?\s*\d/i.test(parts[0])
            ? parts[0]
            : ''
        ).normalize('NFC');

        const matchQt = (pathFolder || name).match(/QT\s*\.?\s*0*(\d+)/i);
        const matchHd = (pathFolder || name).match(/(?:^|[^A-Z])HD\s*\.?\s*0*(\d+)/i);
        const matchBm = (pathFolder || name).match(/BM\s*\.?\s*0*(\d+)/i);

        const autoFolder =
          pathFolder ||
          (matchQt
            ? `QT${pad(+matchQt[1])}`
            : matchHd && kind === 'qt'
            ? `QT${pad(+matchHd[1])}`
            : matchBm
            ? `BM${pad(+matchBm[1])}`
            : 'Tài liệu chung');

        added.push({
          id,
          name,
          folder: autoFolder,
          kind,
          ext,
          size: f.size,
          tags: stage || '',
          summary: '',
          added: today(),
          hasFile: true,
        });
      }
      onAddDocs(added, rawFiles);
      onToast(`Đã thêm ${added.length} tài liệu.`);
    } catch {
      onToast('Chưa lưu được file vào bộ nhớ máy.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpen = async (d: DocItem) => {
    if (d.remoteFilePath && onOpenRemoteDoc) {
      await onOpenRemoteDoc(d);
      return;
    }
    if (!d.hasFile) {
      onToast('Chưa có file đính kèm.');
      return;
    }
    const blob = await getDocBlob(d.id);
    if (!blob) {
      onToast('Không tìm thấy file trên trình duyệt này.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    if (/^(pdf|jpe?g|png)$/i.test(d.ext)) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    } else {
      a.download = d.name;
    }
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleRemove = async (d: DocItem) => {
    if (armedDeleteId !== d.id) {
      setArmedDeleteId(d.id);
      window.setTimeout(() => {
        setArmedDeleteId((cur) => (cur === d.id ? null : cur));
      }, 3500);
      return;
    }
    setArmedDeleteId(null);
    if (d.hasFile && !d.remoteFilePath) {
      try {
        await deleteDocBlob(d.id);
      } catch {
        // ignore missing blob
      }
    }
    onDeleteDoc(d);
    if (editingDoc?.id === d.id) setEditingDoc(null);
  };

  const openEditModal = (d: DocItem) => {
    setEditingDoc(d);
    setEditName(d.name);
    setEditKind(inferDocKind(d));
    setEditFolder(d.folder || '');
    setEditTags(d.tags || '');
    setArmedDeleteId(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc || !editName.trim()) return;
    onUpdateDoc({
      ...editingDoc,
      name: editName.trim(),
      kind: editKind,
      folder: editFolder.trim() || 'Tài liệu chung',
      tags: editTags.trim(),
    });
    setEditingDoc(null);
    onToast('Đã cập nhật thông tin tài liệu.');
  };

  const renderDocRow = (
    d: DocItem,
    opts: { snip?: string; nested?: boolean; showGroupBadge?: boolean } = {}
  ) => {
    const docKind = inferDocKind(d);
    const sub = isSubInstruction(d);
    const isArmed = armedDeleteId === d.id;

    return (
      <div
        key={d.id}
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
          opts.nested
            ? 'pl-7 sm:pl-9 border-l-2 border-slate-200 dark:border-slate-700 ml-4 my-1 rounded-r-lg bg-slate-50/50 dark:bg-slate-900/40'
            : ''
        }`}
      >
        <div className="min-w-0 flex-1 flex items-start gap-2.5">
          <FileText
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              sub
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-[#1e3a8a] dark:text-[#8ca8f0]'
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {sub && (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60">
                  HD con
                </span>
              )}
              <button
                type="button"
                onClick={() => handleOpen(d)}
                className="text-left text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-[#1e3a8a] dark:hover:text-[#9cb4f5] break-words leading-snug"
              >
                {d.name}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
              {opts.showGroupBadge && (
                <span className="font-sans font-semibold text-slate-600 dark:text-slate-300">
                  {groupKeyOf(d, docKind)}
                </span>
              )}
              <span>{formatBytes(d.size)}</span>
              {d.tags && (
                <span className="font-sans text-[#1e3a8a] dark:text-[#8ca8f0]">· {d.tags}</span>
              )}
              {d.remoteFilePath && d.hasText === false && (
                <span className="font-sans opacity-75">· chỉ tìm theo tên</span>
              )}
            </div>
            {opts.snip && (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                {opts.snip}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
          <button
            type="button"
            onClick={() => handleOpen(d)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold hover:opacity-90"
          >
            <FolderOpen className="w-3.5 h-3.5" /> Mở
          </button>
          <button
            type="button"
            onClick={() => onUpdateDoc({ ...d, kind: docKind === 'qt' ? 'bm' : 'qt' })}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            title={docKind === 'qt' ? 'Chuyển sang Biểu mẫu' : 'Chuyển sang Quy trình'}
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span className="hidden lg:inline">
              {docKind === 'qt' ? 'Biểu mẫu' : 'Quy trình'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => openEditModal(d)}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Sửa thông tin tài liệu"
            title="Sửa tên / thư mục / công đoạn"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleRemove(d)}
            className={`inline-flex items-center gap-1 px-1.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              isArmed
                ? 'bg-red-600 text-white px-2'
                : 'text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40'
            }`}
            aria-label="Xóa tài liệu"
            title={isArmed ? 'Bấm lần nữa để xác nhận xóa' : 'Xóa'}
          >
            <Trash2 className="w-3.5 h-3.5" />
            {isArmed && <span>Xóa?</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Switcher + Upload actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setKind('qt')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              kind === 'qt'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Quy trình ({qtCount})
          </button>
          <button
            type="button"
            onClick={() => setKind('bm')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              kind === 'bm'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Biểu mẫu ({bmCount})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151c28] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <FolderPlus className="w-4 h-4" />
            <span className="hidden sm:inline">Tải cả thư mục</span>
            <input
              type="file"
              multiple
              webkitdirectory=""
              hidden
              onChange={(e) => {
                handleUpload(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold cursor-pointer hover:opacity-90">
            <Upload className="w-4 h-4" /> {busy ? 'Đang tải…' : 'Tải file lên'}
            <input
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png"
              hidden
              onChange={(e) => {
                handleUpload(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            kind === 'qt'
              ? 'Tìm quy trình, HD con: kim gãy, QT10, AQL…'
              : 'Tìm biểu mẫu: độ ẩm, BM01, CAPA…'
          }
          className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
        />
        <select
          value={stage}
          onChange={(e) => setStage(e.target.value as '' | GarmentStage)}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100"
        >
          <option value="">Mọi công đoạn</option>
          {(Object.keys(GARMENT_STAGES) as GarmentStage[]).map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {otherCount > 0 && (
        <button
          type="button"
          onClick={() => setKind(kind === 'qt' ? 'bm' : 'qt')}
          className="text-xs font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
        >
          Có {otherCount} kết quả phù hợp bên mục {kind === 'qt' ? 'Biểu mẫu' : 'Quy trình'} →
        </button>
      )}

      {/* Search mode: flat list with full-text snippets */}
      {searching ? (
        searchResults.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
            Không thấy tài liệu phù hợp. Thử gõ ngắn hơn (vd: “QT10” hoặc “kim gay”).
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-slate-500 font-mono-num">
              {searchResults.length} kết quả trong {kind === 'qt' ? 'Quy trình' : 'Biểu mẫu'}
            </p>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {searchResults.map(({ d, snip }) =>
                renderDocRow(d, { snip, showGroupBadge: true })
              )}
            </div>
          </div>
        )
      ) : groupedFolders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
          Chưa có {kind === 'qt' ? 'quy trình' : 'biểu mẫu'} nào. Bấm “Tải cả thư mục” hoặc “Tải file lên”.
        </div>
      ) : (
        /* Default mode: tidy collapsed folders (QT10 -> nested HD children inside) */
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500 px-0.5">
            <span className="font-mono-num">
              {groupedFolders.length} thư mục / nhóm quy trình
            </span>
            <button
              type="button"
              onClick={toggleAllGroups}
              className="font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
            >
              {allExpanded ? 'Thu gọn tất cả' : 'Mở tất cả'}
            </button>
          </div>

          <div className="space-y-2">
            {groupedFolders.map(({ key, title, items, hdCount }) => {
              const isOpen = openGroups.has(key);
              const mainCount = items.filter(isMainQtDoc).length;
              return (
                <section
                  key={key}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroup(key)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      {isOpen ? (
                        <FolderOpen className="w-4 h-4 text-[#1e3a8a] dark:text-[#8ca8f0] shrink-0" />
                      ) : (
                        <Folder className="w-4 h-4 text-[#1e3a8a] dark:text-[#8ca8f0] shrink-0" />
                      )}
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {title}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-xs font-mono-num text-slate-500 dark:text-slate-400">
                      {hdCount > 0 && (
                        <span className="hidden sm:inline font-sans text-[11px] text-amber-700 dark:text-amber-400">
                          {mainCount > 0 ? `${mainCount} QT · ` : ''}
                          {hdCount} HD con
                        </span>
                      )}
                      <span className="inline-flex items-center justify-center min-w-[26px] h-5 px-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px]">
                        {items.length}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/70 py-1">
                      {items.map((d) =>
                        renderDocRow(d, { nested: isSubInstruction(d) && items.length > 1 })
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Edit Doc Modal */}
      {editingDoc && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Sửa thông tin tài liệu
              </h3>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <label className="block text-xs text-slate-500">
                Tên file
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs text-slate-500">
                  Mục
                  <select
                    value={editKind}
                    onChange={(e) => setEditKind(e.target.value as DocKind)}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="qt">Quy trình / HD</option>
                    <option value="bm">Biểu mẫu</option>
                  </select>
                </label>

                <label className="block text-xs text-slate-500">
                  Nhóm / QT cha (vd: QT10)
                  <input
                    value={editFolder}
                    onChange={(e) => setEditFolder(e.target.value)}
                    placeholder="QT10"
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              <label className="block text-xs text-slate-500">
                Công đoạn liên quan
                <input
                  list="doc-stage-options"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="VD: May, Đóng gói, QA/Audit"
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
                <datalist id="doc-stage-options">
                  {(Object.keys(GARMENT_STAGES) as GarmentStage[]).map((st) => (
                    <option key={st} value={st} />
                  ))}
                </datalist>
              </label>
            </div>

            <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleRemove(editingDoc)}
                className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold ${
                  armedDeleteId === editingDoc.id
                    ? 'bg-red-600 text-white'
                    : 'text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {armedDeleteId === editingDoc.id ? 'Bấm lần nữa để xóa' : 'Xóa'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] text-xs font-semibold"
                >
                  Lưu
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
