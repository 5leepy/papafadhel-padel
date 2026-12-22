"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound, ShieldAlert, Unlock } from "lucide-react";
import { apiAdminReopenSession } from "@/lib/api-client";
import { ModalDialog } from "./ModalDialog";

interface AdminReopenModalProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  sessionTitle: string;
  onReopened: () => Promise<void> | void;
}

export function AdminReopenModal({
  open,
  onClose,
  sessionId,
  sessionTitle,
  onReopened,
}: AdminReopenModalProps) {
  const [adminPin, setAdminPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resetAndClose = () => {
    setAdminPin("");
    setShowPin(false);
    setErrorMsg(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!adminPin.trim()) {
      setErrorMsg("Masukkan Master PIN Admin.");
      return;
    }

    setSubmitting(true);
    try {
      await apiAdminReopenSession(sessionId, adminPin.trim());
      toast.success("Sesi dibuka kembali oleh Admin");
      resetAndClose();
      await onReopened();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membuka sesi."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={resetAndClose}
      title="Buka Paksa Sesi"
      subtitle={`Akses Admin • "${sessionTitle}"`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3.5 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-relaxed">
            Sesi ini sudah melewati batas koreksi{" "}
            <strong className="text-white">H+1 (24 jam)</strong> dan terkunci
            dari PIN Sesi. Membuka kembali akan mengaktifkan sesi agar skor bisa
            dikoreksi.
          </p>
        </div>

        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
            <KeyRound className="h-3.5 w-3.5 text-[#D4FF00]" />
            Master PIN Admin
          </label>
          <div className="relative">
            <input
              type={showPin ? "text" : "password"}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="current-password"
              enterKeyHint="done"
              value={adminPin}
              onChange={(e) => setAdminPin(e.target.value)}
              placeholder="Masukkan Master PIN..."
              autoFocus
              className="w-full rounded-xl border border-white/10 bg-[#070B14] py-2.5 pl-3.5 pr-10 font-mono text-base text-white placeholder-[#64748B] focus:border-[#D4FF00] focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={() => setShowPin((prev) => !prev)}
              aria-label={showPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#64748B] transition hover:text-white"
            >
              {showPin ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {errorMsg && (
          <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
            {errorMsg}
          </p>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={resetAndClose}
            className="flex-1 rounded-xl border border-white/10 py-2.5 text-xs font-bold text-[#8B9BB4] transition hover:text-white"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#D4FF00] py-2.5 text-xs font-black uppercase tracking-wider text-[#070B14] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
          >
            <Unlock className="h-3.5 w-3.5" />
            {submitting ? "Membuka..." : "Buka Sesi"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
