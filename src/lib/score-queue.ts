export interface ScoreUpdateItem {
  matchId: string;
  scoreA: number;
  scoreB: number;
  status?: "playing" | "completed";
}

interface PendingWaiter {
  resolve: () => void;
  reject: (err: unknown) => void;
}

interface MatchQueueState {
  inFlight: boolean;
  queued: ScoreUpdateItem | null;
  waiters: PendingWaiter[];
}

/**
 * Serializes score updates per match and coalesces rapid intermediate taps
 * into the latest target score so out-of-order RPCs cannot corrupt live state.
 */
export function createScoreUpdateQueue(
  executor: (item: ScoreUpdateItem) => Promise<void>
) {
  const states = new Map<string, MatchQueueState>();

  const flush = async (matchId: string, firstItem: ScoreUpdateItem, firstWaiters: PendingWaiter[]) => {
    let currentItem: ScoreUpdateItem | null = firstItem;
    let currentWaiters: PendingWaiter[] = firstWaiters;

    while (currentItem) {
      try {
        await executor(currentItem);
        for (const w of currentWaiters) w.resolve();
      } catch (err) {
        for (const w of currentWaiters) w.reject(err);
        const state = states.get(matchId);
        if (state) {
          for (const w of state.waiters) w.reject(err);
          states.delete(matchId);
        }
        return;
      }

      const state = states.get(matchId);
      if (state?.queued) {
        currentItem = state.queued;
        currentWaiters = state.waiters;
        state.queued = null;
        state.waiters = [];
      } else {
        states.delete(matchId);
        currentItem = null;
      }
    }
  };

  const enqueue = (item: ScoreUpdateItem): Promise<void> => {
    return new Promise<void>((resolve, reject) => {
      const existing = states.get(item.matchId);
      if (existing && existing.inFlight) {
        // Never downgrade a queued "completed" transition back to a plain live tap
        const preservedStatus =
          existing.queued?.status === "completed" && item.status !== "completed"
            ? "completed"
            : item.status;
        existing.queued =
          preservedStatus !== undefined
            ? { ...item, status: preservedStatus }
            : item;
        existing.waiters.push({ resolve, reject });
        return;
      }

      const state: MatchQueueState = {
        inFlight: true,
        queued: null,
        waiters: [],
      };
      states.set(item.matchId, state);
      void flush(item.matchId, item, [{ resolve, reject }]);
    });
  };

  const hasPending = (matchId: string): boolean => states.has(matchId);
  const hasAnyPending = (): boolean => states.size > 0;

  return { enqueue, hasPending, hasAnyPending };
}
