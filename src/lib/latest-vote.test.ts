import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({ listVotacoes: vi.fn() }));
vi.mock("./openar-client", () => ({ listVotacoes: mocks.listVotacoes }));

import { latestVoteCache, loadLatestVote } from "./latest-vote";
import { page, vote } from "../../test/fixtures";

const OLDER = vote({ id: "older" });
const NEWER = vote({ id: "newer" });
const NOW = new Date("2026-12-13T12:00:00Z");
const after = (ms: number) => vi.setSystemTime(NOW.getTime() + ms);
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  mocks.listVotacoes.mockResolvedValueOnce(page([OLDER])).mockResolvedValue(page([NEWER]));
});
afterEach(() => {
  vi.useRealTimers();
  mocks.listVotacoes.mockReset();
});

describe("loadLatestVote", () => {
  it("asks for the single newest vote", async () => {
    expect(await loadLatestVote()).toEqual(OLDER);
    expect(mocks.listVotacoes.mock.calls).toEqual([[{ sort: "desc", limit: 1 }]]);
  });

  it("reuses the saved vote between background refreshes", async () => {
    await loadLatestVote();
    after(2 * HOUR + 50 * MINUTE);
    expect(await loadLatestVote()).toEqual(OLDER);
    expect(mocks.listVotacoes).toHaveBeenCalledTimes(1);
  });

  it("lets the next three-hourly run fetch, though it finds a vote saved slightly under three hours ago", async () => {
    // The vote is saved a moment after its run starts. A full three-hour limit
    // would make every second background run a no-op: six hours, not three.
    await loadLatestVote();
    after(3 * HOUR - 5 * 1000);
    expect(await loadLatestVote()).toEqual(NEWER);
  });

  it("fetches when forced, even if the saved vote is fresh, and saves what it got", async () => {
    await loadLatestVote();
    expect(await loadLatestVote({ force: true })).toEqual(NEWER);
    expect(await loadLatestVote()).toEqual(NEWER);
    expect(mocks.listVotacoes).toHaveBeenCalledTimes(2);
  });

  it("keeps the saved vote when openAR fails after it expired", async () => {
    await loadLatestVote();
    after(5 * HOUR);
    mocks.listVotacoes.mockRejectedValue(new Error("openAR unreachable"));
    expect(await loadLatestVote()).toEqual(OLDER);
  });

  it("reports a failed forced fetch, and leaves the saved vote in place", async () => {
    await loadLatestVote();
    mocks.listVotacoes.mockRejectedValue(new Error("openAR unreachable"));
    await expect(loadLatestVote({ force: true })).rejects.toThrow("openAR unreachable");
    expect(await loadLatestVote()).toEqual(OLDER);
  });

  it("rejects when openAR fails and nothing is saved", async () => {
    mocks.listVotacoes.mockReset().mockRejectedValue(new Error("openAR unreachable"));
    await expect(loadLatestVote()).rejects.toThrow("openAR unreachable");
  });

  it.each([
    ["cut short", "{"],
    ["not an object", "null"],
    ["without a vote", JSON.stringify({ savedAt: NOW.getTime() })],
    ["without a time", JSON.stringify({ vote: OLDER })],
    ["without the party lists", JSON.stringify({ savedAt: NOW.getTime(), vote: { id: "x" } })],
  ])("fetches again when the saved value is %s, rather than crashing the card", async (_, saved) => {
    mocks.listVotacoes.mockReset().mockResolvedValue(page([NEWER]));
    latestVoteCache.set("latest-vote", saved);
    expect(await loadLatestVote()).toEqual(NEWER);
  });

  it("does not fall back to a saved value it cannot use", async () => {
    latestVoteCache.set("latest-vote", JSON.stringify({ savedAt: NOW.getTime() }));
    mocks.listVotacoes.mockReset().mockRejectedValue(new Error("openAR unreachable"));
    await expect(loadLatestVote()).rejects.toThrow("openAR unreachable");
  });

  it("fetches again when the saved time is in the future, instead of trusting it for days", async () => {
    await loadLatestVote();
    after(-24 * HOUR);
    expect(await loadLatestVote()).toEqual(NEWER);
  });

  it("resolves to undefined when openAR has no votes", async () => {
    mocks.listVotacoes.mockReset().mockResolvedValue(page([]));
    expect(await loadLatestVote()).toBeUndefined();
  });
});
