/**
 * Fair & Fun Americano Matchmaking Algorithm
 *
 * Player selection uses a 4-tier Queue-First ordering to guarantee fair rest rotation
 * and prevent fatigue streaks before optimizing partner/opponent variety & skill balance:
 *   - Tier 0: Never played yet (R1 / late joiners enter immediately, then follow normal rotation)
 *   - Tier 1: Rested >= 1 round (ordered by rounds waited DESC, matches played ASC)
 *   - Tier 2: Played 1 consecutive round (ordered by matches played ASC, back-to-back count ASC)
 *   - Tier 3: Cooldown (>= 2 consecutive rounds played; only selected if Tiers 0–2 have < 4 players)
 *
 * Additional mechanics:
 *   - Bayesian Anti-Blowout Skill Balancing: blends optional all-time player average (`playerPriorAvg`)
 *     with in-session points and applies a steep penalty (capped at +85, below partner repeat +100)
 *     to block extreme mismatches like (#1+#2) vs (#3+#4) from Round 1 onward.
 *   - Clique-Break Auto-Mix:
 *     * 8 equal-count players: performs a clean 2-player cross-swap every ~4 rounds (R3, R7, R11)
 *       when the top 4 overlaps 4/4 with 2 rounds ago and no back-to-back occurred in the last 2 rounds.
 *     * 9+ players (or 8p with late joiners): performs a 1-player cross-swap with a spread guard
 *       (`incoming.matchesPlayed <= dropped.matchesPlayed`) so match spread stays tight.
 *   - Cross-Swap Acak Ulang (5+ players): when `excludeSignatures` is provided and primary splits are
 *     exhausted, appends 1-player cross-swap candidates so reshuffling genuinely changes who sits out.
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

function pairsOf(ids: string[]): [string, string][] {
  const out: [string, string][] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      out.push([ids[i], ids[j]]);
    }
  }
  return out;
}

function countSameCourtRepeats(
  four: [string, string, string, string],
  partnerCounts: Map<string, number>,
  opponentCounts: Map<string, number>
): number {
  let total = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const k = pairKey(four[i], four[j]);
      total += (partnerCounts.get(k) ?? 0) + (opponentCounts.get(k) ?? 0);
    }
  }
  return total;
}

export function lineupSignature(
  teamA: [string, string],
  teamB: [string, string]
): string {
  const aKey = pairKey(teamA[0], teamA[1]);
  const bKey = pairKey(teamB[0], teamB[1]);
  return aKey < bKey ? `${aKey}::${bKey}` : `${bKey}::${aKey}`;
}

export function createSeededRng(seed: string): () => number {
  // FNV-1a 32-bit hash -> Mulberry32 PRNG for deterministic tie-breaking across preview & start
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computePlayerHistories(
  sessionPlayers: SessionPlayer[],
  matches: Match[],
  targetPoints = 21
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
  const statusByPlayer = new Map(
    sessionPlayers.map((sp) => [sp.player_id, sp.status])
  );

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

  // Group matches by round_number so multi-court rounds update played/rested state atomically
  const matchesByRound = new Map<number, Match[]>();
  for (const m of matches) {
    const arr = matchesByRound.get(m.round_number) ?? [];
    arr.push(m);
    matchesByRound.set(m.round_number, arr);
  }
  const sortedRounds = Array.from(matchesByRound.keys()).sort((a, b) => a - b);

  let latestRound = 0;
  let completedMatchesCount = 0;
  let totalTeamPoints = 0;

  for (const roundNumber of sortedRounds) {
    if (roundNumber > latestRound) {
      latestRound = roundNumber;
    }
    const roundMatches = matchesByRound.get(roundNumber)!;
    const playedThisRound = new Set<string>();

    for (const m of roundMatches) {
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
        playedThisRound.add(pid);
        const h = histories.get(pid);
        if (!h) continue;
        const wasPrevRound =
          h.lastRoundPlayed > 0 && h.lastRoundPlayed === roundNumber - 1;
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
        h.lastRoundPlayed = roundNumber;
        h.lastPartnerId =
          pid === teamA[0]
            ? teamA[1]
            : pid === teamA[1]
              ? teamA[0]
              : pid === teamB[0]
                ? teamB[1]
                : teamB[0];
      }
    }

    // Reset consecutivePlayed & track consecutiveRested for active players who sat out this round
    for (const [pid, h] of histories) {
      if (!playedThisRound.has(pid) && h.lastRoundPlayed < roundNumber) {
        h.consecutivePlayed = 0;
        if (
          statusByPlayer.get(pid) === "active" &&
          roundNumber >= h.joinedAtRound &&
          h.matchesPlayed > 0
        ) {
          h.consecutiveRested += 1;
          if (h.consecutiveRested >= 2) {
            h.doubleRestCount += 1;
          }
        }
      }
    }
  }

  const neutralFallback = targetPoints > 0 ? targetPoints / 2 : 10.5;
  const overallAvgPoints =
    completedMatchesCount > 0
      ? totalTeamPoints / (completedMatchesCount * 2)
      : neutralFallback;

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

export interface BalanceContext {
  enabled: boolean;
  fallbackAvg: number;
  targetPoints?: number;
  playerPriorAvg?: Record<string, number>;
  playerPriorMatches?: Record<string, number>;
}

function getPlayerAvg(
  pid: string,
  histories: Map<string, PlayerHistory>,
  balance: BalanceContext
): number {
  const h = histories.get(pid);
  const cm = h?.completedMatches ?? 0;
  const tp = h?.totalPoints ?? 0;
  const priorVal = balance.playerPriorAvg?.[pid];
  const hasPrior = typeof priorVal === "number" && Number.isFinite(priorVal);

  if (hasPrior) {
    // Hierarchical Bayesian blend: shrink sparse priors (1-2 past matches) toward neutral
    // while keeping full weight 3 for established players (or when match counts are omitted).
    const rawPriorMatches = balance.playerPriorMatches?.[pid];
    const priorWeight =
      typeof rawPriorMatches === "number" && Number.isFinite(rawPriorMatches)
        ? Math.min(3, Math.max(0, rawPriorMatches))
        : 3;
    const neutralWeight = 3 - priorWeight;
    return (balance.fallbackAvg * neutralWeight + priorVal * priorWeight + tp) / (3 + cm);
  }
  if (cm === 0) return balance.fallbackAvg;
  // Shrink single-match session noise toward neutral average (weight 2)
  return (balance.fallbackAvg * 2 + tp) / (2 + cm);
}

export function evaluateSplit(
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

  // Symmetric penalty if repeating a player's immediately previous partner (order-invariant)
  const lastPartnerPenalty = (p1: string, p2: string): number => {
    const p1Same = histories.get(p1)?.lastPartnerId === p2;
    const p2Same = histories.get(p2)?.lastPartnerId === p1;
    if (p1Same && p2Same) return 45;
    if (p1Same || p2Same) return 25;
    return 0;
  };
  penalty += lastPartnerPenalty(teamA[0], teamA[1]);
  penalty += lastPartnerPenalty(teamB[0], teamB[1]);

  // Moderate penalty for repeating opponents
  for (const a of teamA) {
    for (const b of teamB) {
      const opp = opponentCounts.get(pairKey(a, b)) ?? 0;
      penalty += opp * 12;
    }
  }

  // Steep anti-blowout team-balance penalty (active from R1 when prior exists, or after >= 2 matches):
  // Normalized to 21-point scale so 16/24/32-point sessions share identical sensitivity,
  // capped at +85 so partner variety (+100) and queue tiers always stay higher priority.
  if (balance.enabled) {
    const teamAStrength =
      getPlayerAvg(teamA[0], histories, balance) +
      getPlayerAvg(teamA[1], histories, balance);
    const teamBStrength =
      getPlayerAvg(teamB[0], histories, balance) +
      getPlayerAvg(teamB[1], histories, balance);
    const targetScale =
      balance.targetPoints && balance.targetPoints > 0
        ? balance.targetPoints / 21
        : 1;
    const balanceDiff = Math.abs(teamAStrength - teamBStrength) / targetScale;
    const linear = balanceDiff * 10;
    const steep = balanceDiff > 2.0 ? (balanceDiff - 2.0) ** 2 * 10 : 0;
    penalty += Math.min(85, linear + steep);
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
 * - Clique-Break Auto-Mix (8+ players): when the top primary group overlaps >= 3
 *   players with 2 rounds ago and nobody just played back-to-back, performs a
 *   single balanced cross-swap with Tier 2 to break repeating cliques early.
 * - Accepts `excludeSignatures` so "Acak Ulang" returns a genuinely different lineup
 *   (appending 1-player Tier 2 cross-swaps when primary splits are exhausted).
 */
export function generateNextAmericanoMatch(
  sessionPlayers: SessionPlayer[],
  matches: Match[],
  options?: {
    excludeSignatures?: string[];
    rng?: () => number;
    seedKey?: string;
    targetPoints?: number;
    playerPriorAvg?: Record<string, number>;
    playerPriorMatches?: Record<string, number>;
  }
): ProposedLineup | null {
  const activePlayers = sessionPlayers.filter((sp) => sp.status === "active");
  if (activePlayers.length < 4) return null;

  const rng =
    options?.rng ??
    (options?.seedKey ? createSeededRng(options.seedKey) : Math.random);
  const excluded = new Set(options?.excludeSignatures ?? []);
  const playerPriorAvg = options?.playerPriorAvg;
  const playerPriorMatches = options?.playerPriorMatches;
  const targetPoints = options?.targetPoints ?? 21;

  const {
    histories,
    partnerCounts,
    opponentCounts,
    latestRound,
    completedMatchesCount,
    overallAvgPoints,
  } = computePlayerHistories(sessionPlayers, matches, targetPoints);

  const hasAnyPrior =
    playerPriorAvg !== undefined &&
    activePlayers.some((sp) => {
      const v = playerPriorAvg[sp.player_id];
      const pm = playerPriorMatches?.[sp.player_id];
      const hasMatches = pm === undefined || (Number.isFinite(pm) && pm > 0);
      return typeof v === "number" && Number.isFinite(v) && hasMatches;
    });

  const balance: BalanceContext = {
    enabled: completedMatchesCount >= 2 || hasAnyPrior,
    fallbackAvg: overallAvgPoints,
    targetPoints,
    playerPriorAvg,
    playerPriorMatches,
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
  const boundaryCap =
    needed <= 1 ? boundaryPool.length : needed === 2 ? 20 : needed === 3 ? 14 : 12;
  const cappedBoundary = boundaryPool.slice(0, boundaryCap);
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
    // Light anti-kloter tie-breaker (* 2) to encourage fresh encounters without hurting skill balance
    const familiarityPenalty =
      countSameCourtRepeats(four, partnerCounts, opponentCounts) * 2;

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
        totalScore:
          evaluated.lineup.penalty +
          tiePenalty +
          familiarityPenalty +
          rng() * 0.5,
      });
    }
  }

  primaryCandidates.sort((x, y) => x.totalScore - y.totalScore);

  // Clique-Break Auto-Mix (8+ players):
  // If the top primary 4-player group overlaps >= 3 players with 2 rounds ago and
  // nobody just played back-to-back, allow a single balanced 1-player cross-swap
  // with Tier 2 (consecutivePlayed === 1), only dropping players with Tier 1 &
  // roundsWaited === 2 so Tier 0 newcomers and double-rested players stay locked.
  const allCandidates: { lineup: ProposedLineup; totalScore: number }[] = [];
  const tier2Pool = ranked.filter((r) => r.tier === 2);
  const bestPrimary = primaryCandidates[0];
  let addedAutoMix = false;

  const buildCrossSwapCandidates = (
    baseFour: [string, string, string, string],
    filterStrict: boolean,
    incomingPool: RankedPlayer[] = tier2Pool
  ): { lineup: ProposedLineup; totalScore: number }[] => {
    const swappableIndices = [0, 1, 2, 3].filter((idx) => {
      const r = rankedMap.get(baseFour[idx])!;
      if (filterStrict) {
        return r.tier === 1 && r.roundsWaited === 2;
      }
      // For Acak Ulang (reshuffle), allow swapping any non-Tier-0 player who hasn't double-rested
      return r.tier !== 0 && !(r.tier === 1 && r.roundsWaited >= 3);
    });
    if (swappableIndices.length === 0 || incomingPool.length === 0) return [];

    const baseSet = new Set(baseFour);
    const eligibleIncoming = incomingPool.filter(
      (inc) => !baseSet.has(inc.playerId)
    );
    if (eligibleIncoming.length === 0) return [];

    const minPrimaryPartnerRepeats = Math.min(
      ...primaryCandidates.map((c) => c.partnerRepeats)
    );
    const primarySameCourtRepeats = countSameCourtRepeats(
      baseFour,
      partnerCounts,
      opponentCounts
    );
    const results: { lineup: ProposedLineup; totalScore: number }[] = [];

    for (const dropIdx of swappableIndices) {
      const dropped = rankedMap.get(baseFour[dropIdx])!;
      const keptThree = baseFour.filter((_, idx) => idx !== dropIdx);

      for (const incoming of eligibleIncoming) {
        // Spread guard on auto-mix: never widen match spread by pulling someone who already played more
        if (filterStrict && incoming.matchesPlayed > dropped.matchesPlayed) {
          continue;
        }
        const mixedFour = [...keptThree, incoming.playerId] as [
          string,
          string,
          string,
          string,
        ];
        if (filterStrict) {
          const mixedSameCourtRepeats = countSameCourtRepeats(
            mixedFour,
            partnerCounts,
            opponentCounts
          );
          if (mixedSameCourtRepeats >= primarySameCourtRepeats) continue;
        }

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
          if (
            !filterStrict ||
            evaluated.partnerRepeats <= minPrimaryPartnerRepeats
          ) {
            results.push({
              lineup: evaluated.lineup,
              totalScore:
                evaluated.lineup.penalty + swapFairnessPenalty + rng() * 0.5,
            });
          }
        }
      }
    }

    results.sort((x, y) => x.totalScore - y.totalScore);
    return results;
  };

  const buildTwoPlayerSwapCandidates = (
    baseFour: [string, string, string, string]
  ): { lineup: ProposedLineup; totalScore: number }[] => {
    if (tier2Pool.length !== 4) return [];
    const tier2Ids = tier2Pool.map((r) => r.playerId);
    const results: { lineup: ProposedLineup; totalScore: number }[] = [];

    for (const keep2 of pairsOf(baseFour)) {
      const drop2 = baseFour.filter((pid) => !keep2.includes(pid));
      for (const in2 of pairsOf(tier2Ids)) {
        const mixedFour = [...keep2, ...in2] as [string, string, string, string];
        let swapFairnessPenalty = 0;
        for (const id of in2) {
          const r = rankedMap.get(id)!;
          swapFairnessPenalty += r.backToBackCount * 60 + r.matchesPlayed * 15;
        }
        for (const id of drop2) {
          const r = rankedMap.get(id)!;
          swapFairnessPenalty += r.doubleRestCount * 60 - r.matchesPlayed * 15;
        }
        const familiarityPenalty =
          countSameCourtRepeats(mixedFour, partnerCounts, opponentCounts) * 10;

        for (const [tA, tB] of threeSplitsOf(mixedFour)) {
          const evaluated = evaluateSplit(
            tA,
            tB,
            histories,
            partnerCounts,
            opponentCounts,
            balance
          );
          results.push({
            lineup: evaluated.lineup,
            totalScore:
              evaluated.lineup.penalty +
              swapFairnessPenalty +
              familiarityPenalty +
              rng() * 0.5,
          });
        }
      }
    }

    results.sort((x, y) => x.totalScore - y.totalScore);
    return results;
  };

  if (bestPrimary) {
    const bestPrimaryFour: [string, string, string, string] = [
      ...bestPrimary.lineup.teamA,
      ...bestPrimary.lineup.teamB,
    ];
    const noRecentBackToBack = !ranked.some((r) => r.consecutivePlayed >= 2);
    const prev1 = matches.find((m) => m.round_number === nextRound - 1);
    const twoRoundsAgo = matches.find((m) => m.round_number === nextRound - 2);
    const threeRoundsAgo = matches.find((m) => m.round_number === nextRound - 3);

    const hadBackToBackInLastTwoRounds = (() => {
      if (!noRecentBackToBack) return true;
      if (prev1 && twoRoundsAgo) {
        const s1 = new Set([
          prev1.team_a_p1,
          prev1.team_a_p2,
          prev1.team_b_p1,
          prev1.team_b_p2,
        ]);
        const s2 = [
          twoRoundsAgo.team_a_p1,
          twoRoundsAgo.team_a_p2,
          twoRoundsAgo.team_b_p1,
          twoRoundsAgo.team_b_p2,
        ];
        if (s2.some((p) => s1.has(p))) return true;
      }
      if (twoRoundsAgo && threeRoundsAgo) {
        const s2 = new Set([
          twoRoundsAgo.team_a_p1,
          twoRoundsAgo.team_a_p2,
          twoRoundsAgo.team_b_p1,
          twoRoundsAgo.team_b_p2,
        ]);
        const s3 = [
          threeRoundsAgo.team_a_p1,
          threeRoundsAgo.team_a_p2,
          threeRoundsAgo.team_b_p1,
          threeRoundsAgo.team_b_p2,
        ];
        if (s3.some((p) => s2.has(p))) return true;
      }
      return false;
    })();

    const is8pAllEqualPlayed =
      activePlayers.length === 8 &&
      ranked.every((r) => r.matchesPlayed === ranked[0].matchesPlayed);

    if (
      activePlayers.length >= 8 &&
      noRecentBackToBack &&
      tier2Pool.length > 0 &&
      twoRoundsAgo !== undefined
    ) {
      const twoRoundsAgoSet = new Set([
        twoRoundsAgo.team_a_p1,
        twoRoundsAgo.team_a_p2,
        twoRoundsAgo.team_b_p1,
        twoRoundsAgo.team_b_p2,
      ]);
      const overlapTwoAgo = bestPrimaryFour.filter((pid) =>
        twoRoundsAgoSet.has(pid)
      ).length;
      const allPrimarySwappable = bestPrimaryFour.every((pid) => {
        const r = rankedMap.get(pid)!;
        return r.tier === 1 && r.roundsWaited === 2;
      });

      if (
        is8pAllEqualPlayed &&
        !hadBackToBackInLastTwoRounds &&
        overlapTwoAgo === 4 &&
        allPrimarySwappable &&
        tier2Pool.length === 4
      ) {
        // 8-player equal-count clean 2-player swap (fires on R3, R7, R11 -> spread stays 0 on even rounds)
        const twoSwapCandidates = buildTwoPlayerSwapCandidates(bestPrimaryFour);
        if (twoSwapCandidates.length > 0) {
          allCandidates.push(...twoSwapCandidates);
          addedAutoMix = true;
        }
      } else if (overlapTwoAgo >= 3 && !is8pAllEqualPlayed) {
        // 9+ players or 8p with late joiners: 1-player cross-swap with spread guard
        const mixCandidates = buildCrossSwapCandidates(bestPrimaryFour, true);
        if (mixCandidates.length > 0) {
          allCandidates.push(...mixCandidates);
          addedAutoMix = true;
        }
      }
    }

    for (const c of primaryCandidates) {
      allCandidates.push({ lineup: c.lineup, totalScore: c.totalScore });
    }

    // Unblock "Acak Ulang": once primary (and any strict auto-mix) splits are excluded,
    // append relaxed 1-player cross-swaps (for 5+ players) so reshuffling keeps exploring fresh groups.
    if (excluded.size > 0 && activePlayers.length >= 5) {
      const baseSet = new Set(bestPrimaryFour);
      const nonPrimaryActive = ranked.filter((r) => !baseSet.has(r.playerId));
      const reshufflePool =
        tier2Pool.some((r) => !baseSet.has(r.playerId))
          ? tier2Pool
          : nonPrimaryActive;
      const reshuffleCrossSwaps = buildCrossSwapCandidates(
        bestPrimaryFour,
        false,
        reshufflePool
      );
      const seenSigs = new Set(allCandidates.map((c) => c.lineup.signature));
      for (const cand of reshuffleCrossSwaps) {
        if (!seenSigs.has(cand.lineup.signature)) {
          seenSigs.add(cand.lineup.signature);
          allCandidates.push(cand);
        }
      }
      // Also allow swapping against all remaining active players if Tier 2 pool was narrow
      if (reshufflePool !== nonPrimaryActive && nonPrimaryActive.length > 0) {
        const extraCrossSwaps = buildCrossSwapCandidates(
          bestPrimaryFour,
          false,
          nonPrimaryActive
        );
        for (const cand of extraCrossSwaps) {
          if (!seenSigs.has(cand.lineup.signature)) {
            seenSigs.add(cand.lineup.signature);
            allCandidates.push(cand);
          }
        }
      }
    }
    void addedAutoMix;
  }

  // Prefer a lineup not in excluded signatures (for "Acak Ulang")
  const fresh = allCandidates.find((c) => !excluded.has(c.lineup.signature));
  return (fresh ?? allCandidates[0])?.lineup ?? null;
}

export interface NextUpPlayer {
  playerId: string;
  tier: 0 | 1 | 2 | 3;
  matchesPlayed: number;
  roundsWaited: number;
  satOutRounds: number;
  isOnCourtNow: boolean;
  reasonLabel: string;
}

export interface NextUpPreview {
  nextRoundNumber: number;
  nextPlayers: NextUpPlayer[];
  waitingBench: NextUpPlayer[];
}

/**
 * Deterministic preview of the 4 players scheduled for the next round
 * and the remaining active bench players in queue order.
 * Uses a fixed `rng` so live score taps on the active match never reshuffle the preview.
 */
export function getNextUpPreview(
  sessionPlayers: SessionPlayer[],
  matches: Match[],
  options?: {
    seedKey?: string;
    targetPoints?: number;
    playerPriorAvg?: Record<string, number>;
    playerPriorMatches?: Record<string, number>;
  }
): NextUpPreview | null {
  const activePlayers = sessionPlayers.filter((sp) => sp.status === "active");
  if (activePlayers.length < 4) return null;

  const activeMatch = matches.find((m) => m.status === "playing") ?? null;
  const onCourtSet = new Set(
    activeMatch
      ? [
          activeMatch.team_a_p1,
          activeMatch.team_a_p2,
          activeMatch.team_b_p1,
          activeMatch.team_b_p2,
        ]
      : []
  );

  const targetPoints = options?.targetPoints ?? 21;
  const { histories, latestRound } = computePlayerHistories(
    sessionPlayers,
    matches,
    targetPoints
  );
  const proposed = generateNextAmericanoMatch(sessionPlayers, matches, {
    rng: options?.seedKey ? undefined : () => 0.5,
    seedKey: options?.seedKey,
    targetPoints,
    playerPriorAvg: options?.playerPriorAvg,
    playerPriorMatches: options?.playerPriorMatches,
  });
  if (!proposed) return null;

  const nextRoundNumber = latestRound + 1;

  const buildEntry = (playerId: string): NextUpPlayer => {
    const h = histories.get(playerId)!;
    const roundsWaited =
      h.lastRoundPlayed === 0
        ? nextRoundNumber
        : nextRoundNumber - h.lastRoundPlayed;
    const satOutRounds =
      h.lastRoundPlayed === 0 ? 0 : Math.max(0, roundsWaited - 1);
    const tier: 0 | 1 | 2 | 3 =
      h.matchesPlayed === 0
        ? 0
        : h.consecutivePlayed === 0
          ? 1
          : h.consecutivePlayed === 1
            ? 2
            : 3;
    const isOnCourtNow = onCourtSet.has(playerId);

    let reasonLabel: string;
    if (tier === 0) {
      reasonLabel = latestRound > 0 ? "Baru masuk" : "Siap";
    } else if (isOnCourtNow && tier === 2) {
      reasonLabel = "Lanjut";
    } else if (isOnCourtNow && tier === 3) {
      reasonLabel = "Cooldown";
    } else if (tier === 1 && satOutRounds >= 2) {
      reasonLabel = `Tunggu ${satOutRounds}r`;
    } else if (tier === 1) {
      reasonLabel = "Siap masuk";
    } else if (tier === 2) {
      reasonLabel = "Lanjut";
    } else {
      reasonLabel = "Cooldown";
    }

    return {
      playerId,
      tier,
      matchesPlayed: h.matchesPlayed,
      roundsWaited,
      satOutRounds,
      isOnCourtNow,
      reasonLabel,
    };
  };

  const sortQueue = (a: NextUpPlayer, b: NextUpPlayer) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    if (a.roundsWaited !== b.roundsWaited) return b.roundsWaited - a.roundsWaited;
    return a.matchesPlayed - b.matchesPlayed;
  };

  const nextIds = [...proposed.teamA, ...proposed.teamB];
  const nextIdSet = new Set(nextIds);

  const nextEntries = nextIds.map(buildEntry);
  const benchEntering = nextEntries
    .filter((p) => !p.isOnCourtNow)
    .sort(sortQueue);
  const stayingOnCourt = nextEntries
    .filter((p) => p.isOnCourtNow)
    .sort(sortQueue);
  const nextPlayers = [...benchEntering, ...stayingOnCourt];

  const waitingBench = activePlayers
    .filter(
      (sp) => !nextIdSet.has(sp.player_id) && !onCourtSet.has(sp.player_id)
    )
    .map((sp) => buildEntry(sp.player_id))
    .sort(sortQueue);

  return {
    nextRoundNumber,
    nextPlayers,
    waitingBench,
  };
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
