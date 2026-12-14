/**
 * Fair Americano Matchmaking Algorithm
 *
 * Player selection uses a 4-tier Queue-First ordering to guarantee fair rest rotation
 * and prevent fatigue streaks before optimizing partner/opponent variety:
 *   - Tier 0: Never played yet (R1 / late joiners enter immediately, then follow normal rotation)
 *   - Tier 1: Rested >= 1 round (ordered by rounds waited DESC, matches played ASC)
 *   - Tier 2: Played 1 consecutive round (ordered by matches played ASC, back-to-back count ASC)
 *   - Tier 3: Cooldown (>= 2 consecutive rounds played; only selected if Tiers 0–2 have < 4 players)
 *
 * Additional mechanics:
 *   - Light Auto-Mix (8+ / 4k players): keeps 1-play / 1-rest rhythm until a locked 4-player clique
 *     exhausts fresh partner splits (minPrimaryPartnerRepeats >= 2) with no recent back-to-back,
 *     then performs a single balanced cross-swap with Tier 2.
 *   - Subtle Team-Strength Balancing: active after >= 2 completed matches in the current session,
 *     adds a capped penalty (max +35) proportional to team avg-point gap so (#1+#4) vs (#2+#3)
 *     is preferred over (#1+#2) vs (#3+#4), without overriding partner-repeat (+100) or queue tiers.
 */

import type { Match, ProposedLineup, SessionPlayer } from "./types";

interface PlayerHistory {
  playerId: string;
  matchesPlayed: number;
  completedMatches: number;
  totalPoints: number;
  lastRoundPlayed: number; // 0 if never played yet
  consecutivePlayed: number;
  consecutiveRested: number;
  backToBackCount: number;
  doubleRestCount: number;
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
  completedMatchesCount: number;
  overallAvgPoints: number;
} {
  const histories = new Map<string, PlayerHistory>();
  const partnerCounts = new Map<string, number>();
  const opponentCounts = new Map<string, number>();

  for (const sp of sessionPlayers) {
    histories.set(sp.player_id, {
      playerId: sp.player_id,
      matchesPlayed: 0,
      completedMatches: 0,
      totalPoints: 0,
      lastRoundPlayed: 0,
      consecutivePlayed: 0,
      consecutiveRested: 0,
      backToBackCount: 0,
      doubleRestCount: 0,
      joinedAtRound: sp.joined_at_round,
      lastPartnerId: null,
    });
  }

  const ordered = [...matches].sort((a, b) => a.round_number - b.round_number);
  let latestRound = 0;
  let completedMatchesCount = 0;
  let totalTeamPoints = 0;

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

    // Track completed match scores for subtle team-strength balancing
    if (m.status === "completed") {
      completedMatchesCount += 1;
      totalTeamPoints += m.score_a + m.score_b;
    }

    // Update each player's stats
    for (const pid of allFour) {
      const h = histories.get(pid);
      if (!h) continue;
      const wasPrevRound = h.lastRoundPlayed === m.round_number - 1;
      h.matchesPlayed += 1;
      if (m.status === "completed") {
        h.completedMatches += 1;
        const isTeamA = pid === teamA[0] || pid === teamA[1];
        h.totalPoints += isTeamA ? m.score_a : m.score_b;
      }
      h.consecutivePlayed = wasPrevRound ? h.consecutivePlayed + 1 : 1;
      if (h.consecutivePlayed >= 2) {
        h.backToBackCount += 1;
      }
      h.consecutiveRested = 0;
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

    // Reset consecutivePlayed & track consecutiveRested for players who sat out this round
    for (const [pid, h] of histories) {
      if (!allFour.includes(pid) && h.lastRoundPlayed < m.round_number) {
        h.consecutivePlayed = 0;
        if (m.round_number >= h.joinedAtRound && h.matchesPlayed > 0) {
          h.consecutiveRested += 1;
          if (h.consecutiveRested >= 2) {
            h.doubleRestCount += 1;
          }
        }
      }
    }
  }

  const overallAvgPoints =
    completedMatchesCount > 0
      ? totalTeamPoints / (completedMatchesCount * 2)
      : 10.5;

  return {
    histories,
    partnerCounts,
    opponentCounts,
    latestRound,
    completedMatchesCount,
    overallAvgPoints,
  };
}

interface EvaluatedSplit {
  lineup: ProposedLineup;
  partnerRepeats: number;
}

interface BalanceContext {
  enabled: boolean;
  fallbackAvg: number;
}

function getPlayerAvg(
  pid: string,
  histories: Map<string, PlayerHistory>,
  fallbackAvg: number
): number {
  const h = histories.get(pid);
  if (!h || h.completedMatches === 0) return fallbackAvg;
  return h.totalPoints / h.completedMatches;
}

function evaluateSplit(
  teamA: [string, string],
  teamB: [string, string],
  histories: Map<string, PlayerHistory>,
  partnerCounts: Map<string, number>,
  opponentCounts: Map<string, number>,
  balance: BalanceContext
): EvaluatedSplit {
  let penalty = 0;

  // Heavy penalty for repeating a partner
  const pA = partnerCounts.get(pairKey(teamA[0], teamA[1])) ?? 0;
  const pB = partnerCounts.get(pairKey(teamB[0], teamB[1])) ?? 0;
  const partnerRepeats = pA + pB;
  penalty += partnerRepeats * 100;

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

  // Subtle team-balance penalty (active after >= 2 completed matches in this session):
  // Prefers (#1 + #4) vs (#2 + #3) over lopsided (#1 + #2) vs (#3 + #4),
  // capped at +35 so partner variety (+100) and queue fairness always stay higher priority.
  if (balance.enabled) {
    const teamAStrength =
      getPlayerAvg(teamA[0], histories, balance.fallbackAvg) +
      getPlayerAvg(teamA[1], histories, balance.fallbackAvg);
    const teamBStrength =
      getPlayerAvg(teamB[0], histories, balance.fallbackAvg) +
      getPlayerAvg(teamB[1], histories, balance.fallbackAvg);
    const balanceDiff = Math.abs(teamAStrength - teamBStrength);
    penalty += Math.min(35, balanceDiff * 6);
  }

  return {
    lineup: {
      teamA,
      teamB,
      penalty,
      signature: lineupSignature(teamA, teamB),
    },
    partnerRepeats,
  };
}

function threeSplitsOf(
  four: [string, string, string, string]
): [[string, string], [string, string]][] {
  const [a, b, c, d] = four;
  return [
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
}

interface RankedPlayer {
  playerId: string;
  tier: 0 | 1 | 2 | 3;
  matchesPlayed: number;
  roundsWaited: number;
  consecutivePlayed: number;
  backToBackCount: number;
  doubleRestCount: number;
  joinedAtRound: number;
  jitter: number;
}

/**
 * Strict queue-fairness ordering that pairing penalties cannot override:
 * - Tier 0: Never played yet (immediate entry for R1 / late joiners)
 * - Tier 1: Rested >= 1 round (longest wait first, then fewest matches)
 * - Tier 2: Played 1 round (fewest matches, then fewest back-to-backs)
 * - Tier 3: Played 2+ consecutive rounds (cooldown — only picked if < 4 players in Tiers 0-2)
 */
function compareQueueBucket(a: RankedPlayer, b: RankedPlayer): number {
  if (a.tier !== b.tier) return a.tier - b.tier;

  if (a.tier === 0) {
    return a.joinedAtRound - b.joinedAtRound;
  }

  if (a.tier === 1) {
    if (a.roundsWaited !== b.roundsWaited) {
      return b.roundsWaited - a.roundsWaited;
    }
    return a.matchesPlayed - b.matchesPlayed;
  }

  if (a.tier === 2) {
    if (a.matchesPlayed !== b.matchesPlayed) {
      return a.matchesPlayed - b.matchesPlayed;
    }
    return a.backToBackCount - b.backToBackCount;
  }

  // Tier 3 (cooldown)
  if (a.consecutivePlayed !== b.consecutivePlayed) {
    return a.consecutivePlayed - b.consecutivePlayed;
  }
  return a.matchesPlayed - b.matchesPlayed;
}

/**
 * Generates the fairest next Americano 4-player match.
 * - Queue-first: prioritizes new arrivals and rested players over pairing variety,
 *   preventing double rests while others play back-to-back.
 * - Fatigue cap: players with 2+ consecutive matches enter cooldown (Tier 3),
 *   preventing late-joiner 3x-4x non-stop streaks.
 * - Light Auto-Mix (8 / 4k players): maintains 1-play / 1-rest rhythm until a
 *   locked 4-player clique exhausts all 3 unique partnerships, then performs a
 *   single balanced cross-swap so everyone gets to mix.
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

  const {
    histories,
    partnerCounts,
    opponentCounts,
    latestRound,
    completedMatchesCount,
    overallAvgPoints,
  } = computePlayerHistories(sessionPlayers, matches);

  const balance: BalanceContext = {
    enabled: completedMatchesCount >= 2,
    fallbackAvg: overallAvgPoints,
  };

  const nextRound = latestRound + 1;

  const ranked: RankedPlayer[] = activePlayers
    .map((sp) => {
      const h = histories.get(sp.player_id)!;
      const roundsWaited =
        h.lastRoundPlayed === 0 ? nextRound : nextRound - h.lastRoundPlayed;
      const tier: 0 | 1 | 2 | 3 =
        h.matchesPlayed === 0
          ? 0
          : h.consecutivePlayed === 0
            ? 1
            : h.consecutivePlayed === 1
              ? 2
              : 3;

      return {
        playerId: sp.player_id,
        tier,
        matchesPlayed: h.matchesPlayed,
        roundsWaited,
        consecutivePlayed: h.consecutivePlayed,
        backToBackCount: h.backToBackCount,
        doubleRestCount: h.doubleRestCount,
        joinedAtRound: h.joinedAtRound,
        jitter: rng(),
      };
    })
    .sort((a, b) => {
      const bucketDiff = compareQueueBucket(a, b);
      if (bucketDiff !== 0) return bucketDiff;
      if (a.doubleRestCount !== b.doubleRestCount) {
        return b.doubleRestCount - a.doubleRestCount;
      }
      if (a.backToBackCount !== b.backToBackCount) {
        return a.backToBackCount - b.backToBackCount;
      }
      return a.jitter - b.jitter;
    });

  const rankedMap = new Map(ranked.map((r) => [r.playerId, r]));

  // Strict queue-bucket cutoff at the 4th player
  const cutoff = ranked[3];
  const mustInclude: string[] = [];
  const boundaryPool: string[] = [];

  for (const p of ranked) {
    const cmp = compareQueueBucket(p, cutoff);
    if (cmp < 0) {
      mustInclude.push(p.playerId);
    } else if (cmp === 0) {
      boundaryPool.push(p.playerId);
    }
  }

  const needed = 4 - mustInclude.length;
  const cappedBoundary = boundaryPool.slice(0, 8);
  const candidateFours: [string, string, string, string][] = [];

  const pick = (start: number, chosen: string[]) => {
    if (chosen.length === needed) {
      candidateFours.push([
        ...mustInclude,
        ...chosen,
      ] as [string, string, string, string]);
      return;
    }
    for (let i = start; i < cappedBoundary.length; i++) {
      pick(i + 1, [...chosen, cappedBoundary[i]]);
    }
  };
  pick(0, []);

  // Score all 3 splits for every primary candidate 4-player group
  const primaryCandidates: {
    lineup: ProposedLineup;
    partnerRepeats: number;
    totalScore: number;
  }[] = [];

  for (const four of candidateFours) {
    const tiePenalty = four.reduce((acc, pid) => {
      const r = rankedMap.get(pid)!;
      return acc - r.doubleRestCount * 5 + r.backToBackCount * 5;
    }, 0);

    for (const [tA, tB] of threeSplitsOf(four)) {
      const evaluated = evaluateSplit(
        tA,
        tB,
        histories,
        partnerCounts,
        opponentCounts,
        balance
      );
      primaryCandidates.push({
        lineup: evaluated.lineup,
        partnerRepeats: evaluated.partnerRepeats,
        totalScore: evaluated.lineup.penalty + tiePenalty + rng() * 0.5,
      });
    }
  }

  primaryCandidates.sort((x, y) => x.totalScore - y.totalScore);

  // Light Auto-Mix for 8 (or 4k >= 8) players:
  // If strict 1-play / 1-rest locks the exact same 4 players into a repeating clique
  // where EVERY split forces both teams to repeat partners (minPrimaryPartnerRepeats >= 2),
  // allow a single balanced 1-player cross-swap with Tier 2 (consecutivePlayed === 1)
  // so the two cliques mix cleanly without causing frequent double rests or 3x streaks.
  const allCandidates: { lineup: ProposedLineup; totalScore: number }[] = [];

  const isLockedRestedClique =
    activePlayers.length >= 8 &&
    activePlayers.length % 4 === 0 &&
    candidateFours.length === 1 &&
    candidateFours[0].every((pid) => {
      const r = rankedMap.get(pid)!;
      return r.tier === 1 && r.roundsWaited === 2;
    });

  if (isLockedRestedClique) {
    const minPrimaryPartnerRepeats = Math.min(
      ...primaryCandidates.map((c) => c.partnerRepeats)
    );
    const tier2Pool = ranked.filter((r) => r.tier === 2);

    // Check that the rested 4 is truly repeating the same 4-player clique from 2 rounds ago
    const twoRoundsAgo = matches.find((m) => m.round_number === nextRound - 2);
    const restedSet = new Set(candidateFours[0]);
    const sameFourAsTwoRoundsAgo =
      twoRoundsAgo !== undefined &&
      [
        twoRoundsAgo.team_a_p1,
        twoRoundsAgo.team_a_p2,
        twoRoundsAgo.team_b_p1,
        twoRoundsAgo.team_b_p2,
      ].every((pid) => restedSet.has(pid));

    // Avoid firing Auto-Mix if someone just played back-to-back in the previous round
    const noRecentBackToBack = !ranked.some((r) => r.consecutivePlayed >= 2);

    if (
      sameFourAsTwoRoundsAgo &&
      noRecentBackToBack &&
      minPrimaryPartnerRepeats >= 2 &&
      tier2Pool.length > 0
    ) {
      const restedFour = candidateFours[0];
      const mixCandidates: { lineup: ProposedLineup; totalScore: number }[] =
        [];

      for (let dropIdx = 0; dropIdx < 4; dropIdx++) {
        const dropped = rankedMap.get(restedFour[dropIdx])!;
        const keptThree = restedFour.filter((_, idx) => idx !== dropIdx);

        for (const incoming of tier2Pool) {
          const mixedFour = [...keptThree, incoming.playerId] as [
            string,
            string,
            string,
            string,
          ];
          const swapFairnessPenalty =
            incoming.backToBackCount * 25 +
            incoming.matchesPlayed * 10 +
            dropped.doubleRestCount * 25 -
            dropped.matchesPlayed * 10;

          for (const [tA, tB] of threeSplitsOf(mixedFour)) {
            const evaluated = evaluateSplit(
              tA,
              tB,
              histories,
              partnerCounts,
              opponentCounts,
              balance
            );
            if (evaluated.partnerRepeats < minPrimaryPartnerRepeats) {
              mixCandidates.push({
                lineup: evaluated.lineup,
                totalScore:
                  evaluated.lineup.penalty + swapFairnessPenalty + rng() * 0.5,
              });
            }
          }
        }
      }

      if (mixCandidates.length > 0) {
        mixCandidates.sort((x, y) => x.totalScore - y.totalScore);
        allCandidates.push(...mixCandidates);
      }
    }
  }

  for (const c of primaryCandidates) {
    allCandidates.push({ lineup: c.lineup, totalScore: c.totalScore });
  }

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
