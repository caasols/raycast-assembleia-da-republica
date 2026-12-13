import { Cache } from "@raycast/api";
import { listVotacoes } from "./openar-client";
import type { VotacaoListItem } from "./types";

/**
 * How long a saved vote is reused.
 *
 * The manifest's `interval` covers background runs only: Raycast also runs the
 * widget each time the card comes into view, and opening Raycast should not
 * cost a request. Five minutes short of the three-hour interval because a vote
 * is saved just after its run starts, so the next run finds it slightly under
 * three hours old and would otherwise skip its turn.
 */
const MAX_AGE_MS = (3 * 60 - 5) * 60 * 1000;

const KEY = "latest-vote";

/** Raycast's on-disk cache. Exported for the tests. */
export const latestVoteCache = new Cache();

interface SavedVote {
  savedAt: number;
  vote: VotacaoListItem;
}

/**
 * The saved vote, or undefined when there is none we can use. It outlives
 * updates to this extension, so its shape is checked: a vote without its party
 * lists would crash the card, and a crashed card cannot even be refreshed.
 */
function readSaved(): SavedVote | undefined {
  try {
    const saved = JSON.parse(latestVoteCache.get(KEY) ?? "null") as SavedVote;
    const { aFavor, contra, abstencao } = saved.vote;
    return typeof saved.savedAt === "number" && [aFavor, contra, abstencao].every(Array.isArray) ? saved : undefined;
  } catch {
    return undefined;
  }
}

function isFresh({ savedAt }: SavedVote): boolean {
  const age = Date.now() - savedAt;
  // A negative age means the clock moved back since. Trusting it would freeze
  // the card until the clock caught up.
  return age >= 0 && age < MAX_AGE_MS;
}

/**
 * The newest plenary vote: the one at the top of Browse Votes.
 *
 * When openAR cannot be reached, an out-of-date vote is still the latest one we
 * know of and carries its own date, so it is returned rather than an error.
 * `force` is the user asking for a fetch, so there a failure is reported.
 */
export async function loadLatestVote({ force = false } = {}): Promise<VotacaoListItem | undefined> {
  const saved = readSaved();
  if (saved && !force && isFresh(saved)) {
    return saved.vote;
  }

  try {
    const { data } = await listVotacoes({ sort: "desc", limit: 1 });
    const vote = data[0] as VotacaoListItem | undefined;
    if (vote) {
      latestVoteCache.set(KEY, JSON.stringify({ savedAt: Date.now(), vote } satisfies SavedVote));
    }
    return vote;
  } catch (error) {
    if (saved && !force) {
      return saved.vote;
    }
    throw error;
  }
}
