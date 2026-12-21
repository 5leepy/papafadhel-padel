import { describe, expect, it } from "vitest";
import { createScoreUpdateQueue } from "./score-queue";

describe("createScoreUpdateQueue", () => {
  it("serializes and coalesces rapid score taps for the same match", async () => {
    const calls: Array<{ matchId: string; scoreA: number; scoreB: number }> = [];
    let releaseFirst!: () => void;

    const queue = createScoreUpdateQueue(async (item) => {
      calls.push(item);
      if (calls.length === 1) {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }
    });

    const p1 = queue.enqueue({ matchId: "m1", scoreA: 1, scoreB: 0 });
    const p2 = queue.enqueue({ matchId: "m1", scoreA: 2, scoreB: 0 });
    const p3 = queue.enqueue({ matchId: "m1", scoreA: 3, scoreB: 0 });

    expect(queue.hasPending("m1")).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({ matchId: "m1", scoreA: 1, scoreB: 0 });

    releaseFirst();
    await Promise.all([p1, p2, p3]);

    // Rapid intermediate tap (2,0) was coalesced into latest (3,0)
    expect(calls).toEqual([
      { matchId: "m1", scoreA: 1, scoreB: 0 },
      { matchId: "m1", scoreA: 3, scoreB: 0 },
    ]);
    expect(queue.hasPending("m1")).toBe(false);
  });

  it("propagates errors and clears pending state on failure", async () => {
    const queue = createScoreUpdateQueue(async () => {
      throw new Error("OFFLINE");
    });

    await expect(
      queue.enqueue({ matchId: "m1", scoreA: 5, scoreB: 2 })
    ).rejects.toThrow("OFFLINE");
    expect(queue.hasPending("m1")).toBe(false);
  });

  it("aborts queued follow-up taps when the in-flight request fails", async () => {
    let attempts = 0;
    let rejectFirst!: (err: Error) => void;

    const queue = createScoreUpdateQueue(async () => {
      attempts += 1;
      if (attempts === 1) {
        await new Promise<void>((_, reject) => {
          rejectFirst = reject;
        });
      }
    });

    const p1 = queue.enqueue({ matchId: "m1", scoreA: 1, scoreB: 0 });
    const p2 = queue.enqueue({ matchId: "m1", scoreA: 2, scoreB: 0 });

    rejectFirst(new Error("OFFLINE"));
    await expect(p1).rejects.toThrow("OFFLINE");
    await expect(p2).rejects.toThrow("OFFLINE");
    expect(attempts).toBe(1);
    expect(queue.hasPending("m1")).toBe(false);
  });
});
