// Reading `agent-sessions fork <id> --json`'s reply. Pure: the process call lives in
// `backend/backend.ts`.

/** The reply of `agent-sessions fork <id> --json` (`agentsessions/cli/fork.py`). */
export interface ForkResult {
	ok: boolean;
	/** The new fork's own id (absent on failure). */
	id?: string;
	/** The session it was forked from. */
	source?: string;
	/** The folder it runs in. */
	cwd?: string;
	/** Whether the CLI opened its tab through plugin.sock. */
	opened?: boolean;
	/** Why it failed, for `ok: false`. */
	error?: string;
	/** Non-fatal notes (for example a fork that could not be recorded). */
	warnings?: string[];
}

/** Parses the command's stdout. `null` when it isn't a fork reply (`ok` missing or not a boolean). */
export function parseForkResult(text: string): ForkResult | null {
	const line = text.split("\n").find((l) => l.trim().length > 0);
	if (!line) {
		return null;
	}
	try {
		const parsed: unknown = JSON.parse(line);
		if (!parsed || typeof parsed !== "object" || typeof (parsed as { ok?: unknown }).ok !== "boolean") {
			return null;
		}
		return parsed as ForkResult;
	} catch {
		return null;
	}
}
