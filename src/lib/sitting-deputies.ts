import { OpenArError } from "./errors";
import { currentLegislature, listDeputados, listLegislaturas, type ListDeputadosParams } from "./openar-client";

let sittingLegislatureId: Promise<string> | undefined;

async function fetchSittingLegislatureId(): Promise<string> {
  const id = currentLegislature(await listLegislaturas())?.id;
  if (!id) throw new OpenArError("openAR lists no legislature as currently sitting", 404);
  return id;
}

/**
 * The deputies sitting in parliament now.
 *
 * openAR documents `situacao=ativo` as "os 230 lugares", but it filters
 * mandates, not people: on its own it matches everyone who ever held a seat
 * (2,306 of them, measured 2026-12-13). Only combined with the sitting
 * legislature does it mean what its name says, so the pair lives here and both
 * Browse Deputies and the search-deputies tool go through it.
 *
 * The legislature is looked up once per process, since a second request per
 * keystroke would spend the rate limit twice as fast. A failed lookup is
 * rethrown, never swallowed into an unscoped list, and forgotten so that a
 * retry really retries.
 */
export async function listSittingDeputies(params: Omit<ListDeputadosParams, "situacao" | "legislatura"> = {}) {
  sittingLegislatureId ??= fetchSittingLegislatureId().catch((error: unknown) => {
    sittingLegislatureId = undefined;
    throw error;
  });
  return listDeputados({ ...params, situacao: "ativo", legislatura: await sittingLegislatureId });
}

/** Test-only: forget the legislature, which otherwise outlives a test. */
export function __resetSittingLegislature(): void {
  sittingLegislatureId = undefined;
}
