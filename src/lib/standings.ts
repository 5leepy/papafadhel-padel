import type {
  AllTimeStanding,
  Match,
  Player,
  PlayerStanding,
  Session,
  SessionPlayer,
} from "./types";

/**
 * Computes live session standings sorted by:
 * 1. Average Points per Match (DESC) — fair for late joiners & early leavers
 * 2. Win Rate (DESC)
 * 3. Point Differential (DESC)
 * 4. Total Points (DESC)
 *
 * MVP eligibility: must play at least max(2, ceil(maxMatchesInSession * 0.5)) matches.
 */
export function computeSessionStandings(
  sessionPlayers: SessionPlayer[],
  playersMap: Map<string, Player>,
  matches: Match[]
): { standings: PlayerStanding[]; minMatchesForMvp: number } {
  const completedMatches = matches.filter((m) => m.status === "completed");

  const stats = new Map<string, PlayerStanding>();

  for (const sp of sessionPlayers) {
    const player = sp.player ?? playersMap.get(sp.player_id);
    stats.set(sp.player_id, {
      playerId: sp.player_id,
      name: player?.name ?? "Pemain",
      avatarColor: player?.avatar_color ?? "#38BDF8",
      status: sp.status,
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      pointDiff: 0,
      avgPoints: 0,
      winRate: 0,
      isMvpEligible: false,
      isMvp: false,
    });
  }

  for (const m of completedMatches) {
    const teamA = [m.team_a_p1, m.team_a_p2];
    const teamB = [m.team_b_p1, m.team_b_p2];

    const aWon = m.score_a > m.score_b;
    const bWon = m.score_b > m.score_a;
    const isDraw = m.score_a === m.score_b;

    for (const pid of teamA) {
      const s = stats.get(pid);
      if (!s) continue;
      s.matchesPlayed += 1;
      s.pointsFor += m.score_a;
      s.pointsAgainst += m.score_b;
      if (aWon) s.wins += 1;
      else if (isDraw) s.draws += 1;
      else s.losses += 1;
    }

    for (const pid of teamB) {
      const s = stats.get(pid);
      if (!s) continue;
      s.matchesPlayed += 1;
      s.pointsFor += m.score_b;
      s.pointsAgainst += m.score_a;
      if (bWon) s.wins += 1;
      else if (isDraw) s.draws += 1;
      else s.losses += 1;
    }
  }

  let maxMatches = 0;
  for (const s of stats.values()) {
    if (s.matchesPlayed > maxMatches) maxMatches = s.matchesPlayed;
    s.pointDiff = s.pointsFor - s.pointsAgainst;
    s.avgPoints =
      s.matchesPlayed > 0
        ? Number((s.pointsFor / s.matchesPlayed).toFixed(2))
        : 0;
    s.winRate =
      s.matchesPlayed > 0
        ? Number(((s.wins / s.matchesPlayed) * 100).toFixed(1))
        : 0;
  }

  const minMatchesForMvp =
    maxMatches === 0 ? 2 : Math.max(2, Math.ceil(maxMatches * 0.5));

  for (const s of stats.values()) {
    s.isMvpEligible = s.matchesPlayed >= minMatchesForMvp;
  }

  const EPS = 1e-9;
  const standings = Array.from(stats.values()).sort((a, b) => {
    // Players with 0 matches always go to the bottom
    if (a.matchesPlayed === 0 && b.matchesPlayed > 0) return 1;
    if (b.matchesPlayed === 0 && a.matchesPlayed > 0) return -1;

    const rawAvgA = a.matchesPlayed > 0 ? a.pointsFor / a.matchesPlayed : 0;
    const rawAvgB = b.matchesPlayed > 0 ? b.pointsFor / b.matchesPlayed : 0;
    if (Math.abs(rawAvgB - rawAvgA) > EPS) return rawAvgB - rawAvgA;

    const rawWrA = a.matchesPlayed > 0 ? a.wins / a.matchesPlayed : 0;
    const rawWrB = b.matchesPlayed > 0 ? b.wins / b.matchesPlayed : 0;
    if (Math.abs(rawWrB - rawWrA) > EPS) return rawWrB - rawWrA;

    if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
    if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
    if (a.losses !== b.losses) return a.losses - b.losses;
    return a.name.localeCompare(b.name);
  });

  // Assign MVP to the top eligible player
  const mvpCandidate = standings.find(
    (s) => s.isMvpEligible && s.matchesPlayed > 0
  );
  if (mvpCandidate) {
    mvpCandidate.isMvp = true;
  }

  return { standings, minMatchesForMvp };
}

/**
 * Computes all-time PAPAFADHEL Hall of Fame across all sessions.
 */
export function computeAllTimeStandings(
  players: Player[],
  sessions: Session[],
  sessionPlayers: SessionPlayer[],
  matches: Match[]
): AllTimeStanding[] {
  const playersMap = new Map(players.map((p) => [p.id, p]));
  const agg = new Map<
    string,
    {
      player: Player;
      sessionIds: Set<string>;
      matchesPlayed: number;
      wins: number;
      losses: number;
      totalPoints: number;
      mvpCount: number;
    }
  >();

  for (const p of players) {
    agg.set(p.id, {
      player: p,
      sessionIds: new Set(),
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      totalPoints: 0,
      mvpCount: 0,
    });
  }

  // Group session_players and matches by session_id
  const spBySession = new Map<string, SessionPlayer[]>();
  for (const sp of sessionPlayers) {
    const arr = spBySession.get(sp.session_id) ?? [];
    arr.push(sp);
    spBySession.set(sp.session_id, arr);
  }

  const matchesBySession = new Map<string, Match[]>();
  for (const m of matches) {
    if (m.status !== "completed") continue;
    const arr = matchesBySession.get(m.session_id) ?? [];
    arr.push(m);
    matchesBySession.set(m.session_id, arr);
  }

  for (const s of sessions) {
    const sPlayers = spBySession.get(s.id) ?? [];
    const sMatches = matchesBySession.get(s.id) ?? [];
    if (sMatches.length === 0) continue;

    const { standings } = computeSessionStandings(sPlayers, playersMap, sMatches);

    for (const st of standings) {
      if (st.matchesPlayed === 0) continue;
      const entry = agg.get(st.playerId);
      if (!entry) continue;
      entry.sessionIds.add(s.id);
      entry.matchesPlayed += st.matchesPlayed;
      entry.wins += st.wins;
      entry.losses += st.losses;
      entry.totalPoints += st.pointsFor;
      if (s.status === "completed" && st.isMvp) {
        entry.mvpCount += 1;
      }
    }
  }

  return Array.from(agg.values())
    .filter((e) => e.matchesPlayed > 0)
    .map((e) => ({
      playerId: e.player.id,
      name: e.player.name,
      avatarColor: e.player.avatar_color,
      sessionsPlayed: e.sessionIds.size,
      matchesPlayed: e.matchesPlayed,
      wins: e.wins,
      losses: e.losses,
      totalPoints: e.totalPoints,
      avgPoints: Number((e.totalPoints / e.matchesPlayed).toFixed(2)),
      winRate: Number(((e.wins / e.matchesPlayed) * 100).toFixed(1)),
      mvpCount: e.mvpCount,
    }))
    .sort((a, b) => {
      const EPS = 1e-9;
      const rawAvgA = a.totalPoints / a.matchesPlayed;
      const rawAvgB = b.totalPoints / b.matchesPlayed;
      if (Math.abs(rawAvgB - rawAvgA) > EPS) return rawAvgB - rawAvgA;
      if (b.mvpCount !== a.mvpCount) return b.mvpCount - a.mvpCount;
      const rawWrA = a.wins / a.matchesPlayed;
      const rawWrB = b.wins / b.matchesPlayed;
      if (Math.abs(rawWrB - rawWrA) > EPS) return rawWrB - rawWrA;
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (a.losses !== b.losses) return a.losses - b.losses;
      return a.name.localeCompare(b.name);
    });
}
