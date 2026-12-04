"use client";

import { useState } from "react";
import { KeyRound, ShieldAlert, Trash2 } from "lucide-react";
import { rpcDeleteSession, rpcUpdateAdminPin } from "@/lib/supabase";
import { clearSessionPin } from "@/lib/pin-storage";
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
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Change Master PIN sub-view
  const [showChangePin, setShowChangePin] = useState(false);
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [updatingPin, setUpdatingPin] = useState(false);
  const [pinChangedMsg, setPinChangedMsg] = useState<string | null>(null);

  const resetAndClose = () => {
    setAdminPin("");
    setErrorMsg(null);
    setShowChangePin(false);
    setCurrentPin("");
    setNewPin("");
    setPinChangedMsg(null);
    onClose();
  };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDeleting(true);
    try {
      await rpcDeleteSession(sessionId, adminPin.trim());
      clearSessionPin(sessionId);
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
    setPinChangedMsg(null);
    setUpdatingPin(true);
    try {
      await rpcUpdateAdminPin(currentPin.trim(), newPin.trim());
      setCurrentPin("");
      setNewPin("");
      setShowChangePin(false);
      setPinChangedMsg("Master PIN Admin berhasil diperbarui!");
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
              <input
                type="password"
                inputMode="numeric"
                required
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder="Masukkan Master PIN Admin"
                className="w-full rounded-xl border border-[#253654] bg-[#0B1220] px-4 py-3 text-center font-mono text-lg font-bold tracking-[0.3em] text-white placeholder:text-xs placeholder:tracking-normal placeholder:text-[#64748B] focus:border-rose-400 focus:outline-none"
              />
            </div>

            {pinChangedMsg && (
              <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300">
                {pinChangedMsg}
              </p>
            )}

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
                className="rounded-xl border border-[#253654] bg-[#1A2842] py-3 text-xs font-bold text-white"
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
                  setPinChangedMsg(null);
                  setShowChangePin(true);
                }}
                className="text-[11px] font-semibold text-[#94A3B8] underline underline-offset-2 hover:text-white"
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
                type="password"
                inputMode="numeric"
                required
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value)}
                placeholder="PIN Admin sekarang"
                className="w-full rounded-xl border border-[#253654] bg-[#0B1220] px-3.5 py-2.5 font-mono text-sm text-white focus:border-[#D4FF00] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                Master PIN Baru (4–12 karakter)
              </label>
              <input
                type="password"
                inputMode="numeric"
                required
                minLength={4}
                maxLength={12}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="PIN Admin baru rahasia"
                className="w-full rounded-xl border border-[#253654] bg-[#0B1220] px-3.5 py-2.5 font-mono text-sm text-white focus:border-[#D4FF00] focus:outline-none"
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
                className="rounded-xl border border-[#253654] bg-[#1A2842] py-2.5 text-xs font-bold text-white"
              >
                Kembali
              </button>
              <button
                type="submit"
                disabled={updatingPin}
                className="rounded-xl bg-[#D4FF00] py-2.5 text-xs font-extrabold text-[#0B1220] disabled:opacity-40"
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
