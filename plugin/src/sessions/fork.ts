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

/** What the process call left: exit status, stdout, and the failure's stderr line or message. */
export interface ForkCall {
	exitCode: number;
	stdout: string;
	/** The failure's stderr line, when it wrote one. */
	stderr: string;
	/** The process error's own message, for a call that failed without stderr. */
	message?: string;
}

/**
 * Reads a finished `fork` call. The JSON on stdout decides: exit 2 with `ok: false` is a fork that
 * failed and says why. Exit 1 with `ok: true` is a fork that started but was not confirmed in time:
 * it runs, so it is opened like any other (reporting it as a failure would invite a second fork).
 * `ok: true` after any other non-zero exit is not a fork (the command crashed after printing), and
 * `ok: true` without an `id` has nothing to open, so neither is a success. A call with no JSON is an
 * error, worded from stderr, then the process message.
 */
export function forkOutcome(call: ForkCall): { result: ForkResult } | { error: string } {
	const parsed = parseForkResult(call.stdout);
	if (parsed && !(parsed.ok && call.exitCode !== 0 && call.exitCode !== 1)) {
		return { result: parsed.ok && !parsed.id ? { ...parsed, ok: false } : parsed };
	}
	return { error: call.stderr || call.message || (parsed ? `fork exited ${call.exitCode}` : "fork: unexpected reply") };
}
