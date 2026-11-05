// The Remote Control server's ties to the daemon, the settings and the workspace
// (`RcServerControl`'s `RcServerDeps`). The server runs in the vault folder, under the daemon id
// `RC_SERVER_ID`, with the same environment as a Claude Code tab.

import { execFile } from "node:child_process";
import { promises as fsp, realpath } from "node:fs";
import { basename } from "node:path";
import { Notice, Platform } from "obsidian";
import type AgentSessionsPlugin from "../main";
import { loginEnv, resolveAgentBinary, withBinDirOnPath } from "../backend/backend";
import { DaemonClient, ensureDaemon } from "../backend/daemon-client";
import { t } from "../i18n";
import { parseEnvLines } from "../settings";
import { dialogHeaderSpec } from "../ui/dialog-header";
import { ConfirmModal, RcServerStartModal } from "../ui/modals";
import type { DaemonSession } from "../types";
import { buildRcServerArgv, findRcServer, parseLsofCwds, parseProcessLinks, parseRcServerPids, RC_SERVER_ID, rcSessionsAtWork, type RcPermissionMode } from "./rc-server";
import { RcServerControl, type RcServerWatch } from "./rc-server-control";

/** The size the server starts at, and the size its output watch asks for: the daemon sizes a PTY to
 * the smallest attached client, so an open tab's own size wins. */
const SERVER_COLS = 120;
const SERVER_ROWS = 40;
/** How long `ps` or `lsof` may take when looking for servers in the vault folder. */
const LOOKUP_TIMEOUT_MS = 5000;

export function createRcServerControl(plugin: AgentSessionsPlugin): RcServerControl {
	return new RcServerControl({
		enabled: () => plugin.settings.rcServerEnabled,
		setEnabled: async (on) => {
			plugin.settings.rcServerEnabled = on;
			await plugin.saveSettings();
		},
		list: () => listSessions(plugin),
		mode: () => plugin.settings.rcServerMode,
		accepted: () => plugin.settings.rcServerAccepted,
		setAccepted: async (mode) => {
			plugin.settings.rcServerAccepted = mode;
			await plugin.saveSettings();
		},
		confirmStart: (mode) => new Promise<boolean>((resolve) => new RcServerStartModal(plugin.app, mode, dialogHeaderSpec(plugin, "rc.switch", null), resolve).open()),
		launch: (mode) => launch(plugin, mode),
		kill: async () => {
			const client = new DaemonClient(plugin.sockPath());
			await client.connect();
			try {
				await client.hello("plugin");
				await client.kill(RC_SERVER_ID);
			} finally {
				client.close();
			}
		},
		watch: (onOutput, onExit) => watch(plugin, onOutput, onExit),
		sessionsAtWork: async (serverPid) => {
			if (Platform.isWin) {
				return 0;
			}
			const links = parseProcessLinks(await psLinks());
			return rcSessionsAtWork(serverPid, links, plugin.index.registry.all().values());
		},
		confirmStop: (atWork) =>
			new Promise<boolean>((resolve) => {
				let confirmed = false;
				const modal = new ConfirmModal(plugin.app, t("confirm.rcServerStop.message", { count: atWork }), t("action.rcServerStop"), () => {
					confirmed = true;
				});
				const close = modal.onClose.bind(modal);
				modal.onClose = () => {
					close();
					resolve(confirmed);
				};
				modal.open();
			}),
		vaultServers: () => vaultServers(plugin.vaultPath()),
		elsewhere: (pids) => new Notice(t("notice.rcServerElsewhere", { pids: pids.join(", ") }), 12000),
		revealTerminal: () => void openRcServerTerminal(plugin),
		fail: (message) => new Notice(t("notice.rcServerFailed", { error: message })),
		announce: (event) =>
			new Notice(event === "listening" ? t("notice.rcServerListening", { folder: basename(plugin.vaultPath()) }) : t("notice.rcServerDown"), 8000),
	});
}

/** Opens the server's terminal tab, or brings it to the front. */
export function openRcServerTerminal(plugin: AgentSessionsPlugin): Promise<unknown> {
	return plugin.openSession(RC_SERVER_ID, { agent: "claude", cwd: plugin.vaultPath() });
}

/** The daemon's session list, without starting the daemon: `[]` when it can't be reached. */
async function listSessions(plugin: AgentSessionsPlugin): Promise<DaemonSession[]> {
	const client = new DaemonClient(plugin.sockPath());
	try {
		await client.connect();
	} catch {
		return [];
	}
	try {
		await client.hello("plugin");
		return ((await client.list()).sessions as DaemonSession[] | undefined) ?? [];
	} finally {
		client.close();
	}
}

/** Starts the server unless one already runs, and returns its daemon session. */
async function launch(plugin: AgentSessionsPlugin, mode: RcPermissionMode): Promise<DaemonSession | null> {
	const settings = plugin.settings.agents.claude;
	const bin = await resolveAgentBinary("claude", settings.path, Platform.isMacOS);
	const launchEnv = await loginEnv(Platform.isMacOS);
	const env = withBinDirOnPath(
		{
			...launchEnv,
			...(await plugin.editorEnv("claude", launchEnv)),
			AGENT_SESSIONS_VAULT: plugin.vaultPath(),
			...parseEnvLines(settings.env),
		},
		bin
	);
	const client = await ensureDaemon(plugin.sockPath(), plugin.agentSessionsPath());
	try {
		await client.hello("plugin");
		const before = findRcServer(((await client.list()).sessions as DaemonSession[] | undefined) ?? []);
		if (before?.exited === null) {
			return before;
		}
		if (before) {
			await client.forget(RC_SERVER_ID).catch(() => undefined);
		}
		const res = await client.start({
			id: RC_SERVER_ID,
			agent: "claude",
			cwd: plugin.vaultPath(),
			argv: buildRcServerArgv(bin, mode),
			env,
			cols: SERVER_COLS,
			rows: SERVER_ROWS,
			// Every session the server spawns inherits its environment: with the server's id, its
			// `agent-sessions edit` (Ctrl+G) and `show` would act on the server's tab.
			id_env: false,
		});
		if (!res.ok && res.error !== "exists") {
			const detail = typeof res.message === "string" ? res.message : (res.error ?? "unknown");
			throw new Error(t("error.startFailed", { error: detail }));
		}
		return findRcServer(((await client.list()).sessions as DaemonSession[] | undefined) ?? []);
	} finally {
		client.close();
	}
}

/** Attaches to the server for its output. The daemon replays what it kept first. */
async function watch(plugin: AgentSessionsPlugin, onOutput: (text: string) => void, onExit: () => void): Promise<RcServerWatch> {
	const client = await ensureDaemon(plugin.sockPath(), plugin.agentSessionsPath());
	let closing = false;
	let ended = false;
	const end = (): void => {
		if (!closing && !ended) {
			ended = true;
			onExit();
		}
	};
	const decode = (buf: Buffer): void => onOutput(buf.toString("utf8"));
	client.on("data", decode);
	client.on("replay", decode);
	client.on("exit", (id: string) => {
		if (id === RC_SERVER_ID) {
			end();
		}
	});
	client.on("close", end);
	client.on("error", (err: Error) => console.warn("agent-sessions: rc-server socket", err));
	try {
		await client.hello("plugin");
		const res = await client.attach(RC_SERVER_ID, SERVER_COLS, SERVER_ROWS);
		if (!res.ok) {
			throw new Error(res.error ?? "attach");
		}
	} catch (err) {
		closing = true;
		client.close();
		throw err;
	}
	return {
		close: () => {
			closing = true;
			client.close();
		},
	};
}

function psLinks(): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile("ps", ["-A", "-o", "pid=,ppid="], { maxBuffer: 8 * 1024 * 1024 }, (err: Error | null, stdout) => {
			if (err) {
				reject(err);
			} else {
				resolve(stdout);
			}
		});
	});
}

/** The output of a program. With `partial`, a failing exit that still printed something counts. */
function run(file: string, args: string[], partial = false): Promise<string> {
	return new Promise((resolve, reject) => {
		execFile(file, args, { maxBuffer: 8 * 1024 * 1024, timeout: LOOKUP_TIMEOUT_MS }, (err: Error | null, stdout) => {
			if (err && !(partial && stdout)) {
				reject(err);
			} else {
				resolve(stdout);
			}
		});
	});
}

/** A folder's real path in a comparable form (`realpath.native`, composed Unicode), or the path as given. */
async function realPath(path: string): Promise<string> {
	const real = await new Promise<string>((resolve) => realpath.native(path, (err, resolved) => resolve(err ? path : resolved)));
	return real.normalize("NFC");
}

/** Whether two paths are the same folder: equal real paths, or the same device and inode. */
async function sameFolder(a: string, b: string): Promise<boolean> {
	if ((await realPath(a)) === (await realPath(b))) {
		return true;
	}
	const [sa, sb] = await Promise.all([fsp.stat(a).catch(() => null), fsp.stat(b).catch(() => null)]);
	return sa !== null && sb !== null && sa.ino !== 0 && sa.ino === sb.ino && sa.dev === sb.dev;
}

/** The pids of the `claude remote-control` processes running in `folder`, or `null` when this
 * platform can't tell. Processes whose working directory can't be read are left out. */
async function vaultServers(folder: string): Promise<number[] | null> {
	if (Platform.isWin) {
		return null;
	}
	try {
		const candidates = parseRcServerPids(await run("ps", ["-A", "-o", "pid=,args="]));
		if (candidates.length === 0) {
			return [];
		}
		const cwds = new Map<number, string>();
		if (Platform.isMacOS) {
			// `lsof` exits 1 when some pid has ended meanwhile, but still prints the rest.
			const text = await run("lsof", ["-a", "-d", "cwd", "-p", candidates.join(","), "-Fn"], true);
			for (const [pid, cwd] of parseLsofCwds(text)) {
				cwds.set(pid, cwd);
			}
		} else {
			for (const pid of candidates) {
				const cwd = await fsp.readlink(`/proc/${pid}/cwd`).catch(() => null);
				if (cwd !== null) {
					cwds.set(pid, cwd);
				}
			}
		}
		const found: number[] = [];
		for (const [pid, cwd] of cwds) {
			if (await sameFolder(cwd, folder)) {
				found.push(pid);
			}
		}
		return found;
	} catch {
		return null;
	}
}
