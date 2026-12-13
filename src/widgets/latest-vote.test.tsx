/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { launchCommand, LaunchType, showToast, Toast } from "@raycast/api";

const mocks = vi.hoisted(() => ({ loadLatestVote: vi.fn() }));
vi.mock("../lib/latest-vote", () => ({ loadLatestVote: mocks.loadLatestVote }));

import LatestVote from "./latest-vote";
import { UnreachableError } from "../lib/errors";
import { vote } from "../../test/fixtures";

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.loadLatestVote.mockReset().mockResolvedValue(vote());
});

const cardAction = (title: string) => within(screen.getByTestId("widget-actions")).getByText(title);
const firstRow = () => screen.getAllByTestId("widget-item")[0];

describe("Latest Vote widget", () => {
  it("shows the loaded vote in three rows", async () => {
    render(<LatestVote />);
    await waitFor(() => expect(screen.getAllByTestId("widget-item")).toHaveLength(3));
    expect(screen.getByTestId("widget")).toHaveAttribute("data-layout", "rows");
    expect(screen.getByTestId("widget")).toHaveAttribute("data-loading", "false");
  });

  it("stays loading until the vote arrives, so Raycast keeps the last card up", () => {
    mocks.loadLatestVote.mockReturnValue(new Promise(() => {}));
    render(<LatestVote />);
    expect(screen.getByTestId("widget")).toHaveAttribute("data-loading", "true");
  });

  it("reports a failure as a failure", async () => {
    mocks.loadLatestVote.mockRejectedValue(new Error("boom"));
    render(<LatestVote />);
    await waitFor(() =>
      expect(screen.getByTestId("widget-empty")).toHaveAttribute("data-title", "Could not reach openAR"),
    );
    expect(screen.getByTestId("widget-empty")).toHaveAttribute("data-subtitle", "boom");
  });

  it("does not say twice that openAR could not be reached", async () => {
    mocks.loadLatestVote.mockRejectedValue(new UnreachableError(new TypeError("fetch failed")));
    render(<LatestVote />);
    await waitFor(() =>
      expect(screen.getByTestId("widget-empty")).toHaveAttribute("data-subtitle", "Check your internet connection."),
    );
  });

  it("says there are no votes when openAR has none", async () => {
    mocks.loadLatestVote.mockResolvedValue(undefined);
    render(<LatestVote />);
    await waitFor(() => expect(screen.getByTestId("widget")).toHaveAttribute("data-loading", "false"));
    expect(screen.getByTestId("widget-empty")).toHaveAttribute("data-title", "No votes yet");
    expect(screen.queryByTestId("widget-item")).toBeNull();
  });

  it("opens Browse Votes first, from the card and from every row", async () => {
    render(<LatestVote />);
    await waitFor(() => expect(screen.getAllByTestId("widget-item")).toHaveLength(3));
    const places = [screen.getByTestId("widget-actions"), ...screen.getAllByTestId("widget-item")];
    for (const place of places) {
      fireEvent.click(within(place).getAllByTestId("action")[0]);
    }
    expect(vi.mocked(launchCommand).mock.calls).toEqual(
      places.map(() => [{ name: "browse-votes", type: LaunchType.UserInitiated }]),
    );
  });

  it("fetches straight away on Refresh and shows what came back", async () => {
    render(<LatestVote />);
    await waitFor(() => expect(firstRow()).toBeInTheDocument());
    mocks.loadLatestVote.mockResolvedValue(vote({ iniciativaId: 99999, iniciativaTitulo: "A newer vote" }));
    fireEvent.click(cardAction("Refresh"));
    await waitFor(() => expect(firstRow()).toHaveAttribute("data-title", "A newer vote"));
    expect(mocks.loadLatestVote).toHaveBeenCalledWith({ force: true });
    // Let the action finish: the toast would come after the card changes.
    await act(async () => {});
    expect(showToast).not.toHaveBeenCalled();
  });

  it("says the card is up to date when Refresh finds nothing new", async () => {
    render(<LatestVote />);
    await waitFor(() => expect(firstRow()).toBeInTheDocument());
    // A separate object, as a real fetch returns: same vote, not same reference.
    mocks.loadLatestVote.mockResolvedValue(vote());
    fireEvent.click(cardAction("Refresh"));
    await waitFor(() => expect(showToast).toHaveBeenCalledWith({ style: Toast.Style.Success, title: "Up to date" }));
  });

  it("counts another vote on the same initiative as new", async () => {
    // Vote ids repeat across initiatives and initiatives have several votes, so
    // only the pair identifies one.
    render(<LatestVote />);
    await waitFor(() => expect(firstRow()).toBeInTheDocument());
    mocks.loadLatestVote.mockResolvedValue(vote({ id: "another", iniciativaTitulo: "Its final vote" }));
    fireEvent.click(cardAction("Refresh"));
    await waitFor(() => expect(firstRow()).toHaveAttribute("data-title", "Its final vote"));
    // Let the action finish: the toast would come after the card changes.
    await act(async () => {});
    expect(showToast).not.toHaveBeenCalled();
  });

  it("says so when Refresh fails, and keeps the vote on screen", async () => {
    render(<LatestVote />);
    await waitFor(() => expect(firstRow()).toBeInTheDocument());
    mocks.loadLatestVote.mockRejectedValue(new Error("boom"));
    fireEvent.click(cardAction("Refresh"));
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith({
        style: Toast.Style.Failure,
        title: "Could not refresh",
        message: "boom",
      }),
    );
    expect(firstRow()).toHaveAttribute("data-title", "Orçamento do Estado para 2027");
  });
});
