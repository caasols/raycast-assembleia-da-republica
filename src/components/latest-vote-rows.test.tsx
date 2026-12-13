/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { latestVoteRows } from "./latest-vote-rows";
import { vote } from "../../test/fixtures";

afterEach(cleanup);

/** Renders a vote that has no sides unless the test states them. */
function rows(overrides: Parameters<typeof vote>[0] = {}) {
  render(<>{latestVoteRows(vote({ aFavor: [], contra: [], abstencao: [], ...overrides }))}</>);
  return screen.getAllByTestId("widget-item");
}

const titles = (items: HTMLElement[]) => items.map((item) => item.getAttribute("data-title"));
const accessories = (items: HTMLElement[]) => items.map((item) => item.getAttribute("data-accessories"));

describe("latestVoteRows", () => {
  it("shows the title and date, then who was for and who was against", () => {
    const items = rows({ data: "2026-12-09", aFavor: ["PS", "BE"], contra: ["PSD"] });
    expect(titles(items)).toEqual(["Orçamento do Estado para 2027", "BE PS", "PSD"]);
    expect(accessories(items)).toEqual(["9 Dec", "", ""]);
  });

  it("marks the result and each side with its own icon", () => {
    const items = rows({ aFavor: ["PS"], contra: ["PSD"] });
    expect(items.map((item) => item.getAttribute("data-icon"))).toEqual([
      "CheckCircle Green",
      "ThumbsUp Green",
      "ThumbsDown Red",
    ]);
  });

  it("puts the full text in tooltips, because Raycast cuts long rows", () => {
    const items = rows({ aFavor: ["PS", "BE"], contra: ["PSD"] });
    expect(items.map((item) => item.getAttribute("data-icon-tooltip"))).toEqual([
      "Aprovado: Orçamento do Estado para 2027",
      "In favour: BE PS",
      "Against: PSD",
    ]);
  });

  it("adds abstentions to the line in favour when that one is shorter", () => {
    const items = rows({ aFavor: ["PCP", "BE"], contra: ["PSD", "PS", "IL", "CDS-PP"], abstencao: ["CH", "L"] });
    expect(accessories(items).slice(1)).toEqual(["L CH", ""]);
    expect(items[1]).toHaveAttribute("data-accessory-colors", "Yellow");
    expect(items[1]).toHaveAttribute("data-accessory-icons", "MinusCircle Yellow");
    expect(items[1]).toHaveAttribute("data-accessory-tooltips", "Abstained: L CH");
  });

  it("adds abstentions to the line against when that one is shorter", () => {
    const items = rows({ aFavor: ["PS", "PSD"], contra: ["BE"], abstencao: ["L"] });
    expect(accessories(items).slice(1)).toEqual(["", "L"]);
  });

  it("adds abstentions to the line in favour when both are the same length", () => {
    const items = rows({ aFavor: ["PS"], contra: ["IL"], abstencao: ["L"] });
    expect(accessories(items).slice(1)).toEqual(["L", ""]);
  });

  it("says None for a side nobody took", () => {
    const items = rows({ aFavor: ["PS"] });
    expect(titles(items)[2]).toBe("None");
    expect(items[2]).toHaveAttribute("data-icon-tooltip", "Against: none");
  });

  it("still shows a vote where only abstentions were recorded", () => {
    const items = rows({ abstencao: ["CH"] });
    expect(titles(items).slice(1)).toEqual(["None", "None"]);
    expect(accessories(items).slice(1)).toEqual(["CH", ""]);
  });

  it("says Unanimous when the data lists no sides for a unanimous vote", () => {
    expect(titles(rows({ unanime: true }))).toEqual(["Orçamento do Estado para 2027", "Unanimous"]);
  });

  it("says so when the split was not recorded", () => {
    expect(titles(rows())[1]).toBe("Party split not recorded");
  });

  it("leaves the date out when there is none", () => {
    expect(accessories(rows({ data: null }))[0]).toBe("");
  });

  it("identifies each row by initiative and vote, since vote ids repeat between initiatives", () => {
    const ids = rows({ id: "7", iniciativaId: 42, aFavor: ["PS"] }).map((item) => item.getAttribute("data-id"));
    expect(new Set(ids).size).toBe(3);
    expect(ids.every((id) => id?.startsWith("42:7:"))).toBe(true);
  });
});
