import { describe, expect, it } from "vitest";
import { rowMenuGroups } from "../../src/views/row-menu";

const state = { categorizable: true, justCompacted: false, canRestart: true };
const ids = (row: Record<string, unknown>, s = state) => rowMenuGroups(row as never, s).map((g) => g.map((e) => e.id));

describe("rowMenuGroups", () => {
	it("orders a running Claude session into groups, destructive last", () => {
		expect(ids({ agent: "claude", daemon: true })).toEqual([
			["rename", "moveToCategory", "suggestName"],
			["changeModel", "compact", "reloadSkills", "reloadPlugins", "fork", "restartSession"],
			["usage", "copyId"],
			["endSession", "archive"],
		]);
	});

	it("leaves out restart, end session and change model for a Claude session not in the daemon", () => {
		expect(ids({ agent: "claude", daemon: false })).toEqual([
			["rename", "moveToCategory", "suggestName"],
			["compact", "reloadSkills", "reloadPlugins", "fork"],
			["usage", "copyId"],
			["archive"],
		]);
	});

	it("shows change model disabled for other agents, and no fork", () => {
		const groups = rowMenuGroups({ agent: "codex", daemon: true } as never, state);
		expect(groups[1][0]).toEqual({ id: "changeModel", enabled: false });
		expect(groups[1].map((e) => e.id)).toEqual(["changeModel", "compact", "restartSession"]);
	});

	it("offers the claude.ai link first for a Remote Control row that has one", () => {
		expect(ids({ agent: "claude", daemon: false, remote: true, remote_url: "https://claude.ai/code/x", status: "idle" })[1]).toEqual([
			"openRemote",
			"compact",
			"reloadSkills",
			"reloadPlugins",
			"fork",
		]);
	});

	it("leaves the claude.ai link out for an ended remote row and for one resumed in the daemon", () => {
		const remote = { agent: "claude", remote: true, remote_url: "https://claude.ai/code/x" };
		expect(ids({ ...remote, daemon: false, status: null })[1]).toEqual(["compact", "reloadSkills", "reloadPlugins", "fork"]);
		expect(ids({ ...remote, daemon: true, status: "idle" })[1]).toEqual(["changeModel", "compact", "reloadSkills", "reloadPlugins", "fork", "restartSession"]);
	});

	it("leaves the claude.ai link out for a remote row whose url is not known yet", () => {
		expect(ids({ agent: "claude", daemon: false, remote: true, remote_url: null, status: "idle" })[1]).toEqual(["compact", "reloadSkills", "reloadPlugins", "fork"]);
	});

	it("keeps the disabled states", () => {
		const groups = rowMenuGroups({ agent: "claude", daemon: true } as never, { categorizable: false, justCompacted: true, canRestart: false });
		const flat = Object.fromEntries(groups.flat().map((e) => [e.id, e.enabled]));
		expect(flat).toMatchObject({ moveToCategory: false, suggestName: true, compact: false, restartSession: false, changeModel: true, fork: true });
	});

	const enabledOf = (row: Record<string, unknown>) =>
		Object.fromEntries(rowMenuGroups(row as never, state).flat().filter((e) => e.id.startsWith("reload")).map((e) => [e.id, e.enabled]));

	it("enables the reload items only while the daemon runs the Claude Code process", () => {
		expect(enabledOf({ agent: "claude", daemon: true, exited: null })).toEqual({ reloadSkills: true, reloadPlugins: true });
		expect(enabledOf({ agent: "claude", daemon: true, exited: 0 })).toEqual({ reloadSkills: false, reloadPlugins: false });
		expect(enabledOf({ agent: "claude", daemon: false, exited: null })).toEqual({ reloadSkills: false, reloadPlugins: false });
		// A running Remote Control row has no daemon PTY.
		expect(enabledOf({ agent: "claude", daemon: false, remote: true, remote_url: "https://claude.ai/code/x", status: "idle" })).toEqual({
			reloadSkills: false,
			reloadPlugins: false,
		});
	});

	it("leaves the reload items out for other agents", () => {
		expect(enabledOf({ agent: "codex", daemon: true, exited: null })).toEqual({});
		expect(enabledOf({ agent: "opencode", daemon: true, exited: null })).toEqual({});
	});

	it("offers only rename and end session for a tab whose session has no row yet", () => {
		expect(ids({ agent: "codex", daemon: true, tabOnly: true })).toEqual([["rename"], ["endSession"]]);
	});
});
