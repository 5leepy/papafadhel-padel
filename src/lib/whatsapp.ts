import type { Match, PlayerStanding, Session } from "./types";

export function formatWhatsAppRecap(params: {
  session: Session;
  standings: PlayerStanding[];
  matches: Match[];
  minMatchesForMvp: number;
}): string {
  const { session, standings, matches, minMatchesForMvp } = params;
  const completedCount = matches.filter((m) => m.status === "completed").length;

  const dateStr = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(session.played_at));

  const mvp = standings.find((s) => s.isMvp);
  const medals = ["🥇", "🥈", "🥉"];

  const lines: string[] = [
    `🎾 *PAPAFADHEL PADEL — REKAP SESI*`,
    `📌 *${session.title}*`,
    `📅 ${dateStr}`,
    `⚡ Americano ${session.target_points} Poin • ${completedCount} Ronde`,
    "",
  ];

  if (mvp) {
    lines.push(
      `🏆 *MVP SESI:* ${mvp.name} (Avg *${mvp.avgPoints.toFixed(1)}* pts • ${mvp.wins}W-${mvp.losses}L)`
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
      `${rank} *${s.name}*${mvpTag} — Avg *${s.avgPoints.toFixed(1)}* | ${s.pointsFor} pts (${diffSign}) | ${s.wins}W-${s.losses}L (${s.matchesPlayed}x)`
    );
  });

  if (played.length === 0) {
    lines.push("_Belum ada pertandingan yang selesai._");
  }

  lines.push("");
  lines.push(`_Syarat MVP: minimal main ${minMatchesForMvp} ronde._`);
  lines.push(`_Powered by PAPAFADHEL Padel App_ 🎾`);

  return lines.join("\n");
}
