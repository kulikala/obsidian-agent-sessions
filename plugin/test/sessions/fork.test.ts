import { describe, expect, it } from "vitest";
import { forkOutcome, parseForkResult } from "../../src/sessions/fork";

describe("parseForkResult", () => {
	it("reads a successful fork reply", () => {
		const text = JSON.stringify({
			ok: true,
			agent: "claude",
			id: "new-id",
			source: "old-id",
			cwd: "/vault",
			opened: false,
			warnings: [],
			exit: 0,
		});
		expect(parseForkResult(text)).toMatchObject({ ok: true, id: "new-id", source: "old-id", opened: false });
	});

	it("reads the JSON a failed fork writes before exiting 2", () => {
		expect(parseForkResult('{"ok": false, "exit": 2, "error": "no session matches"}\n')).toEqual({
			ok: false,
			exit: 2,
			error: "no session matches",
		});
	});

	it("uses the first non-empty line and rejects anything that is not a fork reply", () => {
		expect(parseForkResult('\n{"ok": true, "id": "a"}\n')).toMatchObject({ ok: true, id: "a" });
		expect(parseForkResult("")).toBeNull();
		expect(parseForkResult("not json")).toBeNull();
		expect(parseForkResult('{"id": "a"}')).toBeNull();
	});
});

describe("forkOutcome", () => {
	const ok = JSON.stringify({ ok: true, id: "new-id", opened: true });

	it("returns the result of a successful call", () => {
		expect(forkOutcome({ exitCode: 0, stdout: ok, stderr: "" })).toEqual({ result: { ok: true, id: "new-id", opened: true } });
	});

	it("returns the failure a call wrote to stdout before exiting 2", () => {
		const stdout = '{"ok": false, "exit": 2, "error": "no session matches"}';
		expect(forkOutcome({ exitCode: 2, stdout, stderr: "boom" })).toEqual({
			result: { ok: false, exit: 2, error: "no session matches" },
		});
	});

	it("opens a fork that started but was not confirmed (exit 1)", () => {
		expect(forkOutcome({ exitCode: 1, stdout: ok, stderr: "" })).toEqual({ result: { ok: true, id: "new-id", opened: true } });
	});

	it("does not trust ok:true after any other non-zero exit", () => {
		expect(forkOutcome({ exitCode: 3, stdout: ok, stderr: "crashed" })).toEqual({ error: "crashed" });
		expect(forkOutcome({ exitCode: 3, stdout: ok, stderr: "" })).toEqual({ error: "fork exited 3" });
	});

	it("turns ok:true without an id into a failure", () => {
		expect(forkOutcome({ exitCode: 0, stdout: '{"ok": true}', stderr: "" })).toEqual({ result: { ok: false } });
	});

	it("words an error from stderr, then the message, when there is no JSON", () => {
		expect(forkOutcome({ exitCode: 1, stdout: "", stderr: "no daemon", message: "Command failed" })).toEqual({ error: "no daemon" });
		expect(forkOutcome({ exitCode: 1, stdout: "", stderr: "", message: "timed out" })).toEqual({ error: "timed out" });
		expect(forkOutcome({ exitCode: 0, stdout: "oops", stderr: "" })).toEqual({ error: "fork: unexpected reply" });
	});
});
