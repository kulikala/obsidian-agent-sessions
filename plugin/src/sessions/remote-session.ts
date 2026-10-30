// What opening a Remote Control session does, apart from `obsidian` (browser or notice, or the
// usual tab). Pure, so tests can import it directly.

import type { Row } from "./index";

/** What a click on a remote row does: open its claude.ai link, explain why it can't open here, or
 * nothing special (`null`: an ended one resumes in a tab like any ended Claude Code session). */
export type RemoteOpenPlan = { kind: "browser"; url: string } | { kind: "notice" } | null;

/**
 * Whether a row is a Remote Control session that is still running there: remote, not run by the
 * daemon (a local resume owns the conversation then), and `live` — the process has an entry in the
 * session registry (`registry.ts` checks the pid is alive). An ended one is a normal ended session.
 */
export function isRunningRemote(row: Pick<Row, "remote" | "daemon"> | undefined, live: boolean): boolean {
	return !!row?.remote && !row.daemon && live;
}

/**
 * A running Remote Control session has no daemon PTY — its process belongs to the Remote Control
 * server and the conversation lives on claude.ai, so `claude --resume` would make a second writer.
 * `live` says whether its registry entry (`~/.claude/sessions`) still exists; once the process has
 * exited, there is none and the row opens normally. It is read from the registry itself, not from
 * `row.status`, which stays `null` until the registry's first read. `remote_url` is absent until a
 * `json live` has seen the bridge id for the first time.
 */
export function planRemoteOpen(
	row: Pick<Row, "remote" | "remote_url" | "daemon"> | undefined,
	live: boolean
): RemoteOpenPlan {
	if (!row || !isRunningRemote(row, live)) {
		return null;
	}
	return row.remote_url ? { kind: "browser", url: row.remote_url } : { kind: "notice" };
}
