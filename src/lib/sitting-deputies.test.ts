import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({ listDeputados: vi.fn(), listLegislaturas: vi.fn() }));
vi.mock("./openar-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./openar-client")>()),
  listDeputados: mocks.listDeputados,
  listLegislaturas: mocks.listLegislaturas,
}));

import { __resetSittingLegislature, listSittingDeputies } from "./sitting-deputies";
import { deputy, page } from "../../test/fixtures";

const LEGISLATURES = [
  { id: "XVI", dataFim: "2025-06-02" },
  { id: "XVII", dataFim: null },
];

beforeEach(() => {
  vi.clearAllMocks();
  __resetSittingLegislature();
  mocks.listLegislaturas.mockResolvedValue(LEGISLATURES);
  mocks.listDeputados.mockResolvedValue(page([deputy()], 230));
});

describe("listSittingDeputies", () => {
  it("always pairs the sitting filter with the sitting legislature", async () => {
    // `situacao=ativo` alone matches everyone who ever held a seat: 2,306 people
    // on the live API, not the 230 in parliament. Only the pair means "sitting".
    await listSittingDeputies({ q: "Pedro", grupo: "PS", sort: "asc", page: 2, limit: 50 });
    expect(mocks.listDeputados.mock.calls[0][0]).toEqual({
      q: "Pedro",
      grupo: "PS",
      sort: "asc",
      page: 2,
      limit: 50,
      situacao: "ativo",
      legislatura: "XVII",
    });
  });

  it("returns the page it was given", async () => {
    expect((await listSittingDeputies()).total).toBe(230);
  });

  it("looks the legislature up once, not on every keystroke or page", async () => {
    // Doubling the requests of a search-as-you-type list would spend the
    // 100-a-minute budget twice as fast.
    await listSittingDeputies({ q: "a" });
    await listSittingDeputies({ q: "ab" });
    expect(mocks.listLegislaturas).toHaveBeenCalledTimes(1);
    expect(mocks.listDeputados).toHaveBeenCalledTimes(2);
  });

  it("fails rather than falling back to everyone who ever sat, and can be retried", async () => {
    mocks.listLegislaturas.mockRejectedValueOnce(new Error("openAR unreachable"));
    await expect(listSittingDeputies()).rejects.toThrow("openAR unreachable");
    expect(mocks.listDeputados).not.toHaveBeenCalled();
    // A remembered failure would make Retry useless.
    await listSittingDeputies();
    expect(mocks.listDeputados.mock.calls[0][0].legislatura).toBe("XVII");
  });

  it("says so when openAR marks no legislature as sitting", async () => {
    mocks.listLegislaturas.mockResolvedValue([LEGISLATURES[0]]);
    await expect(listSittingDeputies()).rejects.toThrow("no legislature as currently sitting");
    expect(mocks.listDeputados).not.toHaveBeenCalled();
  });
});
