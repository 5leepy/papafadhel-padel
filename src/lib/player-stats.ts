import type { Match, Player, Session } from "./types";

export interface PartnerStat {
  partnerId: string;
  name: string;
  avatarColor: string;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  avgPoints: number;
  winRate: number;
}

export interface OpponentStat {
  opponentId: string;
  name: string;
  avatarColor: string;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  avgPoints: number;
  winRate: number;
}

export interface SessionTrendPoint {
  sessionId: string;
  sessionCode: string;
  sessionTitle: string;
  playedAt: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  avgPoints: number;
}

export interface PlayerProfileStats {
  playerId: string;
  name: string;
  avatarColor: string;
  sessionsPlayed: number;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  totalPoints: number;
  pointsAgainst: number;
  pointDiff: number;
  avgPoints: number;
  winRate: number;
  bestScore: number;
  currentStreak: { type: "W" | "L"; count: number } | null;
  bestPartner: PartnerStat | null;
  toughestRival: OpponentStat | null;
  partners: PartnerStat[];
  opponents: OpponentStat[];
  sessionTrend: SessionTrendPoint[];
}

interface PairAccumulator {
  id: string;
  name: string;
  avatarColor: string;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
}

function finalizePair(acc: PairAccumulator) {
  return {
    matches: acc.matches,
    wins: acc.wins,
    draws: acc.draws,
    losses: acc.losses,
    pointsFor: acc.pointsFor,
    pointsAgainst: acc.pointsAgainst,
    avgPoints:
      acc.matches > 0 ? Number((acc.pointsFor / acc.matches).toFixed(2)) : 0,
    winRate:
      acc.matches > 0 ? Number(((acc.wins / acc.matches) * 100).toFixed(1)) : 0,
  };
}

export function computePlayerProfileStats({
  playerId,
  players,
  matches,
  sessions,
}: {
  playerId: string;
  players: Player[];
  matches: Match[];
  sessions: Session[];
}): PlayerProfileStats | null {
  const playersMap = new Map(players.map((p) => [p.id, p]));
  const player = playersMap.get(playerId);
  if (!player) return null;

  const sessionsMap = new Map(sessions.map((s) => [s.id, s]));

  const playerMatches = matches.filter(
    (m) =>
      m.status === "completed" &&
      (m.team_a_p1 === playerId ||
        m.team_a_p2 === playerId ||
        m.team_b_p1 === playerId ||
        m.team_b_p2 === playerId)
  );

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let totalPoints = 0;
  let pointsAgainst = 0;
  let bestScore = 0;

  const partnersMap = new Map<string, PairAccumulator>();
  const opponentsMap = new Map<string, PairAccumulator>();
  const sessionAgg = new Map<
    string,
    { matchesPlayed: number; wins: number; losses: number; totalPoints: number }
  >();

  const getOrInit = (
    map: Map<string, PairAccumulator>,
    id: string
  ): PairAccumulator => {
    const existing = map.get(id);
    if (existing) return existing;
    const p = playersMap.get(id);
    const created: PairAccumulator = {
      id,
      name: p?.name ?? "Pemain",
      avatarColor: p?.avatar_color ?? "#38BDF8",
      matches: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
    };
    map.set(id, created);
    return created;
  };

  for (const m of playerMatches) {
    const onTeamA = m.team_a_p1 === playerId || m.team_a_p2 === playerId;
    const pf = onTeamA ? m.score_a : m.score_b;
    const pa = onTeamA ? m.score_b : m.score_a;
    const partnerId = onTeamA
      ? m.team_a_p1 === playerId
        ? m.team_a_p2
        : m.team_a_p1
      : m.team_b_p1 === playerId
        ? m.team_b_p2
        : m.team_b_p1;
    const oppIds = onTeamA
      ? [m.team_b_p1, m.team_b_p2]
      : [m.team_a_p1, m.team_a_p2];

    const isWin = pf > pa;
    const isDraw = pf === pa;
    const isLoss = pf < pa;

    totalPoints += pf;
    pointsAgainst += pa;
    if (pf > bestScore) bestScore = pf;
    if (isWin) wins += 1;
    else if (isDraw) draws += 1;
    else losses += 1;

    // Partner stats
    const pAcc = getOrInit(partnersMap, partnerId);
    pAcc.matches += 1;
    pAcc.pointsFor += pf;
    pAcc.pointsAgainst += pa;
    if (isWin) pAcc.wins += 1;
    else if (isDraw) pAcc.draws += 1;
    else pAcc.losses += 1;

    // Opponent stats
    for (const oppId of oppIds) {
      const oAcc = getOrInit(opponentsMap, oppId);
      oAcc.matches += 1;
      oAcc.pointsFor += pf;
      oAcc.pointsAgainst += pa;
      if (isWin) oAcc.wins += 1;
      else if (isDraw) oAcc.draws += 1;
      else oAcc.losses += 1;
    }

    // Session aggregation
    const sEntry = sessionAgg.get(m.session_id) ?? {
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      totalPoints: 0,
    };
    sEntry.matchesPlayed += 1;
    sEntry.totalPoints += pf;
    if (isWin) sEntry.wins += 1;
    else if (isLoss) sEntry.losses += 1;
    sessionAgg.set(m.session_id, sEntry);
  }

  const matchesPlayed = playerMatches.length;
  const avgPoints =
    matchesPlayed > 0 ? Number((totalPoints / matchesPlayed).toFixed(2)) : 0;
  const winRate =
    matchesPlayed > 0 ? Number(((wins / matchesPlayed) * 100).toFixed(1)) : 0;

  const partners: PartnerStat[] = Array.from(partnersMap.values())
    .map((acc) => ({
      partnerId: acc.id,
      name: acc.name,
      avatarColor: acc.avatarColor,
      ...finalizePair(acc),
    }))
    .sort((a, b) => {
      if (b.avgPoints !== a.avgPoints) return b.avgPoints - a.avgPoints;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      if (b.matches !== a.matches) return b.matches - a.matches;
      return a.name.localeCompare(b.name);
    });

  const opponents: OpponentStat[] = Array.from(opponentsMap.values())
    .map((acc) => ({
      opponentId: acc.id,
      name: acc.name,
      avatarColor: acc.avatarColor,
      ...finalizePair(acc),
    }))
    .sort((a, b) => {
      if (b.matches !== a.matches) return b.matches - a.matches;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      if (b.avgPoints !== a.avgPoints) return b.avgPoints - a.avgPoints;
      return a.name.localeCompare(b.name);
    });

  // Best Partner: prefer partners with >= 2 matches if any exist
  const qualifiedPartners = partners.filter((p) => p.matches >= 2);
  const bestPartnerPool =
    qualifiedPartners.length > 0 ? qualifiedPartners : partners;
  const bestPartner = bestPartnerPool[0] ?? null;

  // Toughest Rival: only consider opponents with losses > 0, prefer >= 2 matches
  const lostOpponents = opponents.filter((o) => o.losses > 0);
  const qualifiedRivals = lostOpponents.filter((o) => o.matches >= 2);
  const rivalPool =
    qualifiedRivals.length > 0 ? qualifiedRivals : lostOpponents;
  const toughestRival =
    [...rivalPool].sort((a, b) => {
      if (a.winRate !== b.winRate) return a.winRate - b.winRate;
      if (a.avgPoints !== b.avgPoints) return a.avgPoints - b.avgPoints;
      if (b.losses !== a.losses) return b.losses - a.losses;
      if (b.matches !== a.matches) return b.matches - a.matches;
      return a.name.localeCompare(b.name);
    })[0] ?? null;

  // Chronological current streak (never interleave rounds across same-day sessions)
  const sortedMatches = [...playerMatches].sort((a, b) => {
    const sessionA = sessionsMap.get(a.session_id);
    const sessionB = sessionsMap.get(b.session_id);
    const dateA = sessionA?.played_at ?? a.created_at;
    const dateB = sessionB?.played_at ?? b.created_at;
    const dateCmp = dateA.localeCompare(dateB);
    if (dateCmp !== 0) return dateCmp;
    const sessionCreatedA = sessionA?.created_at ?? a.created_at;
    const sessionCreatedB = sessionB?.created_at ?? b.created_at;
    const sessionCreatedCmp = sessionCreatedA.localeCompare(sessionCreatedB);
    if (sessionCreatedCmp !== 0) return sessionCreatedCmp;
    const sessionIdCmp = a.session_id.localeCompare(b.session_id);
    if (sessionIdCmp !== 0) return sessionIdCmp;
    if (a.round_number !== b.round_number) {
      return a.round_number - b.round_number;
    }
    return a.created_at.localeCompare(b.created_at);
  });

  let currentStreak: { type: "W" | "L"; count: number } | null = null;
  if (sortedMatches.length > 0) {
    const resultOf = (m: Match): "W" | "D" | "L" => {
      const onTeamA = m.team_a_p1 === playerId || m.team_a_p2 === playerId;
      const pf = onTeamA ? m.score_a : m.score_b;
      const pa = onTeamA ? m.score_b : m.score_a;
      if (pf > pa) return "W";
      if (pf < pa) return "L";
      return "D";
    };

    const lastResult = resultOf(sortedMatches[sortedMatches.length - 1]);
    if (lastResult !== "D") {
      let count = 0;
      for (let i = sortedMatches.length - 1; i >= 0; i--) {
        if (resultOf(sortedMatches[i]) === lastResult) count += 1;
        else break;
      }
      if (count >= 2) {
        currentStreak = { type: lastResult, count };
      }
    }
  }

  // Chronological session trend
  const sessionTrend: SessionTrendPoint[] = [];
  for (const [sessionId, agg] of sessionAgg.entries()) {
    const s = sessionsMap.get(sessionId);
    if (!s || agg.matchesPlayed === 0) continue;
    sessionTrend.push({
      sessionId: s.id,
      sessionCode: s.code,
      sessionTitle: s.title,
      playedAt: s.played_at,
      matchesPlayed: agg.matchesPlayed,
      wins: agg.wins,
      losses: agg.losses,
      avgPoints: Number((agg.totalPoints / agg.matchesPlayed).toFixed(2)),
    });
  }
  sessionTrend.sort((a, b) => {
    const dateCmp = a.playedAt.localeCompare(b.playedAt);
    if (dateCmp !== 0) return dateCmp;
    const createdA = sessionsMap.get(a.sessionId)?.created_at ?? "";
    const createdB = sessionsMap.get(b.sessionId)?.created_at ?? "";
    const createdCmp = createdA.localeCompare(createdB);
    if (createdCmp !== 0) return createdCmp;
    return a.sessionId.localeCompare(b.sessionId);
  });

  return {
    playerId: player.id,
    name: player.name,
    avatarColor: player.avatar_color,
    sessionsPlayed: sessionAgg.size,
    matchesPlayed,
    wins,
    draws,
    losses,
    totalPoints,
    pointsAgainst,
    pointDiff: totalPoints - pointsAgainst,
    avgPoints,
    winRate,
    bestScore,
    currentStreak,
    bestPartner,
    toughestRival,
    partners,
    opponents,
    sessionTrend,
  };
}
