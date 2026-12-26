import type { Match, PlayerStanding, Session } from "./types";
import { formatDateWib } from "./format";

export function formatWhatsAppRecap(params: {
  session: Session;
  standings: PlayerStanding[];
  matches: Match[];
  minMatchesForMvp: number;
}): string {
  const { session, standings, matches, minMatchesForMvp } = params;
  const completedCount = matches.filter((m) => m.status === "completed").length;

  const dateStr = formatDateWib(session.played_at, {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const mvp = standings.find((s) => s.isMvp);
  const medals = ["🥇", "🥈", "🥉"];

  const modeLabel = session.mode === "mexicano" ? "Mexicano" : "Americano";
  const formatWld = (wins: number, draws: number, losses: number) =>
    draws > 0 ? `${wins}W-${draws}D-${losses}L` : `${wins}W-${losses}L`;

  const lines: string[] = [
    `🎾 *PAPAFADHEL — REKAP SESI*`,
    `📌 *${session.title}*`,
    `📅 ${dateStr}`,
    `⚡ ${modeLabel} ${session.target_points} Poin • ${completedCount} Ronde`,
    "",
  ];

  if (mvp) {
    lines.push(
      `🏆 *MVP SESI:* ${mvp.name} (Avg *${mvp.avgPoints.toFixed(1)}* pts • ${formatWld(mvp.wins, mvp.draws, mvp.losses)})`
    );
    lines.push("");
  }

  lines.push(`📊 *KLASEMEN (Urut Avg Poin/Match):*`);

  const played = standings.filter((s) => s.matchesPlayed > 0);
  played.forEach((s, idx) => {
    const rank = medals[idx] ?? `${idx + 1}.`;
    const mvpTag = s.isMvp ? " 👑" : "";
    const diffSign = s.pointDiff > 0 ? `+${s.pointDiff}` : `${s.pointDiff}`;
    lines.push(
      `${rank} *${s.name}*${mvpTag} — Avg *${s.avgPoints.toFixed(1)}* | ${s.pointsFor} pts (${diffSign}) | ${formatWld(s.wins, s.draws, s.losses)} (${s.matchesPlayed}x)`
    );
  });

  if (played.length === 0) {
    lines.push("_Belum ada pertandingan yang selesai._");
  }

  lines.push("");
  lines.push(`_Syarat MVP: minimal main ${minMatchesForMvp} ronde._`);
  lines.push(`_Powered by PAPAFADHEL App_ 🎾`);

  return lines.join("\n");
}
