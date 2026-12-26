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

  it("serializes match completion (status: completed) behind in-flight live taps without downgrading status", async () => {
    const calls: Array<{
      matchId: string;
      scoreA: number;
      scoreB: number;
      status?: "playing" | "completed";
    }> = [];
    let releaseFirst!: () => void;

    const queue = createScoreUpdateQueue(async (item) => {
      calls.push(item);
      if (calls.length === 1) {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }
    });

    const pTap1 = queue.enqueue({ matchId: "m1", scoreA: 10, scoreB: 10 });
    const pTap2 = queue.enqueue({ matchId: "m1", scoreA: 11, scoreB: 10 });
    const pComplete = queue.enqueue({
      matchId: "m1",
      scoreA: 11,
      scoreB: 10,
      status: "completed",
    });

    expect(calls).toHaveLength(1);
    releaseFirst();
    await Promise.all([pTap1, pTap2, pComplete]);

    expect(calls).toEqual([
      { matchId: "m1", scoreA: 10, scoreB: 10 },
      { matchId: "m1", scoreA: 11, scoreB: 10, status: "completed" },
    ]);
    expect(queue.hasPending("m1")).toBe(false);
  });

  it("does not downgrade a queued completed status if a stray tap arrives before flush", async () => {
    const calls: Array<{
      matchId: string;
      scoreA: number;
      scoreB: number;
      status?: "playing" | "completed";
    }> = [];
    let releaseFirst!: () => void;

    const queue = createScoreUpdateQueue(async (item) => {
      calls.push(item);
      if (calls.length === 1) {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }
    });

    const p1 = queue.enqueue({ matchId: "m1", scoreA: 10, scoreB: 10 });
    const pComplete = queue.enqueue({
      matchId: "m1",
      scoreA: 11,
      scoreB: 10,
      status: "completed",
    });
    const pStrayTap = queue.enqueue({ matchId: "m1", scoreA: 11, scoreB: 10 });

    releaseFirst();
    await Promise.all([p1, pComplete, pStrayTap]);

    expect(calls[calls.length - 1]).toMatchObject({
      matchId: "m1",
      status: "completed",
    });
  });
});
