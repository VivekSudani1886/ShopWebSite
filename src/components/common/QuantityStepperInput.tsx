'use client';

import React, { useState, useEffect } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface QuantityStepperInputProps {
  quantity: number;
  onUpdateQuantity: (delta: number) => void;
  onSetQuantity?: (qty: number) => void;
  lang?: 'en' | 'gu';
  theme?: 'light' | 'emerald' | 'indigo' | 'violet' | 'dark' | 'orange';
  min?: number;
  max?: number;
  step?: number | 'any';
  ariaLabel?: string;
  className?: string;
}

/**
 * Universal, unified Quantity Stepper Input for Kuber Sales Agency.
 * - Single source of truth across Product Cards, Owner Live Bill, and Customer Cart Drawer.
 * - Supports hitting Backspace to completely clear the field and type large bulk numbers directly.
 * - Validates minimum 0.5 with multi-language toast warning.
 */
export default function QuantityStepperInput({
  quantity,
  onUpdateQuantity,
  onSetQuantity,
  lang = 'en',
  theme = 'light',
  min = 0.5,
  max = 99999,
  step = 'any',
  ariaLabel = 'Quantity',
  className = '',
}: QuantityStepperInputProps) {
  const [val, setVal] = useState<string>(String(quantity));

  useEffect(() => {
    setVal(String(quantity));
  }, [quantity]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setVal(raw);

    if (raw === '') return; // Allow user to backspace and clear field

    const parsed = parseFloat(raw);
    if (!isNaN(parsed) && parsed >= min) {
      if (onSetQuantity) {
        onSetQuantity(parsed);
      } else {
        onUpdateQuantity(parsed - quantity);
      }
    }
  };

  const handleBlur = () => {
    const parsed = parseFloat(val);
    if (val.trim() === '' || isNaN(parsed) || parsed < min) {
      toast.error(
        lang === 'gu'
          ? `ચેતવણી: લઘુત્તમ જથ્થો ${min} હોવો જોઈએ`
          : `Warning: Minimum quantity is ${min}`
      );
      const fallback = 1;
      setVal(String(fallback));
      if (onSetQuantity) {
        onSetQuantity(fallback);
      } else {
        onUpdateQuantity(fallback - quantity);
      }
    } else {
      setVal(String(parsed));
      if (onSetQuantity) {
        onSetQuantity(parsed);
      } else {
        onUpdateQuantity(parsed - quantity);
      }
    }
  };

  const handleDecrement = () => {
    if (quantity <= 1) {
      onUpdateQuantity(-1);
    } else {
      const next = Math.max(min, quantity - 1);
      if (onSetQuantity) {
        onSetQuantity(next);
      } else {
        onUpdateQuantity(-1);
      }
    }
  };

  const handleIncrement = () => {
    const next = quantity + 1;
    if (onSetQuantity) {
      onSetQuantity(next);
    } else {
      onUpdateQuantity(1);
    }
  };

  if (theme === 'emerald' || theme === 'indigo' || theme === 'violet' || theme === 'dark' || theme === 'orange') {
    const bgClass =
      theme === 'orange'
        ? 'bg-orange-600'
        : theme === 'dark'
        ? 'bg-slate-900'
        : theme === 'violet'
        ? 'bg-violet-600'
        : theme === 'indigo'
        ? 'bg-indigo-600'
        : 'bg-emerald-600';
    const hoverClass =
      theme === 'orange'
        ? 'hover:bg-orange-700/80'
        : theme === 'dark'
        ? 'hover:bg-slate-700'
        : theme === 'violet'
        ? 'hover:bg-violet-700/80'
        : theme === 'indigo'
        ? 'hover:bg-indigo-700/80'
        : 'hover:bg-emerald-700/80';
    const inputBorderClass =
      theme === 'orange'
        ? 'border-orange-300 hover:border-orange-600'
        : theme === 'dark'
        ? 'border-slate-500 hover:border-slate-300'
        : theme === 'violet'
        ? 'border-violet-300 hover:border-violet-600'
        : theme === 'indigo'
        ? 'border-indigo-300 hover:border-indigo-600'
        : 'border-emerald-300 hover:border-emerald-600';

    return (
      <div
        className={`h-6 sm:h-7 md:h-7.5 min-w-[66px] sm:min-w-[84px] md:min-w-[92px] rounded-md sm:rounded-lg ${bgClass} text-white inline-flex items-center justify-between px-0.5 sm:px-1 gap-0.5 sm:gap-1 shadow-sm shrink-0 ${className}`}
      >
        <button
          type="button"
          onClick={handleDecrement}
          className={`w-5 h-5 sm:w-5.5 sm:h-5.5 rounded flex items-center justify-center ${hoverClass} active:scale-90 transition-all cursor-pointer shrink-0`}
          aria-label="Decrease quantity"
        >
          {quantity <= 1 ? <Trash2 className="w-3 h-3 text-white" /> : <Minus className="w-3 h-3 stroke-[2.5]" />}
        </button>

        <input
          type="number"
          step={step}
          min={min}
          max={max}
          value={val}
          onChange={handleChange}
          onBlur={handleBlur}
          onFocus={(e) => e.target.select()}
          className={`w-7 sm:w-10 md:w-12 h-4.5 sm:h-5.5 md:h-6 text-center font-black text-[10.5px] sm:text-xs md:text-sm tabular-nums leading-none bg-white text-slate-950 border ${inputBorderClass} rounded shadow-inner focus:outline-none focus:ring-1 focus:ring-white transition-all cursor-text [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ring-1 ring-black/10 px-0`}
          aria-label={ariaLabel}
          placeholder="1"
          title="Tap or click to edit quantity directly"
        />

        <button
          type="button"
          onClick={handleIncrement}
          className={`w-5 h-5 sm:w-5.5 sm:h-5.5 rounded flex items-center justify-center ${hoverClass} active:scale-90 transition-all cursor-pointer shrink-0`}
          aria-label="Increase quantity"
        >
          <Plus className="w-3 h-3 stroke-[2.5]" />
        </button>
      </div>
    );
  }

  // Standard Light Slate Theme (Billing Live Bill Panel & Cart Drawer)
  return (
    <div className={`flex items-center gap-1 bg-slate-50 border border-slate-300 rounded-lg p-0.5 shadow-2xs shrink-0 ${className}`}>
      <button
        type="button"
        onClick={handleDecrement}
        className="w-6 h-6 rounded flex items-center justify-center text-slate-600 hover:bg-white active:scale-95 transition-all cursor-pointer"
        aria-label="Decrease quantity"
      >
        {quantity <= 1 ? (
          <Trash2 className="w-3 h-3 text-red-500" />
        ) : (
          <Minus className="w-3 h-3" />
        )}
      </button>

      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={val}
        onChange={handleChange}
        onBlur={handleBlur}
        onFocus={(e) => e.target.select()}
        className="w-12 sm:w-14 text-center font-black text-slate-950 text-xs tabular-nums bg-white border border-slate-300 focus:border-blue-500 rounded py-0.5 px-0.5 focus:outline-none focus:ring-2 focus:ring-blue-500/20 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none cursor-text shadow-inner"
        aria-label={ariaLabel}
        placeholder="1"
      />

      <button
        type="button"
        onClick={handleIncrement}
        className="w-6 h-6 rounded flex items-center justify-center bg-blue-50 text-blue-700 hover:bg-blue-100 active:scale-95 transition-all cursor-pointer"
        aria-label="Increase quantity"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
