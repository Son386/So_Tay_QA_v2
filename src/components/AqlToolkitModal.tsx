import React, { useMemo, useState } from 'react';
import { X, Calculator, Ruler, Droplets, CheckCircle2, XCircle, Plus, Minus } from 'lucide-react';
import type { AqlLevel, AqlValue, CustomerAqlProfile, ToolkitReading } from '../types';
import {
  AQL_LEVELS,
  AQL_VALUES,
  MELON_AQL_TABLE,
  SPECIAL_LEVEL_TABLE,
  evaluateAql,
  lookupAqlRow,
  lookupSpecialLevel,
} from '../data/aql';
import { TOLERANCE_REF } from '../data/defects';
import { dmy, formatNum, genId, statusBadgeClass, today } from '../utils/format';

interface AqlToolkitModalProps {
  profiles: CustomerAqlProfile[];
  readings: ToolkitReading[];
  customers: string[];
  initialLot?: number;
  initialCustomer?: string;
  onAddReading: (r: ToolkitReading) => void;
  onDeleteReading: (id: string) => void;
  onUpdateProfiles: (profiles: CustomerAqlProfile[]) => void;
  onClose: () => void;
}

type ToolTab = 'aql' | 'table' | 'pocket';

export const AqlToolkitModal: React.FC<AqlToolkitModalProps> = ({
  profiles,
  readings,
  customers,
  initialLot = 1850,
  initialCustomer = 'Melon Fashion Group',
  onAddReading,
  onDeleteReading,
  onUpdateProfiles,
  onClose,
}) => {
  const [tab, setTab] = useState<ToolTab>('aql');
  const [selectedProfile, setSelectedProfile] = useState<string>(initialCustomer);
  const activeProfile = useMemo(
    () => profiles.find((p) => p.customer === selectedProfile) ?? profiles[0],
    [profiles, selectedProfile]
  );

  const [lotQty, setLotQty] = useState<string>(String(initialLot));
  const [level, setLevel] = useState<AqlLevel>(activeProfile?.level ?? 'II');
  const [majorAql, setMajorAql] = useState<AqlValue>(activeProfile?.major ?? '2.5');
  const [minorAql, setMinorAql] = useState<AqlValue>(activeProfile?.minor ?? '4.0');
  const [critFound, setCritFound] = useState(0);
  const [majFound, setMajFound] = useState(0);
  const [minFound, setMinFound] = useState(0);

  // cm <-> inch converter
  const [cmVal, setCmVal] = useState('50');
  const [inVal, setInVal] = useState((50 / 2.54).toFixed(2));

  // Quick meter reading form
  const [readKind, setReadKind] = useState<ToolkitReading['kind']>('Độ ẩm');
  const [readStyle, setReadStyle] = useState('');
  const [readCustomer, setReadCustomer] = useState(initialCustomer || customers[0] || '');
  const [readVal, setReadVal] = useState('');
  const [readStatus, setReadStatus] = useState<ToolkitReading['status']>('Đạt');
  const [readNote, setReadNote] = useState('');

  const lotNum = Math.max(0, Number(lotQty) || 0);
  const activeRow = useMemo(() => lookupAqlRow(lotNum), [lotNum]);
  const specialRow = useMemo(() => lookupSpecialLevel(lotNum), [lotNum]);
  const evalResult = useMemo(
    () =>
      evaluateAql({
        qty: lotNum,
        level,
        criticalAql: '0',
        majorAql,
        minorAql,
        criticalFound: critFound,
        majorFound: majFound,
        minorFound: minFound,
      }),
    [lotNum, level, majorAql, minorAql, critFound, majFound, minFound]
  );

  const handlePickProfile = (name: string) => {
    setSelectedProfile(name);
    const p = profiles.find((x) => x.customer === name);
    if (p) {
      setLevel(p.level);
      setMajorAql(p.major);
      setMinorAql(p.minor);
    }
  };

  const handleSaveProfile = () => {
    if (!selectedProfile) return;
    const exists = profiles.some((p) => p.customer === selectedProfile);
    const next = exists
      ? profiles.map((p) =>
          p.customer === selectedProfile ? { ...p, level, major: majorAql, minor: minorAql } : p
        )
      : [
          ...profiles,
          { customer: selectedProfile, level, critical: '0' as const, major: majorAql, minor: minorAql },
        ];
    onUpdateProfiles(next);
  };

  const handleCmChange = (v: string) => {
    setCmVal(v);
    const n = parseFloat(v);
    setInVal(Number.isFinite(n) ? (n / 2.54).toFixed(2) : '');
  };

  const handleInChange = (v: string) => {
    setInVal(v);
    const n = parseFloat(v);
    setCmVal(Number.isFinite(n) ? (n * 2.54).toFixed(1) : '');
  };

  const handleSaveReading = (e: React.FormEvent) => {
    e.preventDefault();
    if (!readVal.trim()) return;
    onAddReading({
      id: genId('rd'),
      date: today(),
      kind: readKind,
      customer: readCustomer,
      style: readStyle.trim(),
      value: readVal.trim(),
      status: readStatus,
      note: readNote.trim(),
    });
    setReadVal('');
    setReadNote('');
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="w-full sm:max-w-4xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#151c28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Công cụ QA bỏ túi & Bảng AQL
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Theo bảng 2.1 Melon Fashion Group (MIL-STD 105D / ISO 2859 / BS6001)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 flex gap-1 overflow-x-auto">
          {[
            { id: 'aql', label: 'Tính & Chấm AQL', icon: Calculator },
            { id: 'table', label: 'Bảng tra Melon 2.1', icon: Ruler },
            { id: 'pocket', label: 'cm/inch · Độ ẩm · Dò kim', icon: Droplets },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as ToolTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                tab === id
                  ? 'bg-[#1e3a8a] text-white dark:bg-[#8ca8f0] dark:text-[#0e1424]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'aql' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="block text-xs text-slate-500 dark:text-slate-400">
                  Khách hàng (bộ mức AQL)
                  <select
                    value={selectedProfile}
                    onChange={(e) => handlePickProfile(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {profiles.map((p) => (
                      <option key={p.customer} value={p.customer}>
                        {p.customer} ({p.level} · {p.major}/{p.minor})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs text-slate-500 dark:text-slate-400">
                  Số lượng lô hàng (sp)
                  <input
                    type="number"
                    min={1}
                    value={lotQty}
                    onChange={(e) => setLotQty(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="block text-xs text-slate-500 dark:text-slate-400">
                  General Level
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as AqlLevel)}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {AQL_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        Level {l} {l === 'II' ? '(Chuẩn)' : l === 'I' ? '(Giảm)' : '(Chặt)'}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-xs text-slate-500 dark:text-slate-400">
                    Major AQL
                    <select
                      value={majorAql}
                      onChange={(e) => setMajorAql(e.target.value as AqlValue)}
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                    >
                      {AQL_VALUES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs text-slate-500 dark:text-slate-400">
                    Minor AQL
                    <select
                      value={minorAql}
                      onChange={(e) => setMinorAql(e.target.value as AqlValue)}
                      className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                    >
                      {AQL_VALUES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {activeRow?.isExtension
                    ? 'Lưu ý: Lô ≤ 50 sp đang hiển thị mức tham khảo mở rộng ISO 2859-1.'
                    : 'Đang dùng chính xác dòng từ bảng 2.1 Melon Fashion Group.'}
                </span>
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  className="text-xs font-semibold text-[#1e3a8a] dark:text-[#8ca8f0] hover:underline"
                >
                  Lưu làm mức mặc định cho {selectedProfile}
                </button>
              </div>

              {evalResult && (
                <>
                  {/* Result Banner */}
                  <div
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
                      evalResult.overallPass
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950 dark:bg-emerald-950/40 dark:border-emerald-800/70 dark:text-emerald-100'
                        : 'bg-red-50 border-red-200 text-red-950 dark:bg-red-950/40 dark:border-red-800/70 dark:text-red-100'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {evalResult.overallPass ? (
                        <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-8 h-8 text-red-600 dark:text-red-400 shrink-0" />
                      )}
                      <div>
                        <div className="text-lg font-bold">
                          {evalResult.overallPass ? 'ĐẠT (PASS)' : 'KHÔNG ĐẠT (FAIL)'}
                        </div>
                        <div className="text-xs opacity-85 font-mono-num">
                          Lấy mẫu: {formatNum(evalResult.sampleQty)} sp · Mã {evalResult.codeLetter} · Tỷ lệ lỗi{' '}
                          {evalResult.defectRate.toFixed(1)}% ({evalResult.totalDefects}/{evalResult.sampleQty})
                        </div>
                      </div>
                    </div>
                    {specialRow && (
                      <div className="text-xs text-right opacity-85">
                        <div className="font-semibold">Mẫu đặc biệt (đo POM / test)</div>
                        <div className="font-mono-num">
                          S-1: {specialRow.S1} · S-2: {specialRow.S2} · S-3: {specialRow.S3} · S-4:{' '}
                          {specialRow.S4}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Interactive Counters */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        label: 'Critical (AQL 0)',
                        ac: evalResult.criticalAc,
                        pass: evalResult.criticalPass,
                        val: critFound,
                        set: setCritFound,
                        tone: 'text-red-700 dark:text-red-400',
                      },
                      {
                        label: `Major (AQL ${majorAql})`,
                        ac: evalResult.majorAc,
                        pass: evalResult.majorPass,
                        val: majFound,
                        set: setMajFound,
                        tone: 'text-amber-700 dark:text-amber-400',
                      },
                      {
                        label: `Minor (AQL ${minorAql})`,
                        ac: evalResult.minorAc,
                        pass: evalResult.minorPass,
                        val: minFound,
                        set: setMinFound,
                        tone: 'text-slate-700 dark:text-slate-300',
                      },
                    ].map((box) => (
                      <div
                        key={box.label}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3.5"
                      >
                        <div className="flex items-center justify-between text-xs mb-2">
                          <span className={`font-semibold ${box.tone}`}>{box.label}</span>
                          <span className="font-mono-num text-slate-500 dark:text-slate-400">
                            Ac ≤ {box.ac} / Re ≥ {box.ac + 1}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => box.set(Math.max(0, box.val - 1))}
                            className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700"
                            aria-label={`Giảm ${box.label}`}
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <div className="text-center">
                            <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                              {box.val}
                            </div>
                            <div
                              className={`text-[11px] font-semibold ${
                                box.pass
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-red-700 dark:text-red-400'
                              }`}
                            >
                              {box.pass ? 'Đạt' : 'Vượt ngưỡng'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => box.set(box.val + 1)}
                            className="w-11 h-11 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-700"
                            aria-label={`Tăng ${box.label}`}
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {tab === 'table' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  2.1 Acceptable Quality of General Levels (Melon Fashion Group)
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Lô đang kiểm:</span>
                  <input
                    type="number"
                    min={1}
                    value={lotQty}
                    onChange={(e) => setLotQty(e.target.value)}
                    className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono-num text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs border-collapse font-mono-num">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200">
                      <th rowSpan={2} className="border border-slate-200 dark:border-slate-700 px-2 py-2 text-left whitespace-nowrap">
                        Số lượng lô (sp)
                      </th>
                      <th colSpan={3} className="border border-slate-200 dark:border-slate-700 px-2 py-1.5">
                        Cỡ mẫu (Level)
                      </th>
                      {AQL_VALUES.map((v) => (
                        <th
                          key={v}
                          colSpan={3}
                          className="border border-slate-200 dark:border-slate-700 px-2 py-1.5 whitespace-nowrap"
                        >
                          AQL {v}
                        </th>
                      ))}
                    </tr>
                    <tr className="bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300">
                      {AQL_LEVELS.map((l) => (
                        <th
                          key={`s-${l}`}
                          className={`border border-slate-200 dark:border-slate-700 px-1.5 py-1 ${
                            l === 'II' ? 'bg-[#fef3b8] dark:bg-[#493e12] font-bold' : ''
                          }`}
                        >
                          {l}
                        </th>
                      ))}
                      {AQL_VALUES.flatMap((v) =>
                        AQL_LEVELS.map((l) => (
                          <th
                            key={`${v}-${l}`}
                            className={`border border-slate-200 dark:border-slate-700 px-1.5 py-1 ${
                              l === 'II' ? 'bg-[#fef3b8] dark:bg-[#493e12] font-bold' : ''
                            }`}
                          >
                            {l}
                          </th>
                        ))
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {MELON_AQL_TABLE.filter((r) => !r.isExtension).map((row) => {
                      const isHit = activeRow?.label === row.label;
                      return (
                        <tr
                          key={row.label}
                          className={
                            isHit
                              ? 'bg-[#f6d354]/45 dark:bg-[#c9a628]/25 font-bold text-slate-950 dark:text-white'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                          }
                        >
                          <td className="border border-slate-200 dark:border-slate-700 px-2 py-1.5 whitespace-nowrap font-semibold">
                            {row.label}
                          </td>
                          {AQL_LEVELS.map((l) => (
                            <td
                              key={`sv-${l}`}
                              className={`border border-slate-200 dark:border-slate-700 px-1.5 py-1.5 text-center ${
                                l === 'II' && !isHit ? 'bg-[#fef9db] dark:bg-[#2c2610] font-semibold' : ''
                              }`}
                            >
                              {row.sample[l]}
                            </td>
                          ))}
                          {AQL_VALUES.flatMap((v) =>
                            AQL_LEVELS.map((l) => (
                              <td
                                key={`ac-${v}-${l}`}
                                className={`border border-slate-200 dark:border-slate-700 px-1.5 py-1.5 text-center ${
                                  l === 'II' && !isHit ? 'bg-[#fef9db] dark:bg-[#2c2610] font-semibold' : ''
                                }`}
                              >
                                {row.ac[v][l]}
                              </td>
                            ))
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Các ô số là <b>số lỗi tối đa cho phép (Ac)</b>. Nếu số lỗi ≥ Ac + 1 thì <b>Không đạt (Re)</b>.
                Cột tô vàng là Level II tiêu chuẩn giống bảng gốc bạn gửi.
              </p>
            </div>
          )}

          {tab === 'pocket' && (
            <div className="space-y-6">
              {/* cm <-> inch */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Đổi nhanh cm ↔ inch
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs text-slate-500 dark:text-slate-400">
                      Centimet (cm)
                      <input
                        type="number"
                        step="0.1"
                        value={cmVal}
                        onChange={(e) => handleCmChange(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-base font-mono-num text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <label className="block text-xs text-slate-500 dark:text-slate-400">
                      Inch (")
                      <input
                        type="number"
                        step="0.01"
                        value={inVal}
                        onChange={(e) => handleInChange(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-base font-mono-num text-slate-900 dark:text-slate-100"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {[
                      ['1/4"', 0.6],
                      ['3/8"', 1.0],
                      ['1/2"', 1.3],
                      ['3/4"', 1.9],
                      ['1"', 2.54],
                    ].map(([lbl, cm]) => (
                      <button
                        key={lbl as string}
                        type="button"
                        onClick={() => handleCmChange(String(cm))}
                        className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-mono-num"
                      >
                        {lbl} = {cm}cm
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tolerance table */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
                    Dung sai đo thông số cơ bản
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {TOLERANCE_REF.map((row) => (
                      <div
                        key={row.part}
                        className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-1 last:border-0"
                      >
                        <span className="text-slate-700 dark:text-slate-300">{row.part}</span>
                        <span className="font-mono-num text-slate-500 dark:text-slate-400">
                          {row.tolCm} · {row.tolIn}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Moisture / Metal detector / SPI quick log */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Nhật ký kiểm Độ ẩm / Dò kim / SPI / Lực kéo cúc
                </div>
                <form onSubmit={handleSaveReading} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                  <select
                    value={readKind}
                    onChange={(e) => setReadKind(e.target.value as ToolkitReading['kind'])}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="Độ ẩm">Độ ẩm (%)</option>
                    <option value="Dò kim">Dò kim</option>
                    <option value="SPI">SPI (mũi/inch)</option>
                    <option value="Pull test">Pull test (cúc)</option>
                  </select>
                  <input
                    placeholder="Khách hàng"
                    value={readCustomer}
                    onChange={(e) => setReadCustomer(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    placeholder="Mã hàng"
                    value={readStyle}
                    onChange={(e) => setReadStyle(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    placeholder="Kết quả (vd: 12.5%)"
                    value={readVal}
                    onChange={(e) => setReadVal(e.target.value)}
                    required
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                  />
                  <select
                    value={readStatus}
                    onChange={(e) => setReadStatus(e.target.value as ToolkitReading['status'])}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="Đạt">Đạt</option>
                    <option value="Cảnh báo">Cảnh báo</option>
                    <option value="Không đạt">Không đạt</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#1e3a8a] dark:bg-[#8ca8f0] text-white dark:text-[#0e1424] px-3 py-2 text-xs font-semibold hover:opacity-90"
                  >
                    Ghi nhận
                  </button>
                </form>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {readings.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">Chưa có bản ghi đo kiểm nào.</p>
                  ) : (
                    readings.slice(0, 12).map((r) => (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num text-slate-500">{dmy(r.date)}</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{r.kind}</span>
                          {r.customer && <span className="text-slate-600 dark:text-slate-400">· {r.customer}</span>}
                          {r.style && <span className="font-mono-num text-slate-600 dark:text-slate-400">· {r.style}</span>}
                          <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                            {r.value}
                          </span>
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-medium ${statusBadgeClass(r.status)}`}>
                            {r.status}
                          </span>
                          {r.note && <span className="text-slate-500">— {r.note}</span>}
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteReading(r.id)}
                          className="text-slate-400 hover:text-red-600 text-[11px]"
                        >
                          Xóa
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
