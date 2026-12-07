export type TeamSide = "A" | "B";

export interface ServeState {
  interval: number;
  servingTeam: TeamSide;
  /** 1-indexed serve count within the current turn (e.g., 1..5) */
  serveNumberInTurn: number;
  /** Total serves in this turn (usually 5, or 1 on the 21st point) */
  servesInThisTurn: number;
  /** True on the final deciding point (e.g. total === 20 in a 21-point match) */
  isFinalPoint: boolean;
  /** True right when total hits a switch boundary (5, 10, 15, 20) */
  isSwitchPoint: boolean;
  isComplete: boolean;
}

export function getServeInterval(targetPoints: number): number {
  if (targetPoints === 21) return 5;
  if (targetPoints % 4 === 0) return 4;
  return 5;
}

export function getServeState(
  scoreA: number,
  scoreB: number,
  targetPoints: number,
  firstServer: TeamSide = "A"
): ServeState {
  const interval = getServeInterval(targetPoints);
  const total = Math.max(0, scoreA + scoreB);
  const isComplete = total >= targetPoints;
  const effectiveTotal = Math.min(total, Math.max(0, targetPoints - 1));

  const blockIndex = Math.floor(effectiveTotal / interval);
  const otherTeam: TeamSide = firstServer === "A" ? "B" : "A";
  const servingTeam: TeamSide =
    blockIndex % 2 === 0 ? firstServer : otherTeam;

  const blockStart = blockIndex * interval;
  const servesInThisTurn = Math.min(interval, targetPoints - blockStart);
  const serveNumberInTurn = effectiveTotal - blockStart + 1;
  const isFinalPoint = !isComplete && total === targetPoints - 1;
  const isSwitchPoint =
    !isComplete && total > 0 && total % interval === 0;

  return {
    interval,
    servingTeam,
    serveNumberInTurn,
    servesInThisTurn,
    isFinalPoint,
    isSwitchPoint,
    isComplete,
  };
}
