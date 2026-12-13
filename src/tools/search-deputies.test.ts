import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({ listDeputados: vi.fn(), listSittingDeputies: vi.fn() }));
vi.mock("../lib/openar-client", () => ({ listDeputados: mocks.listDeputados }));
vi.mock("../lib/sitting-deputies", () => ({ listSittingDeputies: mocks.listSittingDeputies }));

import tool from "./search-deputies";
import { deputy, page } from "../../test/fixtures";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listDeputados.mockResolvedValue({ data: [], total: 0, page: 1, limit: 50 });
  mocks.listSittingDeputies.mockResolvedValue({ data: [], total: 0, page: 1, limit: 50 });
});

describe("search-deputies tool", () => {
  it("defaults to the sitting deputies when no legislature is given", async () => {
    await tool({ name: "Pedro" });
    // Through the shared helper, never `situacao: "ativo"` alone: without a
    // legislature that returns former deputies as though they still sat.
    expect(mocks.listSittingDeputies.mock.calls[0][0]).toEqual({
      q: "Pedro",
      grupo: undefined,
      sort: "asc",
      limit: 50,
    });
    expect(mocks.listDeputados).not.toHaveBeenCalled();
  });

  it("asks for everyone in a past legislature, not only those who finished it", async () => {
    await tool({ legislature: "X" });
    expect(mocks.listDeputados.mock.calls[0][0]).toEqual({
      q: undefined,
      grupo: undefined,
      legislatura: "X",
      sort: "asc",
      limit: 50,
    });
    expect(mocks.listSittingDeputies).not.toHaveBeenCalled();
  });

  it("passes a party filter through", async () => {
    await tool({ party: "PS" });
    expect(mocks.listSittingDeputies.mock.calls[0][0].grupo).toBe("PS");
  });

  it("returns identity and affiliation for each deputy", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([deputy()]));
    const result = await tool({});
    expect(result.deputies[0]).toEqual({
      id: 4321,
      name: "Pedro Nuno Santos",
      fullName: "Pedro Nuno de Oliveira Santos",
      party: "PS",
      constituency: "Lisboa",
      legislature: "XVII",
    });
  });
  it("lets an API failure propagate, so the model cannot mistake silence for data", async () => {
    // D80: a tool that swallowed this would let the model answer confidently
    // about parliament from nothing — the worst outcome this extension has.
    mocks.listSittingDeputies.mockRejectedValue(new Error("openAR unreachable"));
    await expect(tool({ name: "x" })).rejects.toThrow("openAR unreachable");
  });
});
