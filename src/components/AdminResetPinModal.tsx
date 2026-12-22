"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound, RefreshCw } from "lucide-react";
import { apiAdminResetSessionPin } from "@/lib/api-client";
import { generateSecurePin } from "@/lib/pin-storage";
import { ModalDialog } from "./ModalDialog";

interface AdminResetPinModalProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  sessionTitle: string;
  onReset: (newPin: string) => void;
}

export function AdminResetPinModal({
  open,
  onClose,
  sessionId,
  sessionTitle,
  onReset,
}: AdminResetPinModalProps) {
  const [adminPin, setAdminPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [showAdminPin, setShowAdminPin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resetAndClose = () => {
    setAdminPin("");
    setNewPin("");
    setShowAdminPin(false);
    setErrorMsg(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanAdmin = adminPin.trim();
    const cleanNew = newPin.trim();

    if (!cleanAdmin) {
      setErrorMsg("Masukkan Master PIN Admin.");
      return;
    }
    if (!/^\d{4}$/.test(cleanNew)) {
      setErrorMsg("PIN sesi baru harus 4 digit angka.");
      return;
    }

    setSubmitting(true);
    try {
      await apiAdminResetSessionPin(sessionId, cleanNew, cleanAdmin);
      toast.success(`PIN sesi diganti ke ${cleanNew}`);
      resetAndClose();
      onReset(cleanNew);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengganti PIN sesi."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={resetAndClose}
      title="Reset PIN Sesi"
      subtitle={`Akses Admin • "${sessionTitle}"`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
            <KeyRound className="h-3.5 w-3.5 text-[#D4FF00]" />
            Master PIN Admin
          </label>
          <div className="relative">
            <input
              type={showAdminPin ? "text" : "password"}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="current-password"
              enterKeyHint="next"
              value={adminPin}
              onChange={(e) => setAdminPin(e.target.value)}
              placeholder="Masukkan Master PIN..."
              autoFocus
              className="w-full rounded-xl border border-white/10 bg-[#070B14] py-2.5 pl-3.5 pr-10 font-mono text-base text-white placeholder-[#64748B] focus:border-[#D4FF00] focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={() => setShowAdminPin((prev) => !prev)}
              aria-label={showAdminPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#64748B] transition hover:text-white"
            >
              {showAdminPin ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
            PIN Sesi Baru (4 Digit Angka)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              pattern="\d{4}"
              autoComplete="off"
              enterKeyHint="done"
              value={newPin}
              onChange={(e) =>
                setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              placeholder="Contoh: 4829"
              maxLength={4}
              className="w-full rounded-xl border border-white/10 bg-[#070B14] px-3.5 py-2.5 font-mono text-base font-bold tracking-[0.2em] text-[#D4FF00] placeholder:tracking-normal placeholder:text-[#64748B] focus:border-[#D4FF00] focus:outline-none sm:text-sm"
            />
            <button
              type="button"
              onClick={() => setNewPin(generateSecurePin())}
              title="Acak PIN baru"
              aria-label="Acak PIN baru"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#162033] text-[#8B9BB4] transition hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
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
            className="flex-1 rounded-xl bg-[#D4FF00] py-2.5 text-xs font-black uppercase tracking-wider text-[#070B14] transition hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
          >
            {submitting ? "Menyimpan..." : "Simpan PIN Baru"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
