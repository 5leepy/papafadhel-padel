"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Clock,
  Copy,
  Eye,
  EyeOff,
  Flag,
  HelpCircle,
  KeyRound,
  Link2,
  LogOut,
  QrCode,
  Trash2,
  Unlock,
} from "lucide-react";
import { formatLockDeadline, type SessionLockState } from "@/lib/session-lock";
import { ResponsiveSheet } from "../ui/responsive-sheet";
import type { Session } from "@/lib/types";

interface SessionSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  session: Session;
  lockState: SessionLockState;
  canEdit: boolean;
  sessionPin: string | null;
  onOpenShareQr: () => void;
  onOpenScoringInfo: () => void;
  onLockScorer: () => Promise<void>;
  onToggleSessionStatusAction: () => void;
  onOpenAdminReopen: () => void;
  onOpenAdminResetPin: () => void;
  onOpenDeleteSession: () => void;
}

export function SessionSettingsSheet({
  open,
  onClose,
  session,
  lockState,
  canEdit,
  sessionPin,
  onOpenShareQr,
  onOpenScoringInfo,
  onLockScorer,
  onToggleSessionStatusAction,
  onOpenAdminReopen,
  onOpenAdminResetPin,
  onOpenDeleteSession,
}: SessionSettingsSheetProps) {
  const [showPin, setShowPin] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setShowPin(false);
    }
  }

  const handleClose = () => {
    setShowPin(false);
    onClose();
  };

  const handleCopyPin = async () => {
    if (!sessionPin) return;
    try {
      await navigator.clipboard.writeText(sessionPin);
      toast.success("PIN Pencatat disalin");
    } catch {
      toast.error("Gagal menyalin PIN");
    }
  };

  const handleCopyLinkAndPin = async () => {
    if (!sessionPin) return;
    const message = `${session.title}\n${window.location.origin}/s/${session.code}\nPIN Pencatat: ${sessionPin}`;
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Link & PIN Pencatat disalin");
    } catch {
      toast.error("Gagal menyalin Link & PIN");
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={handleClose}
      title="Pengaturan Sesi"
      subtitle={`Kode sesi: /${session.code}`}
      maxWidthClass="max-w-md landscape-nav:max-w-2xl"
    >
      <div className="space-y-3 landscape-compact:space-y-2.5">
        {lockState.inGracePeriod && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.07] px-3.5 py-2.5 text-xs text-amber-200 landscape-compact:py-2">
            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              Masa koreksi H+1{" "}
              {lockState.lockDeadline
                ? `s/d ${formatLockDeadline(lockState.lockDeadline)}`
                : "aktif"}
              . Setelahnya sesi terkunci otomatis.
            </span>
          </div>
        )}

        {canEdit && sessionPin && (
          <div className="rounded-xl border border-[#D4FF00]/25 bg-[#D4FF00]/[0.06] px-3.5 py-3 landscape-compact:py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#D4FF00]" />
                  PIN Pencatat Sesi
                </p>
                <p className="mt-1 font-mono text-lg font-black tracking-[0.22em] text-[#D4FF00]">
                  {showPin ? sessionPin : "••••"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                aria-label={showPin ? "Sembunyikan PIN" : "Lihat PIN"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#070B14] text-[#CBD5E1] transition hover:border-white/20 hover:text-white"
              >
                {showPin ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyPin}
                className="flex items-center gap-1.5 rounded-lg bg-[#D4FF00] px-3 py-1.5 text-xs font-black text-[#070B14] transition hover:brightness-105 active:scale-95"
              >
                <Copy className="h-3.5 w-3.5" />
                Salin
              </button>
              <button
                type="button"
                onClick={handleCopyLinkAndPin}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#070B14] px-3 py-1.5 text-xs font-bold text-white transition hover:border-white/30 active:scale-95"
              >
                <Link2 className="h-3.5 w-3.5 text-[#38BDF8]" />
                Salin Link + PIN
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 landscape-nav:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              handleClose();
              onOpenShareQr();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#070B14] px-3.5 py-3 text-left text-sm font-bold text-white transition hover:border-white/20 landscape-compact:py-2 landscape-compact:text-xs"
          >
            <span className="flex items-center gap-2.5">
              <QrCode className="h-4 w-4 shrink-0 text-[#38BDF8]" />
              Bagikan Link & QR Sesi
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              handleClose();
              onOpenScoringInfo();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#070B14] px-3.5 py-3 text-left text-sm font-bold text-[#CBD5E1] transition hover:border-white/20 hover:text-white landscape-compact:py-2 landscape-compact:text-xs"
          >
            <span className="flex items-center gap-2.5">
              <HelpCircle className="h-4 w-4 shrink-0 text-[#D4FF00]" />
              Cara Hitung Poin
            </span>
          </button>

          {canEdit && !lockState.isLocked && (
            <button
              type="button"
              onClick={() => {
                setShowPin(false);
                onLockScorer();
              }}
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#070B14] px-3.5 py-3 text-left text-sm font-bold text-[#CBD5E1] transition hover:border-white/20 hover:text-white landscape-compact:py-2 landscape-compact:text-xs"
            >
              <span className="flex items-center gap-2.5">
                <LogOut className="h-4 w-4 shrink-0 text-[#8B9BB4]" />
                Kunci Akses Pencatat (Mode Nonton)
              </span>
            </button>
          )}

          {!lockState.isLocked && (
            <button
              type="button"
              onClick={() => {
                setShowPin(false);
                onToggleSessionStatusAction();
              }}
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-[#070B14] px-3.5 py-3 text-left text-sm font-bold text-amber-300 transition hover:border-amber-400/30 landscape-compact:py-2 landscape-compact:text-xs"
            >
              <span className="flex items-center gap-2.5">
                <Flag className="h-4 w-4 shrink-0" />
                {session.status === "active"
                  ? "Akhiri Sesi & Catat MVP"
                  : "Buka Kembali Sesi (PIN Sesi)"}
              </span>
            </button>
          )}
        </div>

        {/* Subtle Admin Danger Zone */}
        <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            Admin
          </p>
          <div className="grid grid-cols-1 gap-2 landscape-nav:grid-cols-2">
            {lockState.isLocked && (
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onOpenAdminReopen();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-3.5 py-2.5 text-left text-xs font-bold text-amber-300 transition hover:border-amber-400/45 hover:bg-amber-400/15 landscape-compact:py-2"
              >
                <Unlock className="h-4 w-4 shrink-0" />
                Buka Paksa Sesi (Master PIN)
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                handleClose();
                onOpenAdminResetPin();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-[#070B14] px-3.5 py-2.5 text-left text-xs font-bold text-[#CBD5E1] transition hover:border-[#D4FF00]/40 hover:text-white landscape-compact:py-2"
            >
              <KeyRound className="h-4 w-4 shrink-0 text-[#D4FF00]" />
              Reset PIN Sesi (Master PIN)
            </button>
            <button
              type="button"
              onClick={() => {
                handleClose();
                onOpenDeleteSession();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl border border-rose-500/20 bg-rose-500/[0.06] px-3.5 py-2.5 text-left text-xs font-bold text-rose-300 transition hover:border-rose-500/40 hover:bg-rose-500/15 landscape-compact:py-2"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              Hapus Sesi Permanen (Master PIN)
            </button>
          </div>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
