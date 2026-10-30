import { describe, expect, it } from "vitest";
import { parseForkResult } from "../../src/sessions/fork";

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
