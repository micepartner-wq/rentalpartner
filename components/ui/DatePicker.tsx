import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { buildMonthCells, todayDateInputValue } from '../../src/utils/postDate';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

const pad = (value: number) => String(value).padStart(2, '0');
const toValue = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;
const parseValue = (value: string) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : null;
};

export interface DatePickerProps {
  id?: string;
  /** YYYY-MM-DD */
  value: string;
  onChange: (value: string) => void;
  /** 이 날짜(YYYY-MM-DD) 이후는 선택할 수 없다. */
  max?: string;
  className?: string;
}

/** 날짜 하나를 고르는 달력. 브라우저 기본 달력 대신 사이트 디자인에 맞춰 직접 그린다. */
export const DatePicker: React.FC<DatePickerProps> = ({ id, value, onChange, max, className = '' }) => {
  const today = todayDateInputValue();
  const selected = parseValue(value);
  const base = selected ?? parseValue(today)!;

  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: base.year, month: base.month });
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggle = () => {
    if (!open) setView({ year: base.year, month: base.month });
    setOpen(prev => !prev);
  };

  const maxParts = max ? parseValue(max) : null;
  const atMaxMonth = Boolean(maxParts && (view.year > maxParts.year || (view.year === maxParts.year && view.month >= maxParts.month)));

  const moveMonth = (delta: number) => {
    setView(prev => {
      const index = prev.year * 12 + (prev.month - 1) + delta;
      return { year: Math.floor(index / 12), month: (index % 12) + 1 };
    });
  };

  const pick = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  const cells = buildMonthCells(view.year, view.month);
  const label = selected ? `${selected.year}년 ${selected.month}월 ${selected.day}일` : '날짜 선택';
  const todayDisabled = Boolean(max && today > max);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3 text-left text-sm font-semibold outline-none transition-colors ${open ? 'border-slate-900' : 'border-slate-300 hover:border-slate-400'} ${selected ? 'text-slate-900' : 'text-slate-400'}`}
      >
        <span>{label}</span>
        <Calendar size={16} className="shrink-0 text-slate-400" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="날짜 선택"
          className="absolute left-0 top-full z-40 mt-2 w-[19.5rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_12px_32px_rgba(15,23,42,0.16)]"
        >
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => moveMonth(-1)} aria-label="이전 달"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
              <ChevronLeft size={18} />
            </button>
            <span className="text-[15px] font-bold text-slate-900">{view.year}년 {view.month}월</span>
            <button type="button" onClick={() => moveMonth(1)} disabled={atMaxMonth} aria-label="다음 달"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent">
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center">
            {WEEKDAYS.map((weekday, index) => (
              <span key={weekday} className={`py-1.5 text-xs font-semibold ${index === 0 ? 'text-rose-400' : index === 6 ? 'text-blue-400' : 'text-slate-400'}`}>
                {weekday}
              </span>
            ))}
            {cells.map((day, index) => {
              if (day === null) return <span key={`blank-${index}`} />;
              const cellValue = toValue(view.year, view.month, day);
              const isSelected = cellValue === value;
              const isToday = cellValue === today;
              const disabled = Boolean(max && cellValue > max);
              const weekday = index % 7;
              return (
                <button
                  key={cellValue}
                  type="button"
                  disabled={disabled}
                  onClick={() => pick(cellValue)}
                  aria-pressed={isSelected}
                  aria-label={`${view.year}년 ${view.month}월 ${day}일`}
                  className={`mx-auto my-0.5 flex h-10 w-10 items-center justify-center rounded-full text-sm transition-colors ${
                    isSelected
                      ? 'bg-slate-900 font-bold text-white'
                      : disabled
                        ? 'cursor-not-allowed text-slate-300'
                        : `hover:bg-slate-100 ${isToday ? 'bg-slate-100 font-bold' : 'font-medium'} ${weekday === 0 ? 'text-rose-500' : weekday === 6 ? 'text-blue-500' : 'text-slate-800'}`
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex justify-end border-t border-slate-100 pt-3">
            <button type="button" disabled={todayDisabled} onClick={() => pick(today)}
              className="rounded-lg px-3 py-1.5 text-sm font-bold text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-30">
              오늘
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DatePicker;
