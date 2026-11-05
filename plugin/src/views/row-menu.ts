// The row menu's order and conditions, apart from the `obsidian` `Menu` that draws them, so the
// grouping can be tested in Node. `rows-render.ts`'s `showRowMenu` maps each id to a title, an
// icon and a handler; a separator goes between groups.

import type { Row } from "../sessions/index";
import { isRunningRemote } from "../sessions/remote-session";

export type RowMenuId =
	| "rename"
	| "moveToCategory"
	| "suggestName"
	| "openRemote"
	| "changeModel"
	| "compact"
	| "reloadSkills"
	| "reloadPlugins"
	| "fork"
	| "restartSession"
	| "usage"
	| "copyId"
	| "archive"
	| "endSession";

export interface RowMenuEntry {
	id: RowMenuId;
	enabled: boolean;
}

export interface RowMenuState {
	/** Whether the row has a name or first prompt to attach a category to. */
	categorizable: boolean;
	justCompacted: boolean;
	canRestart: boolean;
}

/**
 * Groups: naming (rename, move to category, suggest a name and category); the session (its
 * claude.ai link while it runs on Remote Control, model, compact, reload skills and plugins, fork,
 * restart); information; then end session and archive (in that order), the destructive ones, last.
 * Restart and End session exist for daemon sessions only; Change model for Claude's (running) ones,
 * and disabled for the other agents. Fork exists for every Claude Code row. Reload skills and Reload
 * plugins exist for Claude Code rows and are enabled while the daemon runs the process: otherwise
 * `sendCommand` would start the session just to reload it, and a running Remote Control row has no
 * daemon PTY to write to. A tab-only row (`Row.tabOnly`) has Rename and End session alone.
 */
export function rowMenuGroups(
	row: Pick<Row, "agent" | "daemon" | "exited" | "tabOnly" | "remote" | "remote_url" | "status">,
	state: RowMenuState
): RowMenuEntry[][] {
	if (row.tabOnly) {
		// A tab whose session has no row yet: nothing is recorded to archive, count or copy — only
		// what reaches the tab itself.
		return [[{ id: "rename", enabled: true }], [{ id: "endSession", enabled: true }]];
	}
	const claude = row.agent === "claude";
	const session: RowMenuEntry[] = [];
	if (row.remote_url && isRunningRemote(row, row.status !== null)) {
		session.push({ id: "openRemote", enabled: true });
	}
	if (row.daemon || !claude) {
		session.push({ id: "changeModel", enabled: claude });
	}
	session.push({ id: "compact", enabled: !state.justCompacted });
	if (claude) {
		const running = row.daemon && (row.exited ?? null) === null;
		session.push({ id: "reloadSkills", enabled: running }, { id: "reloadPlugins", enabled: running });
		session.push({ id: "fork", enabled: true });
	}
	if (row.daemon) {
		session.push({ id: "restartSession", enabled: state.canRestart });
	}
	// Ending comes first: the real flow is end the session, then archive it.
	const last: RowMenuEntry[] = [];
	if (row.daemon) {
		last.push({ id: "endSession", enabled: true });
	}
	last.push({ id: "archive", enabled: true });
	return [
		[
			{ id: "rename", enabled: true },
			{ id: "moveToCategory", enabled: state.categorizable },
			{ id: "suggestName", enabled: true },
		],
		session,
		[
			{ id: "usage", enabled: true },
			{ id: "copyId", enabled: true },
		],
		last,
	];
}
