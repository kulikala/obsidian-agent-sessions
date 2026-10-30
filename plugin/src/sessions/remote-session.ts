// What opening a Remote Control session does, apart from `obsidian` (browser or notice, or the
// usual tab). Pure, so tests can import it directly.

import type { Row } from "./index";

/** What a click on a remote row does: open its claude.ai link, explain why it can't open here, or
 * nothing special (`null`: an ended one resumes in a tab like any ended Claude Code session). */
export type RemoteOpenPlan = { kind: "browser"; url: string } | { kind: "notice" } | null;

/**
 * A running Remote Control session has no daemon PTY — its process belongs to the Remote Control
 * server and the conversation lives on claude.ai, so `claude --resume` would make a second writer.
 * Its registry entry (`row.status`, from `~/.claude/sessions`) says whether it is still running; once
 * the process has exited, there is none and the row opens normally. `remote_url` is absent until a
 * `json live` has seen the bridge id for the first time.
 */
export function planRemoteOpen(
	row: Pick<Row, "remote" | "remote_url" | "daemon" | "status"> | undefined
): RemoteOpenPlan {
	if (!row?.remote || row.daemon || row.status === null) {
		return null;
	}
	return row.remote_url ? { kind: "browser", url: row.remote_url } : { kind: "notice" };
}
