"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  GitMerge,
  KeyRound,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatPlayerName } from "@/lib/format";
import {
  AuthRequiredError,
  apiCheckAdminAuth,
  apiDeleteUnusedPlayer,
  apiRenameOrMergePlayer,
  apiUnlockAdmin,
} from "@/lib/api-client";
import { ResponsiveSheet } from "./ui/responsive-sheet";
import type { Player } from "@/lib/types";

interface ManageMembersModalProps {
  open: boolean;
  onClose: () => void;
  players: Player[];
  playerMatchCounts: Record<string, number>;
  onUpdated: () => void;
}

export function ManageMembersModal({
  open,
  onClose,
  players,
  playerMatchCounts,
  onUpdated,
}: ManageMembersModalProps) {
  const [adminPin, setAdminPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    apiCheckAdminAuth()
      .then((ok) => {
        if (active) setIsUnlocked(ok);
      })
      .catch(() => {});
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

  const handleClose = () => {
    setAdminPin("");
    setShowPin(false);
    setSearchQuery("");
    setEditingId(null);
    setEditValue("");
    setErrorMsg(null);
    onClose();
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

  const findMergeTarget = (currentId: string, rawName: string): Player | null => {
    const norm = formatPlayerName(rawName).toLowerCase();
    if (!norm) return null;
    return (
      players.find(
        (p) => p.id !== currentId && p.name.trim().toLowerCase() === norm
      ) ?? null
    );
  };

  const handleSaveRename = async (playerId: string) => {
    if (!isUnlocked) return;
    const formatted = formatPlayerName(editValue);
    if (!formatted) {
      setErrorMsg("Nama tidak boleh kosong.");
      return;
    }

    setErrorMsg(null);
    setBusyId(playerId);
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
      if (err instanceof AuthRequiredError) {
        setIsUnlocked(false);
      }
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengubah nama.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUnused = async (player: Player) => {
    if (!isUnlocked) return;
    setErrorMsg(null);
    setBusyId(player.id);
    try {
      await apiDeleteUnusedPlayer(player.id);
      toast.success(`"${player.name}" dihapus`);
      onUpdated();
    } catch (err) {
      if (err instanceof AuthRequiredError) {
        setIsUnlocked(false);
      }
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menghapus member."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={handleClose}
      title="Kelola Member (Admin)"
      subtitle={
        isUnlocked
          ? "Edit nama atau ketik nama member lain untuk gabung riwayat duplikat"
          : "Khusus admin utama — masukkan Master PIN"
      }
    >
      {!isUnlocked ? (
        <form onSubmit={handleUnlock} className="space-y-4">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]">
              <KeyRound className="h-3.5 w-3.5 text-[#D4FF00]" />
              Master PIN Admin
            </label>
            <div className="relative">
              <input
                type={showPin ? "text" : "password"}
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
        <div className="space-y-3">
          {errorMsg && (
            <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
              {errorMsg}
            </p>
          )}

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
                                handleSaveRename(p.id);
                              }
                            }}
                            className="flex-1 rounded-lg border border-[#D4FF00]/60 bg-[#0F1624] px-2.5 py-1.5 text-base font-semibold text-white focus:outline-none sm:text-sm"
                          />
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handleSaveRename(p.id)}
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
                            Nama sudah ada — simpan akan menggabungkan riwayat{" "}
                            {p.name} ke {mergeTarget.name}.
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
                              disabled={busyId === p.id}
                              onClick={() => handleDeleteUnused(p)}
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
    </ResponsiveSheet>
  );
}
