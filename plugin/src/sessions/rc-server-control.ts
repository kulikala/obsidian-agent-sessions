// Drives the Remote Control server (`rc-server.ts`) for the side panel's toggle. Only a click starts
// the server: loading the plugin, a refresh of the daemon's list, and the server ending never do. The
// daemon, the settings, and the dialogs come in as `RcServerDeps`, so this runs without Obsidian.

import type { DaemonSession } from "../types";
import {
	findRcServer,
	rcConnectLink,
	plainOutput,
	rcServerClick,
	rcServerSignal,
	rcServerState,
	rcStartNeedsConfirm,
	rejectsAutoMode,
	type RcPermissionMode,
	type RcServerSignal,
	type RcServerState,
} from "./rc-server";

/** How much of the server's latest output is kept for reading its signals. */
const OUTPUT_KEEP = 16_000;

/** A click within this long of the previous accepted one is ignored: a double click never starts and
 * then stops the server, or starts it twice. */
export const RC_CLICK_COOLDOWN_MS = 1500;
/** A start polls for other servers in the vault folder this often, for up to `RC_EXIT_WAIT_MS`. */
export const RC_EXIT_POLL_MS = 500;
export const RC_EXIT_WAIT_MS = 10_000;

/** A watch on the server's output, from `RcServerDeps.watch`. */
export interface RcServerWatch {
	close(): void;
}

export interface RcServerDeps {
	enabled(): boolean;
	setEnabled(on: boolean): Promise<void>;
	/** The daemon's session list; `[]` when the daemon isn't running (then neither is the server). */
	list(): Promise<DaemonSession[]>;
	/** The permission mode the server is set to start in (`settings.rcServerMode`). */
	mode(): RcPermissionMode;
	/** The mode the user last accepted in the start confirmation; `null` before the first time. */
	accepted(): RcPermissionMode | null;
	setAccepted(mode: RcPermissionMode): Promise<void>;
	/** Asks before a start, saying what the server lets others do in `mode`. */
	confirmStart(mode: RcPermissionMode): Promise<boolean>;
	/** Starts the server in the daemon (after forgetting an ended one) in `mode`, and returns its
	 * daemon session. */
	launch(mode: RcPermissionMode): Promise<DaemonSession | null>;
	/** Ends the server. */
	kill(): Promise<void>;
	/** Follows the server's output from the start (the daemon replays what it kept) until `close`. */
	watch(onOutput: (text: string) => void, onExit: () => void): Promise<RcServerWatch>;
	/** How many of the server's sessions are working now. */
	sessionsAtWork(serverPid: number): Promise<number>;
	/** Asks before stopping a server whose sessions are working. */
	confirmStop(atWork: number): Promise<boolean>;
	/** Brings the server's terminal tab to the front. */
	revealTerminal(): void;
	/** The pids of the running `claude remote-control` processes whose working directory is the vault
	 * folder, or `null` when this platform can't tell. */
	vaultServers(): Promise<number[] | null>;
	/** Tells the user a server already runs in the vault folder outside this Obsidian (process ids
	 * `pids`) and must be stopped first. */
	elsewhere(pids: number[]): void;
	/** The clock, in ms (default `Date.now`). */
	now?: () => number;
	/** Waits `ms` (default a timer). */
	delay?: (ms: number) => Promise<void>;
	/** Reports a failed start or stop. */
	fail(message: string): void;
	/** Tells the user the server a click started now listens, or a running server stopped. */
	announce(event: "listening" | "down"): void;
}

export class RcServerControl {
	private daemon: DaemonSession | null = null;
	private launching = false;
	/** A click is being handled: further clicks are ignored until it is done. */
	private busy = false;
	/** When the last accepted click finished (`deps.now`). */
	private lastClickAt = Number.NEGATIVE_INFINITY;
	/** The start confirmation is open: further clicks wait for it. */
	private confirming = false;
	/** The mode of the last start. */
	private launchedMode: RcPermissionMode | null = null;
	/** A daemon list has come in (`sync`): until then a missing server isn't `down`. */
	private known = false;
	private signal: RcServerSignal = null;
	private output = "";
	/** The server's last connection link. */
	private connectLink: string | null = null;
	/** A click started the server and it hasn't listened since: its listening is announced. A
	 * server found running when the plugin loads isn't. */
	private announceListening = false;
	private watching: RcServerWatch | null = null;
	private watchPending = false;
	/** `--permission-mode auto` was refused this time: started again without it. */
	private autoRefused = false;
	/** Brought the terminal to the front for a question since the last start (a server already
	 * running when the plugin loads keeps its terminal where it is). */
	private revealed = true;
	private current: RcServerState;
	private lastAsking = false;
	private lastRunning = false;
	private listeners = new Set<() => void>();
	private disposed = false;

	constructor(private deps: RcServerDeps) {
		this.current = this.derive();
	}

	state(): RcServerState {
		return this.current;
	}

	/** Whether the daemon runs the server. */
	running(): boolean {
		return this.daemon?.exited === null;
	}

	/** The link a browser opens to reach the server (`https://claude.ai/code?environment=…`), once it shows one. */
	link(): string | null {
		return this.current === "listening" ? this.connectLink : null;
	}

	/** Whether the server waits for an answer in its terminal. */
	asking(): boolean {
		return this.current === "starting" && this.signal === "question";
	}

	onChange(cb: () => void): () => void {
		this.listeners.add(cb);
		return () => this.listeners.delete(cb);
	}

	/** Asks the daemon for its list at once, so the state is settled without waiting for the first
	 * refresh. Never starts the server. */
	async load(): Promise<void> {
		if (this.known) {
			return;
		}
		const sessions = await this.deps.list().catch(() => null);
		if (sessions && !this.known) {
			this.sync(sessions);
		}
	}

	/** The daemon's list after a refresh. Follows a running server's output; never starts one. */
	sync(sessions: readonly DaemonSession[]): void {
		if (this.disposed) {
			return;
		}
		this.known = true;
		this.daemon = findRcServer(sessions);
		if (this.daemon?.exited === null) {
			void this.ensureWatch();
		} else if (!this.launching) {
			this.closeWatch();
		}
		this.update();
	}

	/** The toggle's settings changed elsewhere (another device's sync, a reset). */
	settingsChanged(): void {
		this.update();
	}

	/** A click on the toggle. Clicks are handled one at a time, and one within `RC_CLICK_COOLDOWN_MS`
	 * of the end of the previous is ignored. */
	async click(): Promise<void> {
		if (this.busy || this.launching || this.confirming || !this.known) {
			return;
		}
		const at = this.deps.now ? this.deps.now() : Date.now();
		if (at - this.lastClickAt < RC_CLICK_COOLDOWN_MS) {
			return;
		}
		this.busy = true;
		try {
			switch (rcServerClick(this.current)) {
				case "start":
					if (await this.confirm()) {
						await this.deps.setEnabled(true);
						await this.start();
					}
					break;
				case "wake":
					if (await this.confirm()) {
						await this.start();
					}
					break;
				case "stop":
					await this.stop();
					break;
			}
		} finally {
			this.busy = false;
			this.lastClickAt = this.deps.now ? this.deps.now() : Date.now();
		}
	}

	/** The start button in the server's terminal tab: starts the server unless it runs. */
	async startFromTerminal(): Promise<void> {
		if (this.current === "off" || this.current === "down") {
			await this.click();
		}
	}

	dispose(): void {
		this.disposed = true;
		this.closeWatch();
		this.listeners.clear();
	}

	/** Asks before a start when `rcStartNeedsConfirm` says so, and records the accepted mode. */
	private async confirm(): Promise<boolean> {
		const mode = this.deps.mode();
		if (!rcStartNeedsConfirm(mode, this.deps.accepted())) {
			return true;
		}
		this.confirming = true;
		try {
			if (!(await this.deps.confirmStart(mode))) {
				return false;
			}
			await this.deps.setAccepted(mode);
			return true;
		} finally {
			this.confirming = false;
		}
	}

	private async start(): Promise<void> {
		if (this.launching) {
			return;
		}
		this.launching = true;
		this.autoRefused = false;
		this.revealed = false;
		this.announceListening = true;
		this.resetOutput();
		this.closeWatch();
		this.update();
		try {
			// A server the daemon still runs (one this view hadn't heard of yet) is followed, not started twice.
			const running = findRcServer(await this.deps.list());
			if (running?.exited === null) {
				this.daemon = running;
				this.launchedMode = null;
			} else if (await this.vaultFree()) {
				this.launchedMode = this.deps.mode();
				this.daemon = await this.deps.launch(this.launchedMode);
			} else {
				this.daemon = null;
				this.announceListening = false;
			}
			await this.ensureWatch();
		} catch (err) {
			this.deps.fail(err instanceof Error ? err.message : String(err));
		} finally {
			this.launching = false;
			this.update();
		}
	}

	/** Waits for other `claude remote-control` servers in the vault folder to end (a server that was
	 * just stopped takes a moment). `false`, after telling the user, when some are still there, and
	 * `false` without a word when the view is disposed meanwhile. The daemon runs none at this point,
	 * so every process found is another one. `null` (can't tell), or a failing lookup, is free. */
	private async vaultFree(): Promise<boolean> {
		const delay = this.deps.delay ?? ((ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms)));
		const look = (): Promise<number[] | null> => this.deps.vaultServers().catch(() => null);
		let pids = await look();
		for (let waited = 0; pids !== null && pids.length > 0 && waited < RC_EXIT_WAIT_MS && !this.disposed; waited += RC_EXIT_POLL_MS) {
			await delay(RC_EXIT_POLL_MS);
			pids = await look();
		}
		if (this.disposed) {
			return false;
		}
		if (pids !== null && pids.length > 0) {
			this.deps.elsewhere(pids);
			return false;
		}
		return true;
	}

	private async stop(): Promise<void> {
		const pid = this.daemon?.exited === null ? this.daemon.pid : null;
		if (pid !== null) {
			const atWork = await this.deps.sessionsAtWork(pid).catch(() => 0);
			if (atWork > 0 && !(await this.deps.confirmStop(atWork))) {
				return;
			}
		}
		await this.deps.setEnabled(false);
		this.closeWatch();
		this.resetOutput();
		this.update();
		if (pid !== null) {
			await this.deps.kill().catch((err) => this.deps.fail(err instanceof Error ? err.message : String(err)));
		}
	}

	private async ensureWatch(): Promise<void> {
		if (this.watching || this.watchPending || this.disposed) {
			return;
		}
		this.watchPending = true;
		this.resetOutput();
		try {
			const watch = await this.deps.watch(
				(text) => this.onOutput(text),
				() => void this.onExit()
			);
			if (this.disposed) {
				watch.close();
				return;
			}
			this.watching = watch;
		} catch {
			// The daemon isn't reachable: the next `sync` tries again.
		} finally {
			this.watchPending = false;
		}
	}

	private closeWatch(): void {
		this.watching?.close();
		this.watching = null;
	}

	private resetOutput(): void {
		this.output = "";
		this.signal = null;
		this.connectLink = null;
	}

	private onOutput(text: string): void {
		this.output = (this.output + plainOutput(text)).slice(-OUTPUT_KEEP);
		this.connectLink = rcConnectLink(this.output) ?? this.connectLink;
		const signal = rcServerSignal(this.output);
		if (signal === this.signal) {
			return;
		}
		this.signal = signal;
		if (signal === "question" && !this.revealed) {
			this.revealed = true;
			this.deps.revealTerminal();
		}
		this.update();
	}

	/** The server ended. Stays down until a click, except right after a start whose
	 * `--permission-mode auto` was refused: that start goes on in `default`. */
	private async onExit(): Promise<void> {
		this.closeWatch();
		const refused = !this.autoRefused && this.launchedMode === "auto" && this.deps.enabled() && rejectsAutoMode(this.output);
		if (this.daemon) {
			this.daemon = { ...this.daemon, exited: this.daemon.exited ?? -1 };
		}
		if (!refused) {
			this.update();
			return;
		}
		// Starting again at once: not a stop to announce.
		this.autoRefused = true;
		this.launching = true;
		this.resetOutput();
		this.update();
		try {
			this.launchedMode = "default";
			if (await this.vaultFree()) {
				this.daemon = await this.deps.launch("default");
				await this.ensureWatch();
			}
		} catch (err) {
			this.deps.fail(err instanceof Error ? err.message : String(err));
		} finally {
			this.launching = false;
			this.update();
		}
	}

	private derive(): RcServerState {
		return rcServerState({
			enabled: this.deps.enabled(),
			daemon: this.daemon,
			launching: this.launching,
			known: this.known,
			signal: this.signal,
		});
	}

	private update(): void {
		const next = this.derive();
		const asking = this.signal === "question";
		const running = this.running();
		if (next === this.current && asking === this.lastAsking && running === this.lastRunning) {
			return;
		}
		if (next === "listening" && this.current !== "listening" && this.announceListening) {
			this.announceListening = false;
			this.deps.announce("listening");
		} else if (next === "down" && this.current === "listening") {
			this.announceListening = false;
			this.deps.announce("down");
		}
		this.current = next;
		this.lastAsking = asking;
		this.lastRunning = running;
		for (const cb of [...this.listeners]) {
			cb();
		}
	}
}
