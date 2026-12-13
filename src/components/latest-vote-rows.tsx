import { Color, Icon, Widget } from "@raycast/api";
import type { ReactElement, ReactNode } from "react";
import { shortVoteDate } from "../lib/dates";
import { sideLabel } from "../lib/party-order";
import type { VotacaoListItem } from "../lib/types";
import { resultLabel } from "../lib/votes";
import { voteResultIcon } from "./vote-result-icon";

/**
 * One vote as three widget rows: the vote, who was for, who was against.
 *
 * Three because that is what the narrowest card shows on one page. Abstentions
 * therefore share a line, whichever side is shorter, since Raycast cuts what
 * does not fit. The tooltips repeat each row in full for the same reason.
 *
 * No totals: parliament records which parties stood where, and almost never how
 * many deputies that was. Counting parties instead would often point at the
 * losing side, because one party can hold 89 seats and another one.
 *
 * A function rather than a component, because `Widget.List` expects its items
 * as direct children.
 */
export function latestVoteRows(vote: VotacaoListItem, actions?: ReactNode): ReactElement[] {
  // Vote ids are unique per initiative rather than globally, so the id is the pair.
  const id = `${vote.iniciativaId}:${vote.id}`;
  const date = shortVoteDate(vote.data);
  const title = (
    <Widget.List.Item
      key="vote"
      id={`${id}:vote`}
      icon={{ value: voteResultIcon(vote), tooltip: `${resultLabel(vote)}: ${vote.iniciativaTitulo}` }}
      title={vote.iniciativaTitulo}
      accessories={date ? [{ text: date }] : []}
      actions={actions}
    />
  );

  const inFavour = sideLabel(vote.aFavor);
  const against = sideLabel(vote.contra);
  const abstained = sideLabel(vote.abstencao);

  if (!inFavour && !against && !abstained) {
    return [
      title,
      <Widget.List.Item
        key="no-split"
        id={`${id}:no-split`}
        // openAR lists no parties for a unanimous vote, which is not the same
        // as a split that went unrecorded.
        title={vote.unanime ? "Unanimous" : "Party split not recorded"}
        actions={actions}
      />,
    ];
  }

  const abstentions = abstained
    ? [
        {
          icon: { source: Icon.MinusCircle, tintColor: Color.Yellow },
          text: { value: abstained, color: Color.Yellow },
          tooltip: `Abstained: ${abstained}`,
        },
      ]
    : [];
  const abstentionsFitInFavour = inFavour.length <= against.length;

  return [
    title,
    <Widget.List.Item
      key="in-favour"
      id={`${id}:in-favour`}
      icon={{
        value: { source: Icon.ThumbsUp, tintColor: Color.Green },
        tooltip: `In favour: ${inFavour || "none"}`,
      }}
      title={inFavour || "None"}
      accessories={abstentionsFitInFavour ? abstentions : []}
      actions={actions}
    />,
    <Widget.List.Item
      key="against"
      id={`${id}:against`}
      icon={{ value: { source: Icon.ThumbsDown, tintColor: Color.Red }, tooltip: `Against: ${against || "none"}` }}
      title={against || "None"}
      accessories={abstentionsFitInFavour ? [] : abstentions}
      actions={actions}
    />,
  ];
}
