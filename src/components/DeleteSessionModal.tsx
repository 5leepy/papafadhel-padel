"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, KeyRound, ShieldAlert, Trash2 } from "lucide-react";
import { apiDeleteSession, apiUpdateAdminPin } from "@/lib/api-client";
import { ModalDialog } from "./ModalDialog";

interface DeleteSessionModalProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  sessionTitle: string;
  onDeleted: () => void;
}

export function DeleteSessionModal({
  open,
  onClose,
  sessionId,
  sessionTitle,
  onDeleted,
}: DeleteSessionModalProps) {
  const [adminPin, setAdminPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Change Master PIN sub-view
  const [showChangePin, setShowChangePin] = useState(false);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [updatingPin, setUpdatingPin] = useState(false);

  const resetAndClose = () => {
    setAdminPin("");
    setShowPin(false);
    setErrorMsg(null);
    setShowChangePin(false);
    setCurrentPin("");
    setNewPin("");
    onClose();
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDeleting(true);
    try {
      await apiDeleteSession(sessionId, adminPin.trim());
      toast.success("Sesi dihapus permanen");
      resetAndClose();
      onDeleted();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menghapus sesi."
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleUpdateAdminPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setUpdatingPin(true);
    try {
      await apiUpdateAdminPin(newPin.trim(), currentPin.trim());
      setCurrentPin("");
      setNewPin("");
      setShowChangePin(false);
      toast.success("Master PIN Admin diperbarui");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mengganti Master PIN."
      );
    } finally {
      setUpdatingPin(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={resetAndClose}
      title="Hapus Sesi Permanen"
      subtitle="Hanya admin utama (Master PIN) yang bisa menghapus sesi"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>
            <p className="font-bold text-white">{sessionTitle}</p>
            <p className="mt-0.5 text-rose-200/80">
              Seluruh ronde, skor, dan data pemain khusus sesi ini akan dihapus
              permanen dan tidak bisa dikembalikan.
            </p>
          </div>
        </div>

        {!showChangePin ? (
          <form onSubmit={handleDelete} className="space-y-3.5">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
                <KeyRound className="h-3.5 w-3.5 text-rose-400" />
                Master PIN Admin
              </label>
              <div className="relative">
                <input
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value)}
                  placeholder="Masukkan Master PIN Admin"
                  className="w-full rounded-xl border border-white/10 bg-[#070B14] px-11 py-3 text-center font-mono text-lg font-bold tracking-[0.3em] text-white placeholder:text-xs placeholder:tracking-normal placeholder:text-[#64748B] focus:border-rose-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#8B9BB4] transition hover:text-white"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
                {errorMsg}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                autoFocus
                onClick={resetAndClose}
                className="rounded-xl border border-white/10 bg-[#162033] py-3 text-xs font-bold text-white transition hover:bg-white/15"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={deleting || !adminPin.trim()}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-3 text-xs font-extrabold text-white transition hover:bg-rose-500 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleting ? "Menghapus..." : "Hapus Sesi"}
              </button>
            </div>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setShowChangePin(true);
                }}
                className="text-[11px] font-semibold text-[#8B9BB4] underline underline-offset-2 hover:text-white"
              >
                Ganti Master PIN Admin
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleUpdateAdminPin} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                Master PIN Lama
              </label>
              <input
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="current-password"
                enterKeyHint="next"
                required
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                placeholder="PIN Admin sekarang"
                className="w-full rounded-xl border border-white/10 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white focus:border-[#D4FF00] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                Master PIN Baru (4–8 digit angka)
              </label>
              <input
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="new-password"
                enterKeyHint="done"
                required
                minLength={4}
                maxLength={8}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="PIN Admin baru rahasia"
                className="w-full rounded-xl border border-white/10 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white focus:border-[#D4FF00] focus:outline-none"
              />
            </div>

            {errorMsg && (
              <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
                {errorMsg}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setShowChangePin(false);
                }}
                className="rounded-xl border border-white/10 bg-[#162033] py-2.5 text-xs font-bold text-white transition hover:bg-white/15"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={updatingPin}
                className="rounded-xl bg-[#D4FF00] py-2.5 text-xs font-black text-[#070B14] disabled:opacity-40"
              >
                {updatingPin ? "Menyimpan..." : "Simpan PIN Baru"}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalDialog>
  );
}
