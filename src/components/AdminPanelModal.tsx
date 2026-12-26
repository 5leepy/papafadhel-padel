"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  Flag,
  GitMerge,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { formatDateWib, formatPlayerName } from "@/lib/format";
import { generateSecurePin } from "@/lib/pin-storage";
import { getSessionLockState } from "@/lib/session-lock";
import {
  AuthRequiredError,
  apiAdminCloseSession,
  apiAdminRenameSession,
  apiAdminReopenSession,
  apiAdminResetSessionPin,
  apiCheckAdminAuth,
  apiDeleteSession,
  apiDeleteUnusedPlayer,
  apiLockAdmin,
  apiRenameOrMergePlayer,
  apiUnlockAdmin,
  apiUpdateAdminPin,
} from "@/lib/api-client";
import { ResponsiveSheet } from "./ui/responsive-sheet";
import type { Player, Session } from "@/lib/types";

type AdminTab = "members" | "sessions" | "security";
type SessionInlineAction =
  | { sessionId: string; type: "rename" }
  | { sessionId: string; type: "resetPin" }
  | { sessionId: string; type: "delete" }
  | null;

interface AdminPanelModalProps {
  open: boolean;
  onClose: () => void;
  players: Player[];
  playerMatchCounts: Record<string, number>;
  sessions: Session[];
  onUpdated: () => void;
}

export function AdminPanelModal({
  open,
  onClose,
  players,
  playerMatchCounts,
  sessions,
  onUpdated,
}: AdminPanelModalProps) {
  const [adminPin, setAdminPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("members");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Member tab state
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [busyPlayerId, setBusyPlayerId] = useState<string | null>(null);

  // Session tab state
  const [sessionSearchQuery, setSessionSearchQuery] = useState("");
  const [sessionAction, setSessionAction] = useState<SessionInlineAction>(null);
  const [sessionEditTitle, setSessionEditTitle] = useState("");
  const [sessionNewPin, setSessionNewPin] = useState("");
  const [busySessionId, setBusySessionId] = useState<string | null>(null);

  // Security tab state
  const [newAdminPin, setNewAdminPin] = useState("");
  const [confirmAdminPin, setConfirmAdminPin] = useState("");
  const [showNewAdminPin, setShowNewAdminPin] = useState(false);
  const [updatingAdminPin, setUpdatingAdminPin] = useState(false);
  const [lockingAdmin, setLockingAdmin] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setIsUnlocked(false);
      setCheckingAuth(true);
    }
  }

  useEffect(() => {
    if (!open) return;
    let active = true;
    apiCheckAdminAuth()
      .then((ok) => {
        if (active) setIsUnlocked(ok);
      })
      .catch(() => {
        if (active) setIsUnlocked(false);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const matchCounts = useMemo(
    () => new Map<string, number>(Object.entries(playerMatchCounts)),
    [playerMatchCounts]
  );

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return players;
    return players.filter((p) => p.name.toLowerCase().includes(q));
  }, [players, searchQuery]);

  const filteredSessions = useMemo(() => {
    const q = sessionSearchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    );
  }, [sessions, sessionSearchQuery]);

  const resetTransientStates = () => {
    setIsUnlocked(false);
    setAdminPin("");
    setShowPin(false);
    setSearchQuery("");
    setEditingId(null);
    setEditValue("");
    setSessionSearchQuery("");
    setSessionAction(null);
    setSessionEditTitle("");
    setSessionNewPin("");
    setNewAdminPin("");
    setConfirmAdminPin("");
    setShowNewAdminPin(false);
    setErrorMsg(null);
  };

  const handleClose = () => {
    resetTransientStates();
    onClose();
  };

  const handleMutationError = (err: unknown, fallback: string) => {
    if (err instanceof AuthRequiredError) {
      setIsUnlocked(false);
    }
    setErrorMsg(err instanceof Error ? err.message : fallback);
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setVerifying(true);
    try {
      await apiUnlockAdmin(adminPin.trim());
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setIsUnlocked(true);
      setAdminPin("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal verifikasi Master PIN."
      );
    } finally {
      setVerifying(false);
    }
  };

  // --- Member handlers ---
  const findMergeTarget = (currentId: string, rawName: string): Player | null => {
    const norm = formatPlayerName(rawName).toLowerCase();
    if (!norm) return null;
    return (
      players.find(
        (p) => p.id !== currentId && p.name.trim().toLowerCase() === norm
      ) ?? null
    );
  };

  const handleSaveRenamePlayer = async (playerId: string) => {
    if (!isUnlocked) return;
    const formatted = formatPlayerName(editValue);
    if (!formatted) {
      setErrorMsg("Nama tidak boleh kosong.");
      return;
    }

    setErrorMsg(null);
    setBusyPlayerId(playerId);
    try {
      const res = await apiRenameOrMergePlayer(playerId, formatted);
      setEditingId(null);
      setEditValue("");
      toast.success(
        res.action === "merged"
          ? `Riwayat digabung ke "${res.name}"`
          : `Nama diubah jadi "${res.name}"`
      );
      onUpdated();
    } catch (err) {
      handleMutationError(err, "Gagal mengubah nama.");
    } finally {
      setBusyPlayerId(null);
    }
  };

  const handleDeleteUnusedPlayer = async (player: Player) => {
    if (!isUnlocked) return;
    setErrorMsg(null);
    setBusyPlayerId(player.id);
    try {
      await apiDeleteUnusedPlayer(player.id);
      toast.success(`"${player.name}" dihapus`);
      onUpdated();
    } catch (err) {
      handleMutationError(err, "Gagal menghapus member.");
    } finally {
      setBusyPlayerId(null);
    }
  };

  // --- Session handlers ---
  const handleSaveSessionRename = async (sessionId: string) => {
    if (!isUnlocked) return;
    const trimmed = sessionEditTitle.trim();
    if (!trimmed) {
      setErrorMsg("Nama sesi tidak boleh kosong.");
      return;
    }
    if (trimmed.length > 80) {
      setErrorMsg("Nama sesi maksimal 80 karakter.");
      return;
    }

    setErrorMsg(null);
    setBusySessionId(sessionId);
    try {
      await apiAdminRenameSession(sessionId, trimmed);
      setSessionAction(null);
      setSessionEditTitle("");
      toast.success("Nama sesi diperbarui");
      onUpdated();
    } catch (err) {
      handleMutationError(err, "Gagal mengubah nama sesi.");
    } finally {
      setBusySessionId(null);
    }
  };

  const handleSaveSessionPin = async (sessionId: string) => {
    if (!isUnlocked) return;
    const cleanPin = sessionNewPin.trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      setErrorMsg("PIN sesi baru harus 4 digit angka.");
      return;
    }

    setErrorMsg(null);
    setBusySessionId(sessionId);
    try {
      await apiAdminResetSessionPin(sessionId, cleanPin);
      setSessionAction(null);
      setSessionNewPin("");
      toast.success("PIN sesi direset ke " + cleanPin);
      onUpdated();
    } catch (err) {
      handleMutationError(err, "Gagal mereset PIN sesi.");
    } finally {
      setBusySessionId(null);
    }
  };

  const handleCloseSession = async (sessionId: string) => {
    if (!isUnlocked) return;
    setErrorMsg(null);
    setSessionAction(null);
    setBusySessionId(sessionId);
    try {
      await apiAdminCloseSession(sessionId);
      toast.success("Sesi ditutup paksa");
      onUpdated();
    } catch (err) {
      handleMutationError(err, "Gagal menutup sesi.");
    } finally {
      setBusySessionId(null);
    }
  };

  const handleReopenSession = async (sessionId: string) => {
    if (!isUnlocked) return;
    setErrorMsg(null);
    setSessionAction(null);
    setBusySessionId(sessionId);
    try {
      await apiAdminReopenSession(sessionId);
      toast.success("Sesi dibuka kembali");
      onUpdated();
    } catch (err) {
      handleMutationError(err, "Gagal membuka kembali sesi.");
    } finally {
      setBusySessionId(null);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!isUnlocked) return;
    setErrorMsg(null);
    setBusySessionId(sessionId);
    try {
      await apiDeleteSession(sessionId);
      setSessionAction(null);
      toast.success("Sesi dihapus permanen");
      onUpdated();
    } catch (err) {
      handleMutationError(err, "Gagal menghapus sesi.");
    } finally {
      setBusySessionId(null);
    }
  };

  // --- Security handlers ---
  const handleUpdateAdminPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUnlocked) return;
    setErrorMsg(null);

    const trimmedNew = newAdminPin.trim();
    if (trimmedNew.length < 4 || trimmedNew.length > 8) {
      setErrorMsg("Master PIN harus 4–8 karakter.");
      return;
    }
    if (trimmedNew !== confirmAdminPin.trim()) {
      setErrorMsg("Konfirmasi PIN tidak cocok.");
      return;
    }

    setUpdatingAdminPin(true);
    try {
      await apiUpdateAdminPin(trimmedNew);
      setNewAdminPin("");
      setConfirmAdminPin("");
      setShowNewAdminPin(false);
      toast.success("Master PIN berhasil diperbarui");
    } catch (err) {
      handleMutationError(err, "Gagal memperbarui Master PIN.");
    } finally {
      setUpdatingAdminPin(false);
    }
  };

  const handleLockAdmin = async () => {
    setErrorMsg(null);
    setLockingAdmin(true);
    try {
      await apiLockAdmin();
      resetTransientStates();
      setIsUnlocked(false);
      toast.success("Akses Admin dikunci");
    } catch (err) {
      handleMutationError(err, "Gagal mengunci akses Admin.");
    } finally {
      setLockingAdmin(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={handleClose}
      title="Admin Panel"
      subtitle={
        isUnlocked
          ? "Kelola member, sesi & keamanan admin"
          : "Masukkan Master PIN untuk membuka"
      }
      maxWidthClass="max-w-lg landscape-nav:max-w-2xl"
    >
      {checkingAuth ? (
        <div className="space-y-3 py-6 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-[#D4FF00]" />
          <p className="font-mono text-xs text-[#94A3B8]">
            Memeriksa sesi admin...
          </p>
        </div>
      ) : !isUnlocked ? (
        <form onSubmit={handleUnlock} className="space-y-4">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
              <KeyRound className="h-3.5 w-3.5 text-[#D4FF00]" />
              Master PIN Admin
            </label>
            <div className="relative">
              <input
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                autoComplete="current-password"
                enterKeyHint="done"
                autoFocus
                required
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                placeholder="••••••"
                className="w-full rounded-xl border border-white/10 bg-[#070B14] px-11 py-3 text-center font-mono text-xl font-bold tracking-[0.35em] text-[#D4FF00] focus:border-[#D4FF00] focus:outline-none"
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

          <button
            type="submit"
            disabled={verifying || !adminPin.trim()}
            className="w-full rounded-xl bg-[#D4FF00] py-3 text-sm font-black uppercase tracking-wider text-[#070B14] disabled:opacity-40"
          >
            {verifying ? "Memeriksa..." : "Masuk Admin"}
          </button>
        </form>
      ) : (
        <div className="space-y-3.5">
          {/* Segmented 3-Tab Bar */}
          <div
            role="tablist"
            aria-label="Menu Admin Panel"
            className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#070B14] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "members"}
              onClick={() => {
                setErrorMsg(null);
                setActiveTab("members");
              }}
              className={`rounded-lg px-2 py-2 text-xs transition ${
                activeTab === "members"
                  ? "bg-[#D4FF00] font-black text-[#070B14]"
                  : "font-bold text-[#94A3B8] hover:text-white"
              }`}
            >
              Member ({players.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "sessions"}
              onClick={() => {
                setErrorMsg(null);
                setActiveTab("sessions");
              }}
              className={`rounded-lg px-2 py-2 text-xs transition ${
                activeTab === "sessions"
                  ? "bg-[#D4FF00] font-black text-[#070B14]"
                  : "font-bold text-[#94A3B8] hover:text-white"
              }`}
            >
              Sesi ({sessions.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "security"}
              onClick={() => {
                setErrorMsg(null);
                setActiveTab("security");
              }}
              className={`rounded-lg px-2 py-2 text-xs transition ${
                activeTab === "security"
                  ? "bg-[#D4FF00] font-black text-[#070B14]"
                  : "font-bold text-[#94A3B8] hover:text-white"
              }`}
            >
              Keamanan
            </button>
          </div>

          {errorMsg && (
            <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
              {errorMsg}
            </p>
          )}

          {/* TAB 1: MEMBER */}
          {activeTab === "members" && (
            <div className="space-y-3">
              {players.length > 6 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Cari dari ${players.length} member...`}
                    className="w-full rounded-xl border border-white/10 bg-[#070B14] py-2 pl-9 pr-3 text-base font-semibold text-white placeholder-[#64748B] focus:border-[#D4FF00] focus:outline-none sm:text-xs"
                  />
                </div>
              )}

              {filteredPlayers.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B]">
                  {players.length === 0
                    ? "Belum ada member terdaftar."
                    : "Tidak ada member yang cocok."}
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#070B14]">
                  {filteredPlayers.map((p) => {
                    const gp = matchCounts.get(p.id) ?? 0;
                    const isEditing = editingId === p.id;
                    const mergeTarget = isEditing
                      ? findMergeTarget(p.id, editValue)
                      : null;

                    return (
                      <div key={p.id} className="px-3.5 py-2.5">
                        {isEditing ? (
                          <div className="space-y-2">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                autoCapitalize="words"
                                autoFocus
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleSaveRenamePlayer(p.id);
                                  }
                                }}
                                className="flex-1 rounded-lg border border-[#D4FF00]/60 bg-[#0F1624] px-2.5 py-1.5 text-base font-semibold text-white focus:outline-none sm:text-sm"
                              />
                              <button
                                type="button"
                                disabled={busyPlayerId === p.id}
                                onClick={() => handleSaveRenamePlayer(p.id)}
                                aria-label="Simpan nama"
                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#D4FF00] text-[#070B14] disabled:opacity-40"
                              >
                                {mergeTarget ? (
                                  <GitMerge className="h-4 w-4" />
                                ) : (
                                  <Check className="h-4 w-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditValue("");
                                }}
                                aria-label="Batal edit"
                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-[#8B9BB4] hover:text-white"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>

                            {mergeTarget && (
                              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                                <GitMerge className="h-3.5 w-3.5 shrink-0" />
                                Gabung ke {mergeTarget.name} — nama sudah ada,
                                simpan akan menggabungkan riwayat {p.name}.
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: p.avatar_color }}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-white">
                                  {p.name}
                                </p>
                                <p className="font-mono text-[10px] text-[#64748B]">
                                  {gp} GP
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setErrorMsg(null);
                                  setEditingId(p.id);
                                  setEditValue(p.name);
                                }}
                                aria-label={`Edit ${p.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-[#8B9BB4] transition hover:text-white"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              {gp === 0 && (
                                <button
                                  type="button"
                                  disabled={busyPlayerId === p.id}
                                  onClick={() => handleDeleteUnusedPlayer(p)}
                                  aria-label={`Hapus ${p.name}`}
                                  title="Hapus member tanpa riwayat match"
                                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-[#8B9BB4] transition hover:bg-rose-500/20 hover:text-rose-400 disabled:opacity-40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SESI */}
          {activeTab === "sessions" && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={sessionSearchQuery}
                  onChange={(e) => setSessionSearchQuery(e.target.value)}
                  placeholder="Cari nama atau kode sesi..."
                  className="w-full rounded-xl border border-white/10 bg-[#070B14] py-2 pl-9 pr-3 text-base font-semibold text-white placeholder-[#64748B] focus:border-[#D4FF00] focus:outline-none sm:text-xs"
                />
              </div>

              {filteredSessions.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B]">
                  {sessions.length === 0
                    ? "Belum ada sesi."
                    : "Tidak ada sesi yang cocok."}
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#070B14]">
                  {filteredSessions.map((s) => {
                    const isBusy = busySessionId === s.id;
                    const activeAction =
                      sessionAction?.sessionId === s.id
                        ? sessionAction.type
                        : null;
                    const lockState = getSessionLockState(s);

                    return (
                      <div key={s.id} className="space-y-2.5 px-3.5 py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-bold text-white">
                                {s.title}
                              </p>
                              {s.status === "active" ? (
                                <span className="inline-flex shrink-0 items-center rounded-full bg-[#D4FF00]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#D4FF00]">
                                  LIVE
                                </span>
                              ) : lockState.isLocked ? (
                                <span className="inline-flex shrink-0 items-center rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
                                  Terkunci
                                </span>
                              ) : (
                                <span className="inline-flex shrink-0 items-center rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                                  Selesai
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                              /{s.code} •{" "}
                              {formatDateWib(s.played_at, {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setErrorMsg(null);
                                if (activeAction === "rename") {
                                  setSessionAction(null);
                                } else {
                                  setSessionEditTitle(s.title);
                                  setSessionAction({
                                    sessionId: s.id,
                                    type: "rename",
                                  });
                                }
                              }}
                              title="Edit nama sesi"
                              aria-label={`Edit nama ${s.title}`}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${
                                activeAction === "rename"
                                  ? "bg-[#D4FF00] text-[#070B14]"
                                  : "bg-white/[0.06] text-[#8B9BB4] hover:text-white"
                              }`}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setErrorMsg(null);
                                if (activeAction === "resetPin") {
                                  setSessionAction(null);
                                } else {
                                  setSessionNewPin(generateSecurePin());
                                  setSessionAction({
                                    sessionId: s.id,
                                    type: "resetPin",
                                  });
                                }
                              }}
                              title="Reset PIN sesi"
                              aria-label={`Reset PIN ${s.title}`}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${
                                activeAction === "resetPin"
                                  ? "bg-[#D4FF00] text-[#070B14]"
                                  : "bg-white/[0.06] text-[#8B9BB4] hover:text-white"
                              }`}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </button>

                            {s.status === "active" ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleCloseSession(s.id)}
                                title="Tutup Paksa"
                                aria-label={`Tutup paksa ${s.title}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-[#8B9BB4] transition hover:bg-amber-500/20 hover:text-amber-300 disabled:opacity-40"
                              >
                                <Flag className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleReopenSession(s.id)}
                                title="Buka Paksa"
                                aria-label={`Buka paksa ${s.title}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] text-[#8B9BB4] transition hover:bg-[#D4FF00]/15 hover:text-[#D4FF00] disabled:opacity-40"
                              >
                                <Unlock className="h-3.5 w-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setErrorMsg(null);
                                if (activeAction === "delete") {
                                  setSessionAction(null);
                                } else {
                                  setSessionAction({
                                    sessionId: s.id,
                                    type: "delete",
                                  });
                                }
                              }}
                              title="Hapus sesi"
                              aria-label={`Hapus ${s.title}`}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${
                                activeAction === "delete"
                                  ? "bg-rose-500 text-white"
                                  : "bg-white/[0.06] text-[#8B9BB4] hover:bg-rose-500/20 hover:text-rose-400"
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Inline Edit Nama */}
                        {activeAction === "rename" && (
                          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0F1624] p-2">
                            <input
                              type="text"
                              autoFocus
                              maxLength={80}
                              value={sessionEditTitle}
                              onChange={(e) =>
                                setSessionEditTitle(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSaveSessionRename(s.id);
                                }
                              }}
                              placeholder="Nama sesi..."
                              className="min-w-0 flex-1 rounded-lg border border-[#D4FF00]/50 bg-[#070B14] px-2.5 py-1.5 text-sm font-semibold text-white focus:border-[#D4FF00] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveSessionRename(s.id)}
                              className="rounded-lg bg-[#D4FF00] px-3 py-1.5 text-xs font-black text-[#070B14] disabled:opacity-40"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setSessionAction(null);
                                setSessionEditTitle("");
                              }}
                              className="rounded-lg bg-[#162033] px-2.5 py-1.5 text-xs font-bold text-[#94A3B8] hover:text-white"
                            >
                              Batal
                            </button>
                          </div>
                        )}

                        {/* Inline Reset PIN */}
                        {activeAction === "resetPin" && (
                          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0F1624] p-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="\d{4}"
                              autoComplete="off"
                              enterKeyHint="done"
                              maxLength={4}
                              autoFocus
                              value={sessionNewPin}
                              onChange={(e) =>
                                setSessionNewPin(
                                  e.target.value.replace(/\D/g, "").slice(0, 4)
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSaveSessionPin(s.id);
                                }
                              }}
                              placeholder="4 digit"
                              className="w-24 rounded-lg border border-[#D4FF00]/50 bg-[#070B14] px-2.5 py-1.5 text-center font-mono text-sm font-bold tracking-[0.2em] text-[#D4FF00] focus:border-[#D4FF00] focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                setSessionNewPin(generateSecurePin())
                              }
                              aria-label="Acak PIN baru"
                              title="Acak PIN baru"
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#162033] text-[#8B9BB4] transition hover:text-white"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                            <div className="ml-auto flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSaveSessionPin(s.id)}
                                className="rounded-lg bg-[#D4FF00] px-3 py-1.5 text-xs font-black text-[#070B14] disabled:opacity-40"
                              >
                                Simpan
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setSessionAction(null);
                                  setSessionNewPin("");
                                }}
                                className="rounded-lg bg-[#162033] px-2.5 py-1.5 text-xs font-bold text-[#94A3B8] hover:text-white"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Inline 2-Step Delete Confirmation */}
                        {activeAction === "delete" && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2">
                            <span className="text-xs font-semibold text-rose-200">
                              Hapus permanen sesi ini?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteSession(s.id)}
                                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-40"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setSessionAction(null)}
                                className="rounded-lg bg-[#162033] px-2.5 py-1.5 text-xs font-bold text-[#94A3B8] hover:text-white"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: KEAMANAN */}
          {activeTab === "security" && (
            <div className="space-y-3">
              {/* Card 1: Ganti Master PIN */}
              <form
                onSubmit={handleUpdateAdminPin}
                className="space-y-3 rounded-xl border border-white/10 bg-[#070B14] p-4"
              >
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#D4FF00]" />
                  <h3 className="text-sm font-extrabold text-white">
                    Ganti Master PIN
                  </h3>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                    Master PIN Baru
                  </label>
                  <div className="relative">
                    <input
                      type={showNewAdminPin ? "text" : "password"}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="new-password"
                      enterKeyHint="next"
                      maxLength={8}
                      value={newAdminPin}
                      onChange={(e) => setNewAdminPin(e.target.value)}
                      placeholder="4–8 digit angka"
                      className="w-full rounded-xl border border-white/10 bg-[#0F1624] py-2.5 pl-3.5 pr-10 font-mono text-sm text-white placeholder:text-xs placeholder:text-[#64748B] focus:border-[#D4FF00] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewAdminPin((v) => !v)}
                      aria-label={
                        showNewAdminPin ? "Sembunyikan PIN" : "Tampilkan PIN"
                      }
                      className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#8B9BB4] transition hover:text-white"
                    >
                      {showNewAdminPin ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#CBD5E1]">
                    Konfirmasi Master PIN Baru
                  </label>
                  <input
                    type={showNewAdminPin ? "text" : "password"}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="new-password"
                    enterKeyHint="done"
                    maxLength={8}
                    value={confirmAdminPin}
                    onChange={(e) => setConfirmAdminPin(e.target.value)}
                    placeholder="Ulangi Master PIN baru"
                    className="w-full rounded-xl border border-white/10 bg-[#0F1624] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-xs placeholder:text-[#64748B] focus:border-[#D4FF00] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={updatingAdminPin}
                  className="w-full rounded-xl bg-[#D4FF00] py-2.5 text-xs font-black uppercase tracking-wider text-[#070B14] transition hover:brightness-105 disabled:opacity-40"
                >
                  {updatingAdminPin ? "Menyimpan..." : "Simpan Master PIN Baru"}
                </button>
              </form>

              {/* Card 2: Kunci Akses Admin */}
              <div className="space-y-3 rounded-xl border border-white/10 bg-[#070B14] p-4">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-rose-400" />
                  <h3 className="text-sm font-extrabold text-white">
                    Kunci Akses Admin
                  </h3>
                </div>
                <p className="text-xs text-[#94A3B8]">
                  Kunci akses Master Admin di perangkat ini sekarang juga.
                </p>
                <button
                  type="button"
                  disabled={lockingAdmin}
                  onClick={handleLockAdmin}
                  className="w-full rounded-xl border border-rose-500/30 bg-rose-500/15 py-2.5 text-xs font-extrabold uppercase tracking-wider text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-40"
                >
                  {lockingAdmin ? "Mengunci..." : "Kunci Akses Admin"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </ResponsiveSheet>
  );
}
