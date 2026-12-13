import { Action, ActionPanel, Icon, launchCommand, LaunchType, showToast, Toast, Widget } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { latestVoteRows } from "../components/latest-vote-rows";
import { errorMessage, unreachableHint } from "../lib/errors";
import { loadLatestVote } from "../lib/latest-vote";

/** Parliament's latest plenary vote, at the top of Raycast. */
export default function LatestVote() {
  const { data: vote, isLoading, error, revalidate } = usePromise(async () => loadLatestVote());

  async function refresh() {
    try {
      const newest = await loadLatestVote({ force: true });
      await revalidate();
      // Without this, a Refresh that changes nothing looks like one that did nothing.
      if (newest?.id === vote?.id && newest?.iniciativaId === vote?.iniciativaId) {
        await showToast({ style: Toast.Style.Success, title: "Up to date" });
      }
    } catch (failure) {
      await showToast({ style: Toast.Style.Failure, title: "Could not refresh", message: errorMessage(failure) });
    }
  }

  const actions = (
    <ActionPanel>
      <Action
        title="Browse Votes"
        icon={Icon.List}
        onAction={() => launchCommand({ name: "browse-votes", type: LaunchType.UserInitiated })}
      />
      <Action title="Refresh" icon={Icon.ArrowClockwise} onAction={refresh} />
    </ActionPanel>
  );

  return (
    <Widget.List isLoading={isLoading} layout="rows" actions={actions}>
      <Widget.EmptyState
        title={error ? "Could not reach openAR" : "No votes yet"}
        subtitle={error && unreachableHint(error)}
      />
      {/* The rows repeat the actions because clicking a row runs the row's own. */}
      {vote && latestVoteRows(vote, actions)}
    </Widget.List>
  );
}
