"use client";

import { KeyRound } from "lucide-react";
import { PinKeypad } from "../ui/pin-keypad";
import { ResponsiveSheet } from "../ui/responsive-sheet";

interface PinUnlockSheetProps {
  open: boolean;
  onClose: () => void;
  pinInput: string;
  onPinInputChange: (val: string) => void;
  pinError: string | null;
  verifyingPin: boolean;
  onSubmitPin: (pin: string) => void;
}

export function PinUnlockSheet({
  open,
  onClose,
  pinInput,
  onPinInputChange,
  pinError,
  verifyingPin,
  onSubmitPin,
}: PinUnlockSheetProps) {
  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Buka Mode Pencatat"
      subtitle="Masukkan PIN 4 digit sesi ini untuk ikut catat skor"
    >
      <div className="space-y-4">
        <div className="flex flex-col items-center gap-3 py-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
            <KeyRound className="h-3.5 w-3.5 text-[#D4FF00]" />
            {verifyingPin ? "Memeriksa PIN..." : "PIN Sesi (4 Digit)"}
          </p>

          {open && (
            <PinKeypad
              value={pinInput}
              length={4}
              disabled={verifyingPin}
              hasError={Boolean(pinError)}
              onChange={onPinInputChange}
              onComplete={onSubmitPin}
            />
          )}
        </div>

        {pinError && (
          <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-center text-xs font-semibold text-rose-300">
            {pinError}
          </p>
        )}
      </div>
    </ResponsiveSheet>
  );
}
