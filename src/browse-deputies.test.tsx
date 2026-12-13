/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { OpenArError } from "./lib/errors";

const mocks = vi.hoisted(() => ({
  getPageSize: vi.fn(),
  listSittingDeputies: vi.fn(),
  deputadoPhotoUrl: vi.fn((id: number) => `https://api.openar.pt/v1/deputados/${id}/foto`),
  useParties: vi.fn(),
}));
vi.mock("./lib/openar-client", () => ({ deputadoPhotoUrl: mocks.deputadoPhotoUrl }));
vi.mock("./lib/sitting-deputies", () => ({ listSittingDeputies: mocks.listSittingDeputies }));
vi.mock("./components/use-parties", () => ({ useParties: mocks.useParties }));
vi.mock("./lib/preferences", () => ({ getPageSize: mocks.getPageSize }));

import Command from "./browse-deputies";
import { deputy, page } from "../test/fixtures";

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getPageSize.mockReturnValue(100);
  mocks.deputadoPhotoUrl.mockImplementation((id: number) => `https://api.openar.pt/v1/deputados/${id}/foto`);
  // The hook owns the filtering now; the command only chooses the scope.
  mocks.useParties.mockReturnValue(["PS", "CH"]);
});

describe("Browse Deputies", () => {
  it("has a default export that renders a List", () => {
    mocks.listSittingDeputies.mockResolvedValue(page([]));
    render(<Command />);
    expect(screen.getByTestId("list")).toBeInTheDocument();
  });

  it("asks only for sitting deputies, whatever the Default Legislature preference says", async () => {
    // The command is the 230 sitting members by definition. It used to take its
    // legislature from the preference, so "All legislatures" listed 2,306 people.
    mocks.listSittingDeputies.mockResolvedValue(page([deputy()]));
    render(<Command />);
    await waitFor(() => expect(mocks.listSittingDeputies).toHaveBeenCalled());
    expect(mocks.listSittingDeputies.mock.calls[0][0]).toEqual({
      q: undefined,
      grupo: undefined,
      sort: "asc",
      page: 1,
      limit: 100,
    });
  });

  it("can reach all 230 sitting deputies, which one request cannot return", async () => {
    // The API caps `limit` at 200 and there are 230 seats, so before pagination
    // 30 members of parliament were unreachable from this command entirely.
    mocks.listSittingDeputies.mockResolvedValue(page([deputy()], 230));
    render(<Command />);
    const loadMore = await waitFor(() => screen.getByTestId("load-more"));
    expect(mocks.listSittingDeputies.mock.calls[0][0].page).toBe(1);
    fireEvent.click(loadMore);
    await waitFor(() => expect(mocks.listSittingDeputies).toHaveBeenCalledTimes(2));
    expect(mocks.listSittingDeputies.mock.calls[1][0].page).toBe(2);
  });

  it("excludes the institutional authors from the group dropdown", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([]));
    render(<Command />);
    await waitFor(() => expect(screen.getByTestId("dropdown")).toBeInTheDocument());
    // /deputados?grupo=Governo is a 400, so offering it would build a broken
    // filter. The scope is the guarantee — the hook owns the filtering.
    expect(mocks.useParties).toHaveBeenCalledWith("members");
    expect(screen.queryByText("Governo")).toBeNull();
    expect(screen.getByText("PS")).toBeInTheDocument();
  });

  it("filters by the chosen group", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([deputy()]));
    render(<Command />);
    await waitFor(() => expect(screen.getByTestId("dropdown")).toBeInTheDocument());
    fireEvent.change(screen.getByTestId("dropdown"), { target: { value: "CH" } });
    await waitFor(() =>
      expect(mocks.listSittingDeputies).toHaveBeenLastCalledWith(expect.objectContaining({ grupo: "CH" })),
    );
  });

  it("treats the all-groups option as no filter", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([]));
    render(<Command />);
    await waitFor(() => expect(mocks.listSittingDeputies).toHaveBeenCalled());
    expect(mocks.listSittingDeputies.mock.calls[0][0].grupo).toBeUndefined();
  });

  it("gives every row a photo with a fallback, since the CDN 404s when there is none", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([deputy()]));
    render(<Command />);
    const item = await waitFor(() => screen.getByTestId("list-item"));
    // Both halves matter: the URL, and the fallback that covers the CDN 404
    // for a deputy with no photo. Without the fallback those rows render broken.
    expect(item.getAttribute("data-icon")).toContain("/deputados/4321/foto");
    expect(item.getAttribute("data-icon")).toContain("fallback:Person");
  });

  it("shows group and constituency", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([deputy()]));
    render(<Command />);
    const item = await waitFor(() => screen.getByTestId("list-item"));
    expect(item).toHaveAttribute("data-title", "Pedro Nuno Santos");
    expect(item).toHaveAttribute("data-subtitle", "PS · Lisboa");
    expect(item).toHaveAttribute("data-accessories", "PS");
  });

  it("drops empty keywords and accessory for a deputy with no group or constituency", async () => {
    mocks.listSittingDeputies.mockResolvedValue(
      page([deputy({ grupoParlamentar: null, circuloEleitoral: null, nomeCompleto: "" })]),
    );
    render(<Command />);
    const item = await waitFor(() => screen.getByTestId("list-item"));
    expect(item).toHaveAttribute("data-subtitle", "");
    expect(item).toHaveAttribute("data-accessories", "");
  });

  it("sends the trimmed name search", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([]));
    render(<Command />);
    fireEvent.change(screen.getByTestId("search-bar"), { target: { value: "  pedro  " } });
    await waitFor(() =>
      expect(mocks.listSittingDeputies).toHaveBeenLastCalledWith(expect.objectContaining({ q: "pedro" })),
    );
  });

  it("treats a whitespace-only search as no search, not a search for spaces", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([]));
    render(<Command />);
    fireEvent.change(screen.getByTestId("search-bar"), { target: { value: "   " } });
    await waitFor(() => expect(mocks.listSittingDeputies).toHaveBeenCalledTimes(2));
    expect(mocks.listSittingDeputies.mock.calls[1][0].q).toBeUndefined();
  });

  it("makes each row findable by full name, group and constituency", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([deputy()]));
    render(<Command />);
    const item = await waitFor(() => screen.getByTestId("list-item"));
    const keywords = item.getAttribute("data-keywords");
    expect(keywords).toContain("Pedro Nuno de Oliveira Santos");
    expect(keywords).toContain("PS");
    expect(keywords).toContain("Lisboa");
  });

  it("opens the detail pane only when there are rows to show in it", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([]));
    const { unmount } = render(<Command />);
    await waitFor(() => expect(screen.getByTestId("list")).toHaveAttribute("data-showing-detail", "false"));
    unmount();

    mocks.listSittingDeputies.mockResolvedValue(page([deputy()]));
    render(<Command />);
    await waitFor(() => expect(screen.getByTestId("list")).toHaveAttribute("data-showing-detail", "true"));
  });

  it("distinguishes an empty list from an unmatched search", async () => {
    mocks.listSittingDeputies.mockResolvedValue(page([]));
    render(<Command />);
    await waitFor(() =>
      expect(screen.getByTestId("empty-view").getAttribute("data-description")).toContain("no sitting deputies"),
    );
    fireEvent.change(screen.getByTestId("search-bar"), { target: { value: "zzz" } });
    await waitFor(() => expect(screen.getByTestId("empty-view").getAttribute("data-description")).toContain("zzz"));
  });

  it("reports a failure as a failure", async () => {
    mocks.listSittingDeputies.mockRejectedValue(new OpenArError("boom", 500));
    render(<Command />);
    await waitFor(() =>
      expect(screen.getByTestId("empty-view")).toHaveAttribute("data-title", "Could not reach openAR"),
    );
  });
});
