"use client";

import { KeyRound } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "../ui/input-otp";
import { ResponsiveSheet } from "../ui/responsive-sheet";

interface PinUnlockSheetProps {
  open: boolean;
  onClose: () => void;
  pinInput: string;
  onPinInputChange: (val: string) => void;
  pinError: string | null;
  verifyingPin: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function PinUnlockSheet({
  open,
  onClose,
  pinInput,
  onPinInputChange,
  pinError,
  verifyingPin,
  onSubmit,
}: PinUnlockSheetProps) {
  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Buka Mode Pencatat"
      subtitle="Masukkan PIN 4 digit sesi ini untuk ikut catat skor"
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="flex flex-col items-center gap-2.5 py-1">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
            <KeyRound className="h-3.5 w-3.5 text-[#D4FF00]" />
            PIN Sesi (4 Digit)
          </label>
          <InputOTP
            maxLength={4}
            value={pinInput}
            onChange={onPinInputChange}
            autoFocus
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} masked />
              <InputOTPSlot index={1} masked />
              <InputOTPSlot index={2} masked />
              <InputOTPSlot index={3} masked />
            </InputOTPGroup>
          </InputOTP>
        </div>

        {pinError && (
          <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-center text-xs font-semibold text-rose-300">
            {pinError}
          </p>
        )}

        <button
          type="submit"
          disabled={verifyingPin || pinInput.trim().length < 4}
          className="w-full rounded-xl bg-[#D4FF00] py-3 text-sm font-black uppercase tracking-wider text-[#070B14] transition active:scale-[0.98] disabled:opacity-40"
        >
          {verifyingPin ? "Memeriksa..." : "Aktifkan Mode Pencatat"}
        </button>
      </form>
    </ResponsiveSheet>
  );
}
