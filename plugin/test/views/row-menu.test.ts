import { describe, expect, it } from "vitest";
import { rowMenuGroups } from "../../src/views/row-menu";

const state = { categorizable: true, justCompacted: false, canRestart: true };
const ids = (row: Record<string, unknown>, s = state) => rowMenuGroups(row as never, s).map((g) => g.map((e) => e.id));

describe("rowMenuGroups", () => {
	it("orders a running Claude session into groups, destructive last", () => {
		expect(ids({ agent: "claude", daemon: true })).toEqual([
			["rename", "moveToCategory", "suggestName"],
			["changeModel", "compact", "fork", "restartSession"],
			["usage", "copyId"],
			["endSession", "archive"],
		]);
	});

	it("leaves out restart, end session and change model for a Claude session not in the daemon", () => {
		expect(ids({ agent: "claude", daemon: false })).toEqual([
			["rename", "moveToCategory", "suggestName"],
			["compact", "fork"],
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
			"fork",
		]);
	});

	it("leaves the claude.ai link out for an ended remote row and for one resumed in the daemon", () => {
		const remote = { agent: "claude", remote: true, remote_url: "https://claude.ai/code/x" };
		expect(ids({ ...remote, daemon: false, status: null })[1]).toEqual(["compact", "fork"]);
		expect(ids({ ...remote, daemon: true, status: "idle" })[1]).toEqual(["changeModel", "compact", "fork", "restartSession"]);
	});

	it("leaves the claude.ai link out for a remote row whose url is not known yet", () => {
		expect(ids({ agent: "claude", daemon: false, remote: true, remote_url: null, status: "idle" })[1]).toEqual(["compact", "fork"]);
	});

	it("keeps the disabled states", () => {
		const groups = rowMenuGroups({ agent: "claude", daemon: true } as never, { categorizable: false, justCompacted: true, canRestart: false });
		const flat = Object.fromEntries(groups.flat().map((e) => [e.id, e.enabled]));
		expect(flat).toMatchObject({ moveToCategory: false, suggestName: true, compact: false, restartSession: false, changeModel: true, fork: true });
	});

	it("offers only rename and end session for a tab whose session has no row yet", () => {
		expect(ids({ agent: "codex", daemon: true, tabOnly: true })).toEqual([["rename"], ["endSession"]]);
	});
});
