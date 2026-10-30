import { describe, expect, it } from "vitest";
import { isRunningRemote, planRemoteOpen } from "../../src/sessions/remote-session";

const row = (over: Record<string, unknown>) =>
	({ remote: true, remote_url: null, daemon: false, ...over }) as never;

describe("planRemoteOpen", () => {
	it("opens the browser link for a running remote session that has one", () => {
		expect(planRemoteOpen(row({ remote_url: "https://claude.ai/code/cse_1" }), true)).toEqual({
			kind: "browser",
			url: "https://claude.ai/code/cse_1",
		});
	});

	it("asks for the notice when the link has not been seen yet", () => {
		expect(planRemoteOpen(row({}), true)).toEqual({ kind: "notice" });
	});

	it("leaves an ended remote session (not in the registry) to the usual resume", () => {
		expect(planRemoteOpen(row({}), false)).toBeNull();
	});

	it("leaves a session that is not remote, or runs in the daemon, alone", () => {
		expect(planRemoteOpen(row({ remote: false }), true)).toBeNull();
		expect(planRemoteOpen(row({ daemon: true }), true)).toBeNull();
		expect(planRemoteOpen(undefined, true)).toBeNull();
	});
});

describe("isRunningRemote", () => {
	it("is true only for a live remote session that the daemon does not run", () => {
		expect(isRunningRemote(row({}), true)).toBe(true);
		expect(isRunningRemote(row({}), false)).toBe(false);
		expect(isRunningRemote(row({ daemon: true }), true)).toBe(false);
		expect(isRunningRemote(row({ remote: false }), true)).toBe(false);
		expect(isRunningRemote(undefined, true)).toBe(false);
	});
});
