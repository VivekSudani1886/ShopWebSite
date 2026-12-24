'use client';

import { useState, useMemo } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X, Check } from 'lucide-react';

interface DateRangeCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  fromDate: string; // YYYY-MM-DD or ''
  toDate: string;   // YYYY-MM-DD or ''
  onApply: (from: string, to: string) => void;
  isGu?: boolean;
}

const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAYS_EN = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WEEKDAYS_GU = ['રવિ', 'સોમ', 'મંગળ', 'બુધ', 'ગુરુ', 'શુક્ર', 'શનિ'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toYMD(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getTodayIST(): { ymd: string; year: number; month: number } {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth();
  const day = ist.getUTCDate();
  return { ymd: toYMD(year, month, day), year, month };
}

function formatReadableDate(ymd: string): string {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  return `${pad2(d)} ${MONTH_NAMES_EN[m - 1]?.slice(0, 3)} ${y}`;
}

export default function DateRangeCalendarModal({
  isOpen,
  onClose,
  fromDate,
  toDate,
  onApply,
  isGu = false,
}: DateRangeCalendarModalProps) {
  const today = useMemo(() => getTodayIST(), []);

  const initialAnchor = useMemo(() => {
    if (fromDate) {
      const [y, m] = fromDate.split('-').map(Number);
      if (y && m) return { year: y, month: m - 1 };
    }
    return { year: today.year, month: today.month };
  }, [fromDate, today]);

  const [viewYear, setViewYear] = useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState(initialAnchor.month);
  const [draftFrom, setDraftFrom] = useState(fromDate);
  const [draftTo, setDraftTo] = useState(toDate);

  if (!isOpen) return null;

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleDayClick = (ymd: string) => {
    if (!draftFrom || (draftFrom && draftTo)) {
      setDraftFrom(ymd);
      setDraftTo('');
    } else {
      if (ymd < draftFrom) {
        setDraftTo(draftFrom);
        setDraftFrom(ymd);
      } else {
        setDraftTo(ymd);
      }
    }
  };

  const applyPreset = (daysBack: number) => {
    const end = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    const start = new Date(end.getTime() - daysBack * 24 * 60 * 60 * 1000);
    const sYmd = toYMD(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
    const eYmd = toYMD(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
    setDraftFrom(sYmd);
    setDraftTo(eYmd);
    setViewYear(end.getUTCFullYear());
    setViewMonth(end.getUTCMonth());
  };

  const applyLastMonth = () => {
    const m = today.month === 0 ? 11 : today.month - 1;
    const y = today.month === 0 ? today.year - 1 : today.year;
    const lastDay = new Date(y, m + 1, 0).getDate();
    setDraftFrom(toYMD(y, m, 1));
    setDraftTo(toYMD(y, m, lastDay));
    setViewYear(y);
    setViewMonth(m);
  };

  const cells: Array<{ day: number; ymd: string } | null> = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, ymd: toYMD(viewYear, viewMonth, d) });
  }

  const effectiveTo = draftTo || draftFrom;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-2xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/90">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {isGu ? 'તારીખ પસંદ કરો' : 'Select Date Range'}
              </h3>
              <p className="text-[10.5px] font-medium text-slate-500">
                {!draftFrom
                  ? isGu ? 'શરૂઆતની તારીખ પસંદ કરો' : 'Tap start date'
                  : !draftTo
                    ? isGu ? 'અંતિમ તારીખ પસંદ કરો' : 'Tap end date (or Apply for 1 day)'
                    : `${formatReadableDate(draftFrom)} → ${formatReadableDate(draftTo)}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Selected Range Summary Cards */}
          <div className="grid grid-cols-2 gap-2">
            <div className={`rounded-xl border px-3 py-2 ${draftFrom ? 'border-blue-300 bg-blue-50/60' : 'border-slate-200 bg-slate-50'}`}>
              <span className="block text-[9.5px] font-extrabold uppercase text-slate-400">
                {isGu ? 'શરૂઆત (From)' : 'From'}
              </span>
              <span className="text-xs font-extrabold text-slate-900 font-mono">
                {formatReadableDate(draftFrom)}
              </span>
            </div>
            <div className={`rounded-xl border px-3 py-2 ${effectiveTo ? 'border-blue-300 bg-blue-50/60' : 'border-slate-200 bg-slate-50'}`}>
              <span className="block text-[9.5px] font-extrabold uppercase text-slate-400">
                {isGu ? 'સુધી (To)' : 'To'}
              </span>
              <span className="text-xs font-extrabold text-slate-900 font-mono">
                {formatReadableDate(effectiveTo)}
              </span>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => applyPreset(6)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700 text-[10.5px] font-bold text-slate-700 whitespace-nowrap cursor-pointer"
            >
              {isGu ? 'છેલ્લા 7 દિવસ' : 'Last 7 Days'}
            </button>
            <button
              type="button"
              onClick={() => applyPreset(29)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700 text-[10.5px] font-bold text-slate-700 whitespace-nowrap cursor-pointer"
            >
              {isGu ? 'છેલ્લા 30 દિવસ' : 'Last 30 Days'}
            </button>
            <button
              type="button"
              onClick={applyLastMonth}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-700 text-[10.5px] font-bold text-slate-700 whitespace-nowrap cursor-pointer"
            >
              {isGu ? 'ગયો મહિનો' : 'Last Month'}
            </button>
          </div>

          {/* Month & Year Navigation */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-extrabold text-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {MONTH_NAMES_EN.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-extrabold text-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {Array.from({ length: 8 }, (_, idx) => today.year - 5 + idx).map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {(isGu ? WEEKDAYS_GU : WEEKDAYS_EN).map((wd) => (
              <div key={wd} className="py-1 text-[10px] font-extrabold uppercase text-slate-400">
                {wd}
              </div>
            ))}
          </div>

          {/* Calendar Day Grid */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }
              const isStart = draftFrom === cell.ymd;
              const isEnd = effectiveTo === cell.ymd;
              const isSelected = isStart || isEnd;
              const isInRange =
                Boolean(draftFrom && effectiveTo) && cell.ymd > draftFrom && cell.ymd < effectiveTo;
              const isToday = cell.ymd === today.ymd;

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  onClick={() => handleDayClick(cell.ymd)}
                  className={`relative h-9 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-sm font-extrabold'
                      : isInRange
                        ? 'bg-blue-50 text-blue-800 border border-blue-200/70'
                        : isToday
                          ? 'bg-slate-100 text-slate-900 border border-slate-300 font-extrabold'
                          : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{cell.day}</span>
                  {isToday && !isSelected && (
                    <span className="absolute bottom-1 w-1 h-1 rounded-full bg-blue-600" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-slate-100 bg-slate-50/80">
          <button
            type="button"
            onClick={() => {
              setDraftFrom('');
              setDraftTo('');
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
          >
            {isGu ? 'સાફ કરો' : 'Clear'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-600 cursor-pointer"
            >
              {isGu ? 'રદ કરો' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draftFrom, effectiveTo);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-extrabold text-white shadow-sm cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isGu ? 'લાગુ કરો' : 'Apply'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
