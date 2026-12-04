import type { Match, ProposedLineup, SessionPlayer } from "./types";

interface PlayerHistory {
  playerId: string;
  matchesPlayed: number;
  lastRoundPlayed: number; // 0 if never played yet
  consecutivePlayed: number;
  joinedAtRound: number;
  lastPartnerId: string | null;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function lineupSignature(
  teamA: [string, string],
  teamB: [string, string]
): string {
  const aKey = pairKey(teamA[0], teamA[1]);
  const bKey = pairKey(teamB[0], teamB[1]);
  return aKey < bKey ? `${aKey}::${bKey}` : `${bKey}::${aKey}`;
}

export function computePlayerHistories(
  sessionPlayers: SessionPlayer[],
  matches: Match[]
): {
  histories: Map<string, PlayerHistory>;
  partnerCounts: Map<string, number>;
  opponentCounts: Map<string, number>;
  latestRound: number;
} {
  const histories = new Map<string, PlayerHistory>();
  const partnerCounts = new Map<string, number>();
  const opponentCounts = new Map<string, number>();

  for (const sp of sessionPlayers) {
    histories.set(sp.player_id, {
      playerId: sp.player_id,
      matchesPlayed: 0,
      lastRoundPlayed: 0,
      consecutivePlayed: 0,
      joinedAtRound: sp.joined_at_round,
      lastPartnerId: null,
    });
  }

  const ordered = [...matches].sort((a, b) => a.round_number - b.round_number);
  let latestRound = 0;

  for (const m of ordered) {
    if (m.round_number > latestRound) {
      latestRound = m.round_number;
    }

    const teamA: [string, string] = [m.team_a_p1, m.team_a_p2];
    const teamB: [string, string] = [m.team_b_p1, m.team_b_p2];
    const allFour = [...teamA, ...teamB];

    // Partner counts
    const keyA = pairKey(teamA[0], teamA[1]);
    const keyB = pairKey(teamB[0], teamB[1]);
    partnerCounts.set(keyA, (partnerCounts.get(keyA) ?? 0) + 1);
    partnerCounts.set(keyB, (partnerCounts.get(keyB) ?? 0) + 1);

    // Opponent counts
    for (const a of teamA) {
      for (const b of teamB) {
        const oppKey = pairKey(a, b);
        opponentCounts.set(oppKey, (opponentCounts.get(oppKey) ?? 0) + 1);
      }
    }

    // Update each player's stats
    for (const pid of allFour) {
      const h = histories.get(pid);
      if (!h) continue;
      const wasPrevRound = h.lastRoundPlayed === m.round_number - 1;
      h.matchesPlayed += 1;
      h.consecutivePlayed = wasPrevRound ? h.consecutivePlayed + 1 : 1;
      h.lastRoundPlayed = m.round_number;
      h.lastPartnerId =
        pid === teamA[0]
          ? teamA[1]
          : pid === teamA[1]
            ? teamA[0]
            : pid === teamB[0]
              ? teamB[1]
              : teamB[0];
    }

    // Reset consecutivePlayed for players who sat out this round
    for (const [pid, h] of histories) {
      if (!allFour.includes(pid) && h.lastRoundPlayed < m.round_number) {
        h.consecutivePlayed = 0;
      }
    }
  }

  return { histories, partnerCounts, opponentCounts, latestRound };
}

function evaluateSplit(
  teamA: [string, string],
  teamB: [string, string],
  histories: Map<string, PlayerHistory>,
  partnerCounts: Map<string, number>,
  opponentCounts: Map<string, number>
): ProposedLineup {
  let penalty = 0;

  // Heavy penalty for repeating a partner
  const pA = partnerCounts.get(pairKey(teamA[0], teamA[1])) ?? 0;
  const pB = partnerCounts.get(pairKey(teamB[0], teamB[1])) ?? 0;
  penalty += pA * 100 + pB * 100;

  // Extra penalty if exact same partner as their previous match
  if (histories.get(teamA[0])?.lastPartnerId === teamA[1]) penalty += 15;
  if (histories.get(teamB[0])?.lastPartnerId === teamB[1]) penalty += 15;

  // Moderate penalty for repeating opponents
  for (const a of teamA) {
    for (const b of teamB) {
      const opp = opponentCounts.get(pairKey(a, b)) ?? 0;
      penalty += opp * 20;
    }
  }

  return {
    teamA,
    teamB,
    penalty,
    signature: lineupSignature(teamA, teamB),
  };
}

function combinationsOf4(ids: string[]): [string, string, string, string][] {
  const result: [string, string, string, string][] = [];
  const n = ids.length;
  for (let i = 0; i < n - 3; i++) {
    for (let j = i + 1; j < n - 2; j++) {
      for (let k = j + 1; k < n - 1; k++) {
        for (let l = k + 1; l < n; l++) {
          result.push([ids[i], ids[j], ids[k], ids[l]]);
        }
      }
    }
  }
  return result;
}

/**
 * Generates the fairest next Americano 4-player match.
 * - Prioritizes active players with the fewest matches played (late joiners catch up fast).
 * - Breaks ties by longest wait since last round, then avoids consecutive streaks.
 * - Among the selected pool, minimizes partner repeats first, then opponent repeats.
 * - Accepts `excludeSignatures` so "Acak Ulang" returns a genuinely different lineup.
 */
export function generateNextAmericanoMatch(
  sessionPlayers: SessionPlayer[],
  matches: Match[],
  options?: {
    excludeSignatures?: string[];
    rng?: () => number;
  }
): ProposedLineup | null {
  const activePlayers = sessionPlayers.filter((sp) => sp.status === "active");
  if (activePlayers.length < 4) return null;

  const rng = options?.rng ?? Math.random;
  const excluded = new Set(options?.excludeSignatures ?? []);

  const { histories, partnerCounts, opponentCounts, latestRound } =
    computePlayerHistories(sessionPlayers, matches);

  const nextRound = latestRound + 1;

  // Compute priority rank for each active player (lower = higher priority to play next)
  const ranked = activePlayers
    .map((sp) => {
      const h = histories.get(sp.player_id)!;
      // Players who have never played get max wait priority
      const roundsWaited =
        h.lastRoundPlayed === 0
          ? nextRound + 10
          : nextRound - h.lastRoundPlayed;
      return {
        playerId: sp.player_id,
        matchesPlayed: h.matchesPlayed,
        roundsWaited,
        consecutivePlayed: h.consecutivePlayed,
        jitter: rng(),
      };
    })
    .sort((a, b) => {
      if (a.matchesPlayed !== b.matchesPlayed) {
        return a.matchesPlayed - b.matchesPlayed;
      }
      if (a.roundsWaited !== b.roundsWaited) {
        return b.roundsWaited - a.roundsWaited;
      }
      if (a.consecutivePlayed !== b.consecutivePlayed) {
        return a.consecutivePlayed - b.consecutivePlayed;
      }
      return a.jitter - b.jitter;
    });

  // Determine the fairness cutoff: take the 4th player's matchesPlayed,
  // and allow any tied players at the boundary to be considered for best pairing.
  const cutoffMatches = ranked[3].matchesPlayed;
  const mustInclude: string[] = [];
  const boundaryPool: string[] = [];

  for (const p of ranked) {
    if (p.matchesPlayed < cutoffMatches) {
      mustInclude.push(p.playerId);
    } else if (p.matchesPlayed === cutoffMatches) {
      boundaryPool.push(p.playerId);
    }
  }

  // Build candidate 4-player groups respecting strict match-count fairness
  let candidateFours: [string, string, string, string][];

  if (mustInclude.length >= 4) {
    // Take top 4 strictly by priority (plus small tie pool if > 4 have identical count & wait)
    const pool = ranked.slice(0, Math.min(ranked.length, 6)).map((p) => p.playerId);
    candidateFours = combinationsOf4(pool);
  } else {
    // Combine all mustInclude players + choose remaining slots from boundaryPool (capped at 8 for speed)
    const needed = 4 - mustInclude.length;
    const cappedBoundary = boundaryPool.slice(0, 8);
    candidateFours = [];

    const pick = (start: number, chosen: string[]) => {
      if (chosen.length === needed) {
        const four = [...mustInclude, ...chosen] as [
          string,
          string,
          string,
          string,
        ];
        candidateFours.push(four);
        return;
      }
      for (let i = start; i < cappedBoundary.length; i++) {
        pick(i + 1, [...chosen, cappedBoundary[i]]);
      }
    };
    pick(0, []);
  }

  // Evaluate all 3 team splits for every candidate 4-player group
  const waitMap = new Map(ranked.map((r) => [r.playerId, r.roundsWaited]));
  const consecMap = new Map(ranked.map((r) => [r.playerId, r.consecutivePlayed]));

  const allCandidates: { lineup: ProposedLineup; totalScore: number }[] = [];

  for (const [a, b, c, d] of candidateFours) {
    // Small bonus for including players who waited longer & penalty for consecutive streaks
    const waitPenalty =
      [a, b, c, d].reduce((acc, pid) => {
        const waited = waitMap.get(pid) ?? 0;
        const consec = consecMap.get(pid) ?? 0;
        return acc - waited * 8 + consec * 12;
      }, 0);

    const splits: [[string, string], [string, string]][] = [
      [
        [a, b],
        [c, d],
      ],
      [
        [a, c],
        [b, d],
      ],
      [
        [a, d],
        [b, c],
      ],
    ];

    for (const [tA, tB] of splits) {
      const evaluated = evaluateSplit(
        tA,
        tB,
        histories,
        partnerCounts,
        opponentCounts
      );
      allCandidates.push({
        lineup: evaluated,
        totalScore: evaluated.penalty + waitPenalty + rng() * 0.5,
      });
    }
  }

  allCandidates.sort((x, y) => x.totalScore - y.totalScore);

  // Prefer a lineup not in excluded signatures (for "Acak Ulang")
  const fresh = allCandidates.find((c) => !excluded.has(c.lineup.signature));
  return (fresh ?? allCandidates[0])?.lineup ?? null;
}

/**
 * Returns queue metadata per player for displaying play count & wait indicator in the UI.
 */
export function getPlayerQueueStats(
  sessionPlayers: SessionPlayer[],
  matches: Match[]
): Map<string, { matchesPlayed: number; roundsSinceLastPlayed: number }> {
  const { histories, latestRound } = computePlayerHistories(
    sessionPlayers,
    matches
  );
  const result = new Map<
    string,
    { matchesPlayed: number; roundsSinceLastPlayed: number }
  >();

  for (const sp of sessionPlayers) {
    const h = histories.get(sp.player_id);
    if (!h) continue;
    const roundsSinceLastPlayed =
      latestRound === 0
        ? 0
        : h.lastRoundPlayed === 0
          ? latestRound
          : latestRound - h.lastRoundPlayed;
    result.set(sp.player_id, {
      matchesPlayed: h.matchesPlayed,
      roundsSinceLastPlayed,
    });
  }

  return result;
}
