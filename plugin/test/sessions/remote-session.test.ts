import { describe, expect, it } from "vitest";
import { planRemoteOpen } from "../../src/sessions/remote-session";

const row = (over: Record<string, unknown>) =>
	({ remote: true, remote_url: null, daemon: false, status: "idle", ...over }) as never;

describe("planRemoteOpen", () => {
	it("opens the browser link for a running remote session that has one", () => {
		expect(planRemoteOpen(row({ remote_url: "https://claude.ai/code/cse_1" }))).toEqual({
			kind: "browser",
			url: "https://claude.ai/code/cse_1",
		});
	});

	it("asks for the notice when the link has not been seen yet", () => {
		expect(planRemoteOpen(row({}))).toEqual({ kind: "notice" });
	});

	it("leaves an ended remote session (no registry entry) to the usual resume", () => {
		expect(planRemoteOpen(row({ status: null }))).toBeNull();
	});

	it("leaves a session that is not remote, or runs in the daemon, alone", () => {
		expect(planRemoteOpen(row({ remote: false }))).toBeNull();
		expect(planRemoteOpen(row({ daemon: true }))).toBeNull();
		expect(planRemoteOpen(undefined)).toBeNull();
	});
});
