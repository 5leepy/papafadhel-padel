"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Crown,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { computeAllTimeStandings } from "@/lib/standings";
import { rpcCreateSession } from "@/lib/supabase";
import { saveSessionPin } from "@/lib/pin-storage";
import { DeleteSessionModal } from "./DeleteSessionModal";
import { ModalDialog } from "./ModalDialog";
import type { Match, Player, Session, SessionPlayer } from "@/lib/types";

interface HomeClientProps {
  initialSessions: Session[];
  initialPlayers: Player[];
  initialSessionPlayers: SessionPlayer[];
  initialMatches: Match[];
}

function generateDefaultTitle(): string {
  const day = new Intl.DateTimeFormat("id-ID", { weekday: "long" }).format(
    new Date()
  );
  return `Mabar Padel ${day}`;
}

function generateRandomPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function HomeClient({
  initialSessions,
  initialPlayers,
  initialSessionPlayers,
  initialMatches,
}: HomeClientProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<Session | null>(null);

  // Create session form state
  const [title, setTitle] = useState(generateDefaultTitle);
  const [pin, setPin] = useState("2121");
  const [targetPoints, setTargetPoints] = useState(21);
  const [selectedNames, setSelectedNames] = useState<string[]>([]);
  const [nameInput, setNameInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeSessions = useMemo(
    () => initialSessions.filter((s) => s.status === "active"),
    [initialSessions]
  );

  const completedSessions = useMemo(
    () => initialSessions.filter((s) => s.status === "completed"),
    [initialSessions]
  );

  const hallOfFame = useMemo(
    () =>
      computeAllTimeStandings(
        initialPlayers,
        initialSessions,
        initialSessionPlayers,
        initialMatches
      ),
    [initialPlayers, initialSessions, initialSessionPlayers, initialMatches]
  );

  const playerCountBySession = useMemo(() => {
    const map = new Map<string, number>();
    for (const sp of initialSessionPlayers) {
      map.set(sp.session_id, (map.get(sp.session_id) ?? 0) + 1);
    }
    return map;
  }, [initialSessionPlayers]);

  const matchCountBySession = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of initialMatches) {
      if (m.status === "completed") {
        map.set(m.session_id, (map.get(m.session_id) ?? 0) + 1);
      }
    }
    return map;
  }, [initialMatches]);

  const toggleExistingPlayer = (name: string) => {
    const norm = name.trim().toLowerCase();
    setSelectedNames((prev) => {
      if (prev.some((n) => n.toLowerCase() === norm)) {
        return prev.filter((n) => n.toLowerCase() !== norm);
      }
      return [...prev, name.trim()];
    });
  };

  const addNamesFromInput = () => {
    const parts = nameInput
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    setSelectedNames((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (!next.some((existing) => existing.toLowerCase() === p.toLowerCase())) {
          next.push(p);
        }
      }
      return next;
    });
    setNameInput("");
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // Also include anything still typed in nameInput
    const finalNames = [...selectedNames];
    if (nameInput.trim()) {
      for (const part of nameInput
        .split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)) {
        if (!finalNames.some((n) => n.toLowerCase() === part.toLowerCase())) {
          finalNames.push(part);
        }
      }
    }

    if (finalNames.length < 4) {
      setErrorMsg("Minimal 4 pemain untuk mulai sesi Americano.");
      return;
    }

    if (pin.trim().length < 4) {
      setErrorMsg("PIN minimal 4 karakter (contoh: 2121).");
      return;
    }

    setSubmitting(true);
    try {
      const created = await rpcCreateSession({
        title: title.trim() || generateDefaultTitle(),
        pin: pin.trim(),
        playerNames: finalNames,
        mode: "americano",
        targetPoints,
        courtsCount: 1,
      });

      // Auto-unlock this host's browser with the PIN
      saveSessionPin(created.id, pin.trim());
      setCreateOpen(false);
      router.push(`/s/${created.code}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membuat sesi baru."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-4 pb-12 pt-6">
      {/* Header */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D4FF00] font-mono text-xl font-black text-[#0B1220] shadow-lg shadow-[#D4FF00]/20">
            21
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#D4FF00]">
              PAPAFADHEL
            </p>
            <h1 className="text-xl font-extrabold tracking-tight text-white">
              Padel Americano
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setTitle(generateDefaultTitle());
            setCreateOpen(true);
          }}
          className="flex items-center gap-1.5 rounded-xl bg-[#D4FF00] px-4 py-2.5 text-sm font-extrabold text-[#0B1220] shadow-md shadow-[#D4FF00]/15 transition hover:brightness-105 active:scale-95"
        >
          <Plus className="h-4 w-4 stroke-[3]" />
          Sesi Baru
        </button>
      </header>

      {/* Active Sessions */}
      <section className="mt-7">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#94A3B8]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#D4FF00]" />
            Sesi Sedang Berjalan
          </h2>
          <span className="text-xs text-[#64748B]">
            {activeSessions.length} aktif
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#253654] bg-[#131E32]/60 p-6 text-center">
            <Zap className="mx-auto h-8 w-8 text-[#D4FF00]/80" />
            <p className="mt-2 text-sm font-semibold text-white">
              Belum ada sesi aktif sekarang
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Buat sesi baru, bagikan link & PIN ke grup WA PAPAFADHEL, dan
              siapa saja di pinggir lapangan bisa bantu catat skor.
            </p>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setCreateOpen(true);
              }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#D4FF00] px-5 py-2.5 text-sm font-extrabold text-[#0B1220] transition active:scale-95"
            >
              <Plus className="h-4 w-4 stroke-[3]" />
              Mulai Mabar Sekarang
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {activeSessions.map((s) => (
              <div
                key={s.id}
                className="group flex items-center justify-between gap-2 rounded-2xl border border-[#D4FF00]/35 bg-gradient-to-r from-[#131E32] to-[#192842] p-4 shadow-lg transition hover:border-[#D4FF00]/70"
              >
                <Link href={`/s/${s.code}`} className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[#D4FF00]/15 px-2 py-0.5 font-mono text-[11px] font-bold text-[#D4FF00]">
                      LIVE • {s.target_points} PTS
                    </span>
                    <span className="font-mono text-xs text-[#94A3B8]">
                      /{s.code}
                    </span>
                  </div>
                  <h3 className="mt-1.5 truncate text-base font-extrabold text-white">
                    {s.title}
                  </h3>
                  <div className="mt-1 flex items-center gap-3 text-xs text-[#94A3B8]">
                    <span className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {playerCountBySession.get(s.id) ?? 0} pemain
                    </span>
                    <span>•</span>
                    <span>{matchCountBySession.get(s.id) ?? 0} ronde selesai</span>
                  </div>
                </Link>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSessionToDelete(s)}
                    aria-label={`Hapus sesi ${s.title}`}
                    title="Hapus sesi (Admin)"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#253654] bg-[#0B1220]/70 text-[#64748B] transition hover:border-rose-500/40 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <Link
                    href={`/s/${s.code}`}
                    aria-label={`Masuk sesi ${s.title}`}
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4FF00] text-[#0B1220] transition group-hover:translate-x-0.5"
                  >
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Hall of Fame PAPAFADHEL */}
      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#94A3B8]">
            <Trophy className="h-4 w-4 text-[#D4FF00]" />
            Hall of Fame PAPAFADHEL
          </h2>
          <span className="text-[11px] text-[#64748B]">Urut Avg Poin</span>
        </div>

        {hallOfFame.length === 0 ? (
          <div className="rounded-2xl border border-[#253654] bg-[#131E32]/50 p-5 text-center text-xs text-[#94A3B8]">
            Klasemen sepanjang masa grup PAPAFADHEL akan terisi otomatis setelah
            pertandingan pertama selesai.
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#253654] bg-[#131E32]">
            <div className="grid grid-cols-[2.25rem_1fr_4rem_3.75rem_3.5rem] items-center border-b border-[#253654] bg-[#0F182A] px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              <span>#</span>
              <span>Pemain</span>
              <span className="text-right">Avg</span>
              <span className="text-right">Win%</span>
              <span className="text-right">Main</span>
            </div>
            <div className="divide-y divide-[#1E2D45]">
              {hallOfFame.slice(0, 15).map((p, idx) => (
                <div
                  key={p.playerId}
                  className="grid grid-cols-[2.25rem_1fr_4rem_3.75rem_3.5rem] items-center px-3 py-3 text-sm"
                >
                  <span className="font-mono text-xs font-bold text-[#94A3B8]">
                    {idx === 0
                      ? "🥇"
                      : idx === 1
                        ? "🥈"
                        : idx === 2
                          ? "🥉"
                          : idx + 1}
                  </span>
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: p.avatarColor }}
                    />
                    <span className="truncate font-semibold text-white">
                      {p.name}
                    </span>
                    {p.mvpCount > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        <Crown className="h-2.5 w-2.5" />
                        {p.mvpCount}
                      </span>
                    )}
                  </div>
                  <span className="text-right font-mono font-extrabold tabular-nums text-[#D4FF00]">
                    {p.avgPoints.toFixed(1)}
                  </span>
                  <span className="text-right font-mono text-xs tabular-nums text-[#CBD5E1]">
                    {p.winRate.toFixed(0)}%
                  </span>
                  <span className="text-right font-mono text-xs tabular-nums text-[#94A3B8]">
                    {p.matchesPlayed}x
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Past Sessions */}
      {completedSessions.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#94A3B8]">
            <Calendar className="h-4 w-4" />
            Riwayat Sesi Sebelumnya
          </h2>
          <div className="space-y-2.5">
            {completedSessions.slice(0, 10).map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#253654] bg-[#131E32] px-4 py-3 transition hover:border-[#38BDF8]/40"
              >
                <Link href={`/s/${s.code}`} className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">
                    {s.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[#94A3B8]">
                    {new Intl.DateTimeFormat("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    }).format(new Date(s.played_at))}{" "}
                    • {playerCountBySession.get(s.id) ?? 0} pemain •{" "}
                    {matchCountBySession.get(s.id) ?? 0} ronde
                  </p>
                </Link>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSessionToDelete(s)}
                    aria-label={`Hapus sesi ${s.title}`}
                    title="Hapus sesi (Admin)"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <Link
                    href={`/s/${s.code}`}
                    aria-label={`Buka sesi ${s.title}`}
                    className="flex h-8 w-8 items-center justify-center text-[#64748B] hover:text-white"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create Session Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Buat Sesi Padel Baru"
        subtitle="Americano 21 poin • Bisa tambah pemain telat kapan saja"
      >
        <form onSubmit={handleCreateSession} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
              Nama Sesi
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Mabar Jumat Malam"
              className="w-full rounded-xl border border-[#253654] bg-[#0B1220] px-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#D4FF00] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-[#CBD5E1]">
                <KeyRound className="h-3.5 w-3.5 text-[#D4FF00]" />
                PIN Pencatat Skor
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  minLength={4}
                  maxLength={8}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  className="w-full rounded-xl border border-[#253654] bg-[#0B1220] px-3 py-2.5 font-mono text-sm font-bold tracking-widest text-[#D4FF00] focus:border-[#D4FF00] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPin(generateRandomPin())}
                  title="Acak PIN"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#253654] bg-[#1A2842] text-[#94A3B8] hover:text-white"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Share ke teman yang bantu catat skor
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
                Total Poin / Match
              </label>
              <select
                value={targetPoints}
                onChange={(e) => setTargetPoints(Number(e.target.value))}
                className="w-full rounded-xl border border-[#253654] bg-[#0B1220] px-3 py-2.5 font-mono text-sm font-bold text-white focus:border-[#D4FF00] focus:outline-none"
              >
                <option value={21}>21 Poin (Default)</option>
                <option value={16}>16 Poin</option>
                <option value={24}>24 Poin</option>
                <option value={32}>32 Poin</option>
              </select>
            </div>
          </div>

          {/* Existing member quick pick */}
          {initialPlayers.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#CBD5E1]">
                Pilih dari Member PAPAFADHEL:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {initialPlayers.map((p) => {
                  const active = selectedNames.some(
                    (n) => n.toLowerCase() === p.name.toLowerCase()
                  );
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleExistingPlayer(p.name)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-[#D4FF00] text-[#0B1220]"
                          : "border border-[#253654] bg-[#0B1220] text-[#CBD5E1] hover:border-[#D4FF00]/50"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Add new players */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#CBD5E1]">
              Tambah Nama Pemain (pisahkan koma atau Enter)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addNamesFromInput();
                  }
                }}
                placeholder="Fadhel, Budi, Andi, Raka..."
                className="flex-1 rounded-xl border border-[#253654] bg-[#0B1220] px-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#D4FF00] focus:outline-none"
              />
              <button
                type="button"
                onClick={addNamesFromInput}
                className="rounded-xl bg-[#1A2842] px-3.5 text-xs font-bold text-white hover:bg-[#253654]"
              >
                Tambah
              </button>
            </div>
          </div>

          {/* Selected players list */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[#94A3B8]">
              Peserta Awal ({selectedNames.length} orang — min. 4):
            </p>
            {selectedNames.length === 0 ? (
              <p className="text-xs italic text-[#64748B]">
                Belum ada pemain dipilih. Pemain yang telat bisa ditambah nanti
                di tengah sesi.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {selectedNames.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1A2842] px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    {name}
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedNames((prev) =>
                          prev.filter((n) => n !== name)
                        )
                      }
                      aria-label={`Hapus ${name}`}
                      className="text-[#94A3B8] hover:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#D4FF00] py-3.5 text-sm font-extrabold text-[#0B1220] transition active:scale-[0.98] disabled:opacity-50"
          >
            {submitting ? "Membuat Sesi..." : "Buat Sesi & Masuk Lapangan"}
          </button>
        </form>
      </ModalDialog>

      {/* Delete Session Modal (Master PIN Admin) */}
      {sessionToDelete && (
        <DeleteSessionModal
          open={Boolean(sessionToDelete)}
          onClose={() => setSessionToDelete(null)}
          sessionId={sessionToDelete.id}
          sessionTitle={sessionToDelete.title}
          onDeleted={() => {
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
