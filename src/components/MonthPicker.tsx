import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { pad, today } from '../utils/format';

interface MonthPickerProps {
  /** YYYY-MM string */
  value: string;
  onChange: (next: string) => void;
  /** Optional set of YYYY-MM keys that have records, shown as tiny indicator dots */
  activeMonths?: Set<string>;
  ariaLabel?: string;
  className?: string;
}

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const MonthPicker: React.FC<MonthPickerProps> = ({
  value,
  onChange,
  activeMonths,
  ariaLabel = 'Chọn tháng',
  className = '',
}) => {
  const safeVal = /^\d{4}-\d{2}$/.test(value) ? value : today().slice(0, 7);
  const selectedYear = Number(safeVal.slice(0, 4));
  const selectedMonth = Number(safeVal.slice(5, 7));

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(selectedYear);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setViewYear(selectedYear);
  }, [selectedYear, open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const stepMonth = (delta: number) => {
    const d = new Date(selectedYear, selectedMonth - 1 + delta, 1);
    onChange(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };

  const thisMonthKey = today().slice(0, 7);

  return (
    <div ref={rootRef} className={`relative inline-flex items-center ${className}`}>
      <div className="inline-flex items-center w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151c28] text-slate-900 dark:text-slate-100 overflow-hidden">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          aria-label="Tháng trước"
          className="px-2 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={ariaLabel}
          aria-expanded={open}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-sm font-semibold font-mono-num whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <Calendar className="w-3.5 h-3.5 text-[#1e3a8a] dark:text-[#8ca8f0] shrink-0" />
          <span>
            Tháng {pad(selectedMonth)}/{selectedYear}
          </span>
        </button>

        <button
          type="button"
          onClick={() => stepMonth(1)}
          aria-label="Tháng sau"
          className="px-2 py-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Lịch chọn tháng"
          className="absolute left-0 top-full mt-1.5 z-50 w-64 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151c28] shadow-2xl p-3 space-y-2.5"
        >
          {/* Year switcher */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => setViewYear((y) => y - 1)}
              aria-label="Năm trước"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold font-mono-num text-slate-900 dark:text-slate-100">
              Năm {viewYear}
            </span>
            <button
              type="button"
              onClick={() => setViewYear((y) => y + 1)}
              aria-label="Năm sau"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 3x4 month grid */}
          <div className="grid grid-cols-3 gap-1.5">
            {MONTHS.map((m) => {
              const key = `${viewYear}-${pad(m)}`;
              const isSelected = key === safeVal;
              const isCurrent = key === thisMonthKey;
              const hasData = activeMonths?.has(key);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onChange(key);
                    setOpen(false);
                  }}
                  className={`relative h-10 rounded-xl text-xs font-semibold font-mono-num transition-colors ${
                    isSelected
                      ? 'bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424]'
                      : isCurrent
                      ? 'border border-[#1e3a8a]/50 dark:border-[#8ca8f0]/50 text-[#1e3a8a] dark:text-[#9cb4f5] hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  Th {m}
                  {hasData && (
                    <span
                      className={`absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full ${
                        isSelected
                          ? 'bg-white dark:bg-[#0e1424]'
                          : 'bg-emerald-500 dark:bg-emerald-400'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            {activeMonths && activeMonths.size > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Có dữ liệu
              </span>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => {
                onChange(thisMonthKey);
                setOpen(false);
              }}
              className="font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
            >
              Tháng này
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
