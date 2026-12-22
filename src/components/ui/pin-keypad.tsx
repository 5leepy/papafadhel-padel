"use client";

import { useEffect, useState } from "react";
import { Delete, Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface PinKeypadProps {
  value: string;
  length?: number;
  disabled?: boolean;
  hasError?: boolean;
  onChange: (next: string) => void;
  onComplete?: (pin: string) => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

export function PinKeypad({
  value,
  length = 4,
  disabled = false,
  hasError = false,
  onChange,
  onComplete,
}: PinKeypadProps) {
  const [showDigits, setShowDigits] = useState(false);

  const appendDigit = (digit: string) => {
    if (disabled || value.length >= length) return;
    const next = `${value}${digit}`.slice(0, length);
    onChange(next);
    if (next.length === length) {
      onComplete?.(next);
    }
  };

  const removeDigit = () => {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  useEffect(() => {
    if (disabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        if (value.length >= length) return;
        const next = `${value}${e.key}`.slice(0, length);
        onChange(next);
        if (next.length === length) {
          onComplete?.(next);
        }
      } else if (e.key === "Backspace") {
        e.preventDefault();
        if (value.length > 0) {
          onChange(value.slice(0, -1));
        }
      } else if (e.key === "Enter" && value.length === length) {
        e.preventDefault();
        onComplete?.(value);
      }
    };

    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const digits = (e.clipboardData?.getData("text") ?? "")
        .replace(/\D/g, "")
        .slice(0, length);
      if (!digits) return;
      e.preventDefault();
      onChange(digits);
      if (digits.length === length) {
        onComplete?.(digits);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("paste", handlePaste);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("paste", handlePaste);
    };
  }, [disabled, length, onChange, onComplete, value]);

  return (
    <div className="space-y-4">
      {/* PIN Slots */}
      <div
        className="flex items-center justify-center gap-2.5"
        role="group"
        aria-label={`PIN ${length} digit`}
      >
        {Array.from({ length }).map((_, idx) => {
          const char = value[idx];
          const isActive = !disabled && idx === value.length;
          return (
            <div
              key={idx}
              className={cn(
                "flex h-13 w-12 items-center justify-center rounded-xl border bg-[#070B14] font-mono text-xl font-black transition-all",
                hasError
                  ? "border-rose-500/60 text-rose-300"
                  : isActive
                    ? "border-[#D4FF00] text-[#D4FF00] ring-2 ring-[#D4FF00]/30 shadow-[0_0_16px_rgba(212,255,0,0.18)]"
                    : char
                      ? "border-[#D4FF00]/45 text-[#D4FF00]"
                      : "border-white/12 text-white/30"
              )}
            >
              {char ? (showDigits ? char : "•") : null}
            </div>
          );
        })}
      </div>

      {/* Custom Touch-Friendly Numpad */}
      <div className="mx-auto grid max-w-[276px] grid-cols-3 gap-2.5">
        {KEYS.map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => appendDigit(digit)}
            className="flex h-13 touch-manipulation select-none items-center justify-center rounded-2xl border border-white/[0.08] bg-[#162033] font-mono text-xl font-black text-white transition active:scale-95 active:border-[#D4FF00] active:bg-[#D4FF00] active:text-[#070B14] disabled:opacity-40"
          >
            {digit}
          </button>
        ))}

        <button
          type="button"
          disabled={disabled}
          onClick={() => setShowDigits((prev) => !prev)}
          aria-label={showDigits ? "Sembunyikan PIN" : "Lihat PIN"}
          title={showDigits ? "Sembunyikan PIN" : "Lihat PIN"}
          className="flex h-13 touch-manipulation select-none items-center justify-center rounded-2xl border border-white/[0.06] bg-[#070B14] text-[#8B9BB4] transition hover:text-white active:scale-95 disabled:opacity-40"
        >
          {showDigits ? (
            <EyeOff className="h-5 w-5" />
          ) : (
            <Eye className="h-5 w-5" />
          )}
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => appendDigit("0")}
          className="flex h-13 touch-manipulation select-none items-center justify-center rounded-2xl border border-white/[0.08] bg-[#162033] font-mono text-xl font-black text-white transition active:scale-95 active:border-[#D4FF00] active:bg-[#D4FF00] active:text-[#070B14] disabled:opacity-40"
        >
          0
        </button>

        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={removeDigit}
          aria-label="Hapus digit"
          title="Hapus digit"
          className="flex h-13 touch-manipulation select-none items-center justify-center rounded-2xl border border-white/[0.06] bg-[#070B14] text-[#94A3B8] transition hover:text-white active:scale-95 disabled:opacity-30"
        >
          <Delete className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
