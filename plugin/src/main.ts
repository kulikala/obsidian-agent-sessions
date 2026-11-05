import {
	Events,
	getLanguage,
	MarkdownView,
	Notice,
	Platform,
	Plugin,
	PluginSettingTab,
	requireApiVersion,
	setIcon,
	Setting,
	setTooltip,
	WorkspaceLeaf,
	type DropdownComponent,
	type FileSystemAdapter,
	type SettingDefinitionItem,
} from "obsidian";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { BACKEND_FILES, BACKEND_VERSION } from "virtual:agent-sessions-backend";
import {
	agentEnvFor,
	agentVersion,
	BackendError,
	buildAgentArgv,
	codexNoDaemon,
	detail,
	detectAgent,
	detectAgents,
	forkSession as runForkSession,
	live,
	loginEnv,
	moved,
	resolve,
	resolveAgentBinary,
	resetLoginEnvCache,
	listOllamaModels,
	locateProgram,
	parentPids,
	runProgram,
	scan,
	setAgentEnv,
	withBinDirOnPath,
	type LaunchStart,
} from "./backend/backend";
import { launchStart, opencodeReady, rememberAgent, typesFirstMessage, type NewSessionOptions } from "./sessions/new-session";
import { runtimeDir } from "./backend/paths";
import { isTypedLine, lineState } from "./terminal/line-submitted";
import { planInPlace, planSuccessors, possibleSuccessors, type SuccessorCandidate, type SuccessorTab } from "./sessions/successor";
import { newSince, tabsToAsk, unknownOpencode, type AgentNewTab } from "./sessions/agent-new";
import {
	chooseInstallDir,
	findInstalled,
	findPython,
	findPythonIn,
	hookLauncher,
	installCandidates,
	isSupportedPlatform,
	launcherPath,
	removeBundle,
	writeBundle,
	type InstallDirChoice,
	type InstallInfo,
	type PythonInfo,
} from "./backend/bundle";
import {
	windowsEditorShimPath,
	windowsPythonCandidates,
	windowsShortPath,
	wingetInstall,
	type WingetPackage,
} from "./backend/windows";
import { DaemonClient, defaultSockPath, ensureDaemon } from "./backend/daemon-client";
import { waitUntilReady } from "./backend/headless-ready";
import { OllamaModelCache } from "./backend/ollama-models";
import {
	OPENCODE_PLUGIN_NOTICE,
	opencodePluginArgs,
	parseOpencodePluginStatus,
	type OpencodePluginMode,
	type OpencodePluginStatus,
} from "./backend/opencode-plugin";
import { CONFIRM_KEY, isModelSwitchDialog, mayAskToConfirm } from "./terminal/model-switch";
import {
	EditServer,
	editReplyFor,
	submitsAfterEdit,
	tabOwnsEditSession,
	type EditReply,
	type EditRequest,
	type OpenReply,
	type OpenRequest,
	type RenameReply,
	type RenameRequest,
} from "./backend/edit-server";
import { SessionIndex, type Row } from "./sessions/index";
import { getLang, languageOptions, resolveLang, setLang, t, type MessageKey } from "./i18n";
import { applyCodexConfig, codexProfileNeedsSync, defaultCodexConfigPath, type ApplyCodexConfigResult } from "./terminal/codex-config";
import { msSinceKey, summarizeReloadSafety, type ReloadSafety } from "./terminal/reload-safety";
import { applyEditorKey, applySubmitKey, defaultKeybindingsPath, readChatBindings, readEnterMode } from "./terminal/keybindings";
import { commandChunks, oneLineName, PASTE_BEGIN, PASTE_END, pasteSafe, renameCommand } from "./terminal/command-chunks";
import { afterWait, planHeadlessCommand } from "./terminal/headless-plan";
import { agentSendSequence, editorKeyLabel, reconcileSubmitKey } from "./terminal/keys";
import {
	BACKUP_FILENAME,
	defaultOpencodeTuiPath,
	syncOpencodeTui,
	type OpencodeTuiResult,
} from "./terminal/opencode-tui";
import { buildAtToken, selectionLineRange } from "./terminal/links";
import { ConfirmModal, NewSessionModal } from "./ui/modals";
import { AGENT_ICON_ID } from "./ui/icons";
import { registerAgentIcons } from "./ui/register-icons";
import { clearedName, sessionDisplayName } from "./sessions/name";
import { dialogHeaderSpec, markDestructive } from "./ui/dialog-header";
import { endSessionDialogModel, runEndSessionOptions } from "./sessions/end-session";
import { restartDecision, type RestartDecision } from "./sessions/restart";
import { resolveRowStatus } from "./sessions/terminal-status";
import { createNameRoute, isInTurn, renameRoute, renameWhenTurnEnds, sessionAgentOf } from "./sessions/rename";
import { SessionOpener, VIEW_TYPE_TERMINAL, type OpenSessionOptions } from "./sessions/open-session";
import { planOpenTab } from "./sessions/open-tab";
import {
	AGENT_IDS,
	agentConfigDue,
	AgentSessionsSettings,
	type OrganizeModel,
	type EfficiencyModel,
	EFFICIENCY_BUDGET_RANGE,
	EFFICIENCY_THRESHOLD_RANGE,
	asAgentId,
	DEFAULT_SETTINGS,
	EDITOR_KEYS,
	mergeSettings,
	OPENCODE_LAUNCH_VIA,
	parseEnvLines,
	submitKeyOptionLabel,
	submitKeyChoices,
	type AgentId,
	type AgentSettings,
	type EditorKey,
	type OpencodeLaunchVia,
	type SubmitKey,
} from "./settings";
import { orphanDaemonSessions } from "./sessions/orphans";
import { loadStore, migrateFromMarkdown, type Store, StoreLockError, updateStore } from "./sessions/store";
import {
	ALL_TERMINAL_STATUSES,
	higherPriorityStatus,
	rowTerminalStatus,
	statusTooltip,
	TERMINAL_STATUS_ICON,
	terminalStatusClass,
	type TerminalStatus,
} from "./sessions/terminal-status";
import { claudeSettingsPath, readFullscreenTui } from "./terminal/tui-mode";
import { resumeConnectsRemoteControl } from "./sessions/remote-control";
import { planRemoteOpen } from "./sessions/remote-session";
import { openExternal } from "./ui/open-external";
import { RC_PERMISSION_MODES, RC_SERVER_ID, rcAcceptedAfterModeChange, type RcPermissionMode } from "./sessions/rc-server";
import type { RcServerControl } from "./sessions/rc-server-control";
import { createRcServerControl } from "./sessions/rc-server-host";
import type { ArchivedSession, DaemonSession, Detail, LiveResult, ScanResult } from "./types";
import {
	AGENT_SKILLS_NOTICE,
	syncAgentSkills,
	type AgentSkillsStatus,
} from "./backend/agent-skills";
import { agentLaunchFor, writeUiState } from "./backend/ui-state";
import { EfficiencyModal } from "./ui/efficiency-modal";
import { InstallBackendModal } from "./ui/install-modal";
import { OnboardingModal } from "./ui/onboarding-modal";
import { OnboardingCoachWindow } from "./ui/onboarding-coach";
import { canContinue, guideAgent, startProgress } from "./ui/onboarding-flow";
import { activeTabSession, restartedAs } from "./sessions/onboarding-watch";
import {
	resumeProgress,
	SESSION_STEPS,
	shouldOpenOnStartup,
	stepState,
	WHATS_NEW,
	whatsNewSince,
	type OnboardingCoach,
	type OnboardingProgress,
	type WhatsNewItem,
} from "./ui/onboarding-model";
import { UsageModal } from "./usage/usage-modal";
import { writeVaultState } from "./backend/vault-state";
import { ActivityView, VIEW_TYPE_ACTIVITY } from "./views/activity";
import { syncTabGoalMark } from "./views/goal-render";
import { ManagerView, VIEW_TYPE_MANAGER } from "./views/manager";
import { SideView, VIEW_TYPE_SIDE } from "./views/side";
import { leafIdsOf } from "./views/side-list";
import { TerminalView } from "./views/terminal";

export { VIEW_TYPE_SIDE, VIEW_TYPE_MANAGER, VIEW_TYPE_TERMINAL };

const RUNTIME_DIR = runtimeDir();
/** Where `install.sh` links the program; used when present, ahead of an install made from inside the plugin. */
const LINKED_AGENT_SESSIONS = join(homedir(), "bin", "agent-sessions");
/** What the index sees while the program isn't installed: nothing, rather than a failed call
 * (and a "scan failed" notice) every minute. */
const EMPTY_SCAN: ScanResult = { sessions: [], store: { folded: [], archived: [], pendingRenames: {}, sessions: {} } };
const EMPTY_LIVE: LiveResult = { live: {}, daemon: { running: false, sessions: [] } };
const EMPTY_DETAIL: Detail = { last_user: null, last_assistant: null, last_command: null, tools: [] };
/** The settings tab's per-agent heading (an autonym-like proper name, not translated — same idea
 * as `i18n/index.ts`'s locale self-names). */
const AGENT_DISPLAY_NAME_KEY: Record<AgentId, MessageKey> = {
	claude: "settings.agents.claude.name",
	codex: "settings.agents.codex.name",
	opencode: "settings.agents.opencode.name",
};
/** Gap between the built-in editor's "send" and the submit sequence (lets Claude read the temp file back first). */
const SUBMIT_AFTER_EDIT_MS = 300;
/** After a `/model` or `/effort`, how long to let the line settle before the next step. */
const MODEL_COMMAND_SETTLE_MS = 600;
/** How long the built-in editor's switch waits for the returned text to show in the prompt, and how often it looks. */
const DRAFT_WAIT_MS = 3000;
const DRAFT_POLL_MS = 150;
/** How long to look for the "Switch model?" dialog after `/model`, and for it to close after Enter. */
const DIALOG_WAIT_MS = 3000;
/** Upper bound while waiting for `registry`'s state. */
const WAIT_IDLE_MS = 60000;
/** How long a `/clear` the `SessionEnd` hook reported and a tab that moved to a new id in its own
 * process wait for each other (`matchClear`). */
const CLEAR_MATCH_MS = 60000;
/** How long a new, named Codex tab waits for its composer to be on screen and empty before giving
 * up on the `/rename` at start (the check after the link still runs), and how often it looks. */
const WAIT_CODEX_COMPOSER_MS = 120000;
/** How long `confirmCodexName` waits for the first turn of a Codex session started with its first
 * message to end before naming it. */
const WAIT_CODEX_FIRST_TURN_MS = 30 * 60_000;
const WAIT_FIRST_MESSAGE_MS = 90000;
const CODEX_COMPOSER_POLL_MS = 300;
/** `typeLine`: how long a pasted line gets to show in full, how often it is pasted, how long it
 * makes sure the line was submitted, how often it looks, and how far apart it sends the submit
 * key again. */
const LINE_ECHO_MS = 2000;
const LINE_ATTEMPTS = 3;
const LINE_SUBMIT_WAIT_MS = 15000;
const LINE_SUBMIT_POLL_MS = 100;
const LINE_RESUBMIT_MS = 1000;
/** How long `confirmCodexName` gives a linked Codex row to show the name before sending it again,
 * and how often it rescans that row meanwhile. */
const CODEX_NAME_WAIT_MS = 15000;
const CODEX_NAME_POLL_MS = 1000;
/** Upper bound while waiting to see `busy` after sending. Commands that never go busy (like `/rename`) give up after this. */
const WAIT_BUSY_MS = 10000;
/** Upper bound from a headless session's `/exit` to its `exit` event. */
const WAIT_EXIT_MS = 30000;
/** How long a resumed Claude session gets to connect Remote Control before `syncRemoteControlTitle` gives up. */
const WAIT_RC_CONNECT_MS = 120000;
/** How far a process's own `startedAt` may read before the moment the plugin started it. */
const CLOCK_SLACK_MS = 2000;
/** How long a headless `/rename` waits for Remote Control to connect when the session is expected to (`resumeConnectsRemoteControl`). */
const WAIT_RC_HEADLESS_MS = 30000;
/** How long a `rename` request from the CLI waits for a working session to finish its turn. */
const WAIT_TURN_END_MS = 30 * 60 * 1000;
/** How often that wait looks at the session's status. */
const TURN_END_POLL_MS = 2000;
/** After a headless `/rename` on a session connected to Remote Control, how long before `/exit`, so
 * the new title reaches the server first. */
const RC_TITLE_SETTLE_MS = 2000;
/** How long OpenCode's terminal must be quiet before a headless session with no status is taken as ready. */
const OPENCODE_QUIET_MS = 2500;
/** After a kill, how long to wait for the `exit` event before forgetting the session. */
const WAIT_KILL_MS = 5000;
/** Terminal size used when starting headless (no screen). */
const HEADLESS_COLS = 120;
const HEADLESS_ROWS = 40;
/** `resolveAgentSession`'s polling interval, and how many attempts before giving up on finding
 * the daemon-tracked pid (should appear almost immediately after `start`). Thread-id resolution
 * itself isn't bounded by an attempt count — Codex doesn't create its rollout file until the first
 * turn completes, which can be well after the session starts, so that stage keeps retrying for as
 * long as the session is wanted: its tab is open or its daemon session is running
 * (`resolveAgentSession`'s loop condition). */
const RESOLVE_POLL_MS = 2000;
const RESOLVE_PID_ATTEMPTS = 15;

function messageOf(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}

/** The pause between the parts of a command sent in several writes (`commandChunks`). */
const COMMAND_CHUNK_GAP_MS = 250;

/** How long `refreshUntilExited` keeps re-reading after an end request (the daemon's 10 s kill grace plus a margin). */
const END_REFRESH_MAX_MS = 12_000;

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * The submit sequence. `\r` when `submitKey === 'enter'`; otherwise Enter has been swapped to
 * mean newline, so this is `\x1b\r` (meta+enter = submit); OpenCode's is `\n` then (its
 * `tui.json` is set to match, `agentSendSequence`). A pure function used by
 * `views/terminal.ts`'s `sendSubmit()`, command sending, and the built-in editor's "send".
 */
export function submitSequence(settings: AgentSessionsSettings, agent: AgentId = "claude"): string {
	return agentSendSequence(agent, "submit", settings.submitKey);
}

export default class AgentSessionsPlugin extends Plugin {
	settings: AgentSessionsSettings = DEFAULT_SETTINGS;
	/** Events internal to the plugin (`settings-changed`, `terminal-status`). */
	events = new Events();
	/** The side panel's Remote Control toggle (`sessions/rc-server-control.ts`). */
	rcServer!: RcServerControl;
	/** Combines the scan results with what's running and what's open in a tab. Holds one `registry` and one `statusline`. */
	index!: SessionIndex;
	/**
	 * Each session's terminal-tab state. Row markers (side panel, manager) read this via
	 * `resolveRowStatus`. An id with no tab isn't in here (`refreshTerminalStatus` removes it).
	 */
	terminalStatuses = new Map<string, TerminalStatus>();
	private stopIndex: (() => void) | null = null;
	/** True for exactly one `onload`: saved data had no `agents` object at all (saved data from before the
	 * `agents` setting existed, or a
	 * genuinely first run) — `onload` runs `detectAgents` once and applies the result. */
	private needsAgentDetection = false;
	/** The login shell's env (`loginEnv`), once read: `agentEnvFor`'s fallback for OpenCode's XDG_* variables. */
	private loginEnvVars: Record<string, string> = {};
	private loginEnvRequested = false;
	/** The copy of the program installed from inside the plugin, if any (`installBackend`). */
	bundled: InstallInfo | null = null;
	/** `false` on a platform `onload` stops early on (nothing to tear down in `onunload`). */
	private started = false;
	private opener!: SessionOpener<WorkspaceLeaf>;
	/** The socket that receives `agent-sessions edit` requests. */
	private editServer = new EditServer();
	/** Debounce for cleaning up exited sessions. */
	private cleanupExitedTimer: number | null = null;
	/** The last-frontmost Markdown view. `activeEditor` is null while the terminal has focus, so this is tracked separately. */
	private lastMarkdown: MarkdownView | null = null;
	/** Names given to a Codex or OpenCode session before it has its real id (naming at creation, or
	 * Rename on a tab still under its placeholder id), by placeholder id — shown in the tab title and
	 * the side panel at once. `linkAgentSession` moves them into `sessions.json`. */
	private pendingNames = new Map<string, string>();
	/** Names given to new Codex sessions at creation, by placeholder id, for the check once the real
	 * id is linked (`confirmCodexName`). */
	private codexCreateNames = new Map<string, string>();
	/** Those of `codexCreateNames` whose session started with its first message: the name goes
	 * only after that turn (`createNameRoute`'s `afterTurn`). */
	private codexNamesAfterTurn = new Set<string>();
	/** Names for new Claude sessions, by id, until their first launch passes them as `--name` (`launchArgv`). */
	private launchNames = new Map<string, string>();
	/** First messages and permission modes for new sessions, by id, until their first launch. */
	private launchStarts = new Map<string, LaunchStart>();
	/** Placeholder ids of Codex/OpenCode sessions `resolveAgentSession` is still looking the real id for. */
	private unresolvedIds = new Set<string>();
	/** The daemon's session list as of the last live refresh that reached it. */
	private daemonSessions: DaemonSession[] = [];
	private linkingSuccessors = false;
	/** Ids `/clear` ended (`SessionIndex.onCleared`) → when it was reported. */
	private clearedIds = new Map<string, number>();
	/** Tabs whose process went on under a new id (`planInPlace`): the old id → the new one, and when. */
	private movedInPlace = new Map<string, { id: string; at: number }>();
	/** When a Codex/OpenCode tab took its current id (`resolveAgentSession`, `followAgentNew`), by that id. */
	private agentLinkedAt = new Map<string, number>();
	/** When `followAgentNew` last asked about a Codex/OpenCode tab, by the tab's id. */
	private agentNewAskedAt = new Map<string, number>();
	/** Codex tabs whose turn ended since `followAgentNew` last looked (`refreshTerminalStatus`). */
	private agentNewDue = new Set<string>();
	/** Codex tabs last seen working, so that the end of a turn can be told. */
	private codexWorking = new Set<string>();
	/** OpenCode sessions in the ledger that no tab or link knew, as of `followAgentNew`'s last look. */
	private unknownOpencodeIds = new Set<string>();
	private followingNew = false;
	private followNewAgain = false;
	/** Sessions started headless (in the background). Excluded from `notifyIdle`. */
	private headless = new Set<string>();
	/** Whether Claude Code's `tui` is `fullscreen` (re-read at startup and on every `settings-changed`). */
	private fullscreenTui = false;
	/** In-flight `openSession` calls. */
	get opening(): Map<string, Promise<WorkspaceLeaf>> {
		return this.opener.opening;
	}

	async onload(): Promise<void> {
		await this.loadSettings();
		if (!isSupportedPlatform(process.platform, Platform.isMobile)) {
			// Other platforms and mobile: nothing below can work there, so nothing is started —
			// just a note on why, in a notice now and in this plugin's settings tab.
			this.applyLanguage();
			new Notice(t("notice.unsupportedPlatform"), 10000);
			this.addSettingTab(new UnsupportedSettingTab(this.app, this));
			return;
		}
		this.started = true;
		registerAgentIcons();
		this.bundled = findInstalled(installCandidates(homedir(), process.env));
		this.refreshBundledBackend();
		await this.autoDetectAgentsOnFirstRun();
		// The skill follows the program: written when it is missing or was written for another
		// version, launcher or set of agents, and never before the program exists.
		void this.installAgentSkills();
		this.applyLanguage();
		this.refreshTuiMode();
		this.registerEvent(this.events.on("settings-changed", () => this.refreshTuiMode()));
		// If keybindings.json already has Enter mapped to a newline (including when another tool
		// or the user wrote it by hand), bring the plugin's setting in line with it (without
		// writing to keybindings.json itself).
		await this.syncSubmitKeyFromKeybindings();
		// An enabled agent whose config files were never set up (first-run detection just enabled it,
		// or it was enabled before the plugin did this) gets them once. Then OpenCode's plugin files
		// follow the program (content only rewritten when it differs), and its tui.json carries the
		// editor key and — once its file exists — the status line's entry.
		void this.applyAgentConfigOnce().then(() => this.refreshOpencodeFiles());
		this.syncUiState();
		this.syncVaultState();

		// Import from the old `claude-sessions.md`. Does nothing if `sessions.json` already exists.
		try {
			migrateFromMarkdown(join(this.vaultPath(), "claude-sessions.md"), this.storePath());
		} catch (err) {
			console.warn("agent-sessions: failed to import claude-sessions.md", err);
		}

		this.index = new SessionIndex({
			scan: (only) => (this.backendAvailable() ? scan(this.agentSessionsPath(), this.vaultPath(), only) : Promise.resolve(EMPTY_SCAN)),
			live: () => (this.backendAvailable() ? live(this.agentSessionsPath(), this.vaultPath()) : Promise.resolve(EMPTY_LIVE)),
			detail: (id) =>
				this.backendAvailable() ? detail(this.agentSessionsPath(), this.vaultPath(), id) : Promise.resolve(EMPTY_DETAIL),
			storePath: this.storePath(),
			eventsLogPath: join(RUNTIME_DIR, "events.log"),
			sessionsDir: join(homedir(), ".claude", "sessions"),
			opencodeDir: join(RUNTIME_DIR, "opencode"),
			statusDir: join(RUNTIME_DIR, "status"),
			compactedDir: join(RUNTIME_DIR, "compacted"),
		});
		this.app.workspace.onLayoutReady(() => {
			this.stopIndex = this.index.start();
		});
		this.opener = new SessionOpener<WorkspaceLeaf>(this.app.workspace, (id) => {
			const row = this.index?.sessions.get(id);
			let daemonId: string | undefined;
			try {
				daemonId = loadStore(this.storePath()).sessions[id]?.daemon;
			} catch {
				// No store yet: nothing is linked.
			}
			return { agent: row?.agent, cwd: row?.cwd, daemonId };
		});

		this.register(this.index.registry.onIdle((id) => void this.notifyIdle(id)));

		this.rcServer = createRcServerControl(this);
		void this.rcServer.load();
		this.registerEvent(this.events.on("settings-changed", () => this.rcServer.settingsChanged()));

		// The welcome guide's floating window and what it watches the guide's session for.
		const coach = new OnboardingCoachWindow(this);
		this.coach = coach;
		this.onboardingCoach = coach;
		this.register(() => coach.destroy());
		this.register(this.index.registry.onIdle((id) => coach.feed({ kind: "idle", sessionId: id })));
		this.register(this.index.onChange(() => coach.onIndexChange()));
		this.register(this.index.registry.onChange(() => coach.onRegistryChange()));
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", (leaf) => {
				const view = leaf?.view instanceof TerminalView ? leaf.view : null;
				const tab = view ? { sessionId: view.sessionId, daemonId: view.daemonSessionId } : null;
				coach.feed({
					kind: "active-tab",
					sessionId: activeTabSession(tab, this.settings.onboardingProgress?.tabSessionId ?? this.settings.onboardingProgress?.sessionId ?? null),
				});
			})
		);
		this.register(
			this.index.onDaemonSessions((sessions) => {
				this.daemonSessions = sessions;
				this.rcServer.sync(sessions);
				this.adoptOrphanSessions(sessions);
				void this.linkSuccessors();
				void this.followAgentNew();
			})
		);
		this.register(
			this.index.registry.onChange(() => {
				void this.linkSuccessors();
				void this.followAgentNew();
			})
		);
		this.register(
			this.index.onCleared((id) => {
				this.clearedIds.set(id, Date.now());
				this.matchClear(id);
			})
		);

		// Remember the last-frontmost Markdown view (the target for `@` insertion).
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", (leaf) => {
				if (leaf?.view instanceof MarkdownView) {
					this.lastMarkdown = leaf.view;
				}
			})
		);

		// Clean up exited sessions: sends `forget` for exited sessions that have no tab.
		this.app.workspace.onLayoutReady(() => this.scheduleCleanupExited());
		this.registerEvent(this.app.workspace.on("layout-change", () => this.scheduleCleanupExited()));

		this.editServer.onEdit((req, reply) => this.handleEdit(req, reply));
		this.editServer.onRename((req) => this.handleRenameRequest(req));
		this.editServer.onOpen((req) => this.handleOpenRequest(req));
		this.editServer.start(this.pluginSockPath()).catch((err) => {
			console.warn("agent-sessions: couldn't open plugin.sock", err);
		});

		this.registerView(VIEW_TYPE_SIDE, (leaf) => new SideView(leaf, this));
		this.registerView(VIEW_TYPE_MANAGER, (leaf) => new ManagerView(leaf, this));
		this.registerView(VIEW_TYPE_TERMINAL, (leaf) => new TerminalView(leaf, this));
		this.registerView(VIEW_TYPE_ACTIVITY, (leaf) => new ActivityView(leaf, this));

		// Deferred tabs' icon and title (a tab restored but not yet brought to front, so its
		// `TerminalView` hasn't loaded): with no view to call `updateIcon()`/`updateHeader()`,
		// patch the tab header's DOM directly here with what's known (`rowTerminalStatus`,
		// `Row.name`; falls back to `detached`/"Untitled" without a ledger entry). Once
		// `TerminalView` loads, `updateIcon()`/`refreshName()` take over.
		this.app.workspace.onLayoutReady(() => this.refreshDeferredTerminalTabs());
		this.registerEvent(this.app.workspace.on("layout-change", () => this.refreshDeferredTerminalTabs()));
		this.register(this.index.onChange(() => this.refreshDeferredTerminalTabs()));
		this.register(this.index.registry.onChange(() => this.refreshDeferredTerminalTabs()));

		this.addRibbonIcon("list-tree", "Agent Sessions", () => {
			void this.openSidePanel();
		});

		this.registerCommands();
		this.app.workspace.onLayoutReady(() => this.maybeShowOnboarding());
		// Redraw command names whenever the language changes (re-calling `addCommand` with the same id overwrites it).
		this.registerEvent(this.events.on("settings-changed", () => this.registerCommands()));

		this.addSettingTab(new AgentSessionsSettingTab(this.app, this));
	}

	/** Command palette entries. Re-registered under the same ids whenever the language changes, to redraw their names. */
	private registerCommands(): void {
		this.addCommand({
			id: "open-side-panel",
			name: t("action.openSidePanel"),
			callback: () => {
				void this.openSidePanel();
			},
		});

		this.addCommand({
			id: "open-manager",
			name: t("action.sessionManager"),
			callback: () => {
				void this.openManagerTab();
			},
		});

		this.addCommand({
			id: "open-activity",
			name: t("action.openActivity"),
			callback: () => {
				void this.openActivityTab();
			},
		});

		this.addCommand({
			id: "new-session",
			name: t("action.newSession"),
			callback: () => {
				new NewSessionModal(this, (name, agent) => this.newSession(name || undefined, agent)).open();
			},
		});

		this.addCommand({
			id: "show-welcome",
			name: t("action.showWelcome"),
			callback: () => this.openOnboarding("restart"),
		});

		this.addCommand({
			id: "continue-welcome",
			name: t("action.continueWelcome"),
			checkCallback: (checking) => {
				if (!canContinue(this.settings.onboardingProgress)) {
					return false;
				}
				if (!checking) {
					this.openOnboarding("continue");
				}
				return true;
			},
		});

		this.addCommand({
			id: "analyze-token-efficiency",
			name: t("action.analyzeEfficiency"),
			callback: () => new EfficiencyModal(this).open(),
		});

		this.addCommand({
			id: "insert-note-at",
			name: t("action.insertNoteAt"),
			callback: () => {
				this.insertNoteAt();
			},
		});
	}

	onunload(): void {
		if (!this.started) {
			return;
		}
		this.onboardingModal?.close();
		this.onboardingModal = null;
		// Resolve any in-progress edit with `cancel` (writing the original content back), then close the socket.
		for (const view of this.terminalViews()) {
			view.cancelEditor();
		}
		this.editServer.stop();
		// Leaves from registerView are closed by Obsidian itself.
		this.stopIndex?.();
		this.stopIndex = null;
		this.index.dispose();
		this.rcServer?.dispose();
		if (this.cleanupExitedTimer) {
			window.clearTimeout(this.cleanupExitedTimer);
			this.cleanupExitedTimer = null;
		}
	}

	/** The floating window that guides the operation steps. Set by whatever provides it (null-safe:
	 * without it the welcome guide shows those steps in its own dialog). */
	onboardingCoach?: OnboardingCoach;
	/** The same window, as the class the plugin feeds events to. */
	private coach: OnboardingCoachWindow | null = null;
	/** The welcome guide's dialog while it is open. */
	private onboardingModal: OnboardingModal | null = null;
	/** A folder to read the guide's pictures from instead of the version's tag on GitHub. Only ever
	 * set in a development build (`__AGENT_SESSIONS_DEV__`); the production bundle has no code that
	 * reads it. */
	devImageBase?: string;

	async loadSettings(): Promise<void> {
		// `loadData()` is typed `Promise<any>` (Obsidian's own data store has no schema) — `raw` is
		// kept `unknown` here rather than `any` so `mergeSettings` (which already takes `unknown`)
		// stays the only place that has to make sense of its shape.
		const raw: unknown = await this.loadData();
		this.settings = mergeSettings(raw, Platform.isMacOS);
		this.needsAgentDetection = !(raw && typeof raw === "object" && "agents" in raw);
		if (__AGENT_SESSIONS_DEV__) {
			const base = (raw as { onboardingImageBase?: unknown } | null)?.onboardingImageBase;
			this.devImageBase = typeof base === "string" && base !== "" ? base : undefined;
		}
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		this.syncUiState();
		this.events.trigger("settings-changed");
	}

	/**
	 * First run only (`needsAgentDetection`: saved settings had no `agents` object at all —
	 * data from before the `agents` setting existed, or a genuinely first run): auto-detects Claude/Codex/OpenCode (`detectAgents`) and
	 * enables whichever is found. Neither found leaves Claude enabled (today's behavior,
	 * unchanged) — at least one agent is always left enabled. Runs once; from then on the user's
	 * own toggles in Settings are authoritative (re-detecting again only happens via the settings
	 * tab's "Detect again" button, which shows the result rather than silently flipping a toggle).
	 */
	private async autoDetectAgentsOnFirstRun(): Promise<void> {
		if (!this.needsAgentDetection) {
			return;
		}
		this.needsAgentDetection = false;
		try {
			const found = await detectAgents(Platform.isMacOS);
			for (const id of AGENT_IDS) {
				this.settings.agents[id].enabled = found[id] !== null;
			}
			if (!AGENT_IDS.some((id) => this.settings.agents[id].enabled)) {
				this.settings.agents.claude.enabled = true;
			}
			await this.saveSettings();
		} catch (err) {
			console.warn("agent-sessions: agent auto-detect failed", err);
		}
	}

	/**
	 * Writes the submit-key symbol, the resolved display language, and the enabled agent ids to
	 * `ui.json`, and updates the env `envWithVault` overlays onto every `json …` call
	 * (`setAgentEnv`/`agentEnvFor`). The submit-key symbol is read by the statusLine (the Python
	 * side's `format_status_line`) — only sessions started with `AGENT_SESSIONS_ID` set actually
	 * attach it, so this writes unconditionally. Called from `saveSettings`, so a language or
	 * agent-settings change gets picked up here too.
	 */
	private syncUiState(): void {
		setAgentEnv(agentEnvFor(this.settings, this.loginEnvVars));
		if (!this.loginEnvRequested) {
			// The login shell's env is async; the first `json …` calls run without it, the next
			// ones with it (`agentEnvFor` takes OpenCode's XDG_* from it).
			this.loginEnvRequested = true;
			void loginEnv(Platform.isMacOS)
				.then((env) => {
					this.loginEnvVars = env;
					setAgentEnv(agentEnvFor(this.settings, env));
				})
				.catch(() => undefined);
		}
		const enabledAgents = AGENT_IDS.filter((id) => this.settings.agents[id].enabled);
		try {
			writeUiState(
				RUNTIME_DIR,
				this.settings.submitKey,
				getLang(),
				enabledAgents,
				Platform.isMacOS,
				agentLaunchFor(this.settings.agents)
			);
		} catch (err) {
			console.warn("agent-sessions: couldn't write ui.json", err);
		}
	}

	/**
	 * Writes the vault's location to `vault.json`. The Python side (`_resolve_vault` in
	 * `agentsessions/config.py`) reads this after the env var, so vault location isn't lost
	 * outside Obsidian (TUI, CLI, or claude spawned by the daemon). The vault doesn't change
	 * while running, so writing this once in `onload` is enough.
	 */
	private syncVaultState(): void {
		try {
			writeVaultState(RUNTIME_DIR, this.vaultPath());
		} catch (err) {
			console.warn("agent-sessions: couldn't write vault.json", err);
		}
	}

	/**
	 * Display language: derives `t()`'s current value from the setting's `language` and
	 * Obsidian's own language (`getLanguage()`). Called first thing in `onload`, and
	 * whenever the language setting changes (call `saveSettings()` afterward so
	 * `settings-changed` redraws every view).
	 */
	applyLanguage(): void {
		setLang(resolveLang(this.settings.language, getLanguage()));
	}

	/** Where `keybindings.json` lives. Also used by `AgentSessionsSettingTab`. */
	keybindingsPath(): string {
		return defaultKeybindingsPath(homedir(), process.env.CLAUDE_CONFIG_DIR);
	}

	/** Where Codex's own `config.toml` lives — the same `CODEX_HOME` resolution priority
	 * as the Python side (`agentEnvFor`/`agentsessions/agents/codex/rollout.py`'s `codex_home()`):
	 * this plugin's own "Codex environment variables" setting first, then the system env var,
	 * then `~/.codex`. Also used by `AgentSessionsSettingTab`. */
	codexConfigPath(): string {
		const codexHome = parseEnvLines(this.settings.agents.codex.env).CODEX_HOME || process.env.CODEX_HOME;
		return defaultCodexConfigPath(homedir(), codexHome);
	}

	/**
	 * Syncs `~/.codex/config.toml` with the current `submitKey` and `editorKey` settings and the
	 * `status_line` default (`applyCodexConfig`) — called whenever either key setting
	 * changes (`AgentSessionsSettingTab`'s dropdowns, same trigger as Claude's own
	 * `applySubmitKey`) and when Codex is switched on or off. With Codex enabled the keymap lines
	 * are written (or removed at the defaults) and the `status_line` default applied once; with
	 * Codex disabled the managed keymap lines are removed and nothing else is written — a file
	 * that doesn't exist stays absent.
	 */
	syncCodexConfig(): ApplyCodexConfigResult {
		const { submitKey, editorKey } = this.settings;
		const enabled = this.settings.agents.codex.enabled;
		const result = applyCodexConfig(this.codexConfigPath(), submitKey, editorKey, { statusLine: enabled });
		// Taking the lines away from a Codex nobody uses is silent about a file it can't parse.
		return enabled ? result : { status: result.status };
	}

	/**
	 * The one-time setup of an enabled agent's config files (`agentConfigDue`): Codex's
	 * `config.toml` (`syncCodexConfig` — the `status_line` default and the keymap) and OpenCode's
	 * status plugin and `tui.json`. Each agent is recorded in `agentConfigApplied` once its files
	 * are in place, so a later load leaves them alone (a `status_line` the user took out stays
	 * out). Installing the program and switching an agent on do the same and record it too.
	 */
	private async applyAgentConfigOnce(): Promise<void> {
		for (const id of agentConfigDue(this.settings, existsSync(this.agentSessionsPath()))) {
			if (id === "codex") {
				const result = this.syncCodexConfig();
				this.noticeConfigResult(result, "notice.codexConfigWritten");
				if (result.status !== "failed") {
					await this.markAgentConfigApplied("codex");
				}
			} else if (await this.installOpencodePlugin({ notify: true })) {
				await this.markAgentConfigApplied("opencode");
			}
		}
	}

	/** Records that `id`'s config files have been set up (`agentConfigApplied`). */
	private async markAgentConfigApplied(id: AgentId): Promise<void> {
		if (this.settings.agentConfigApplied.includes(id)) {
			return;
		}
		this.settings.agentConfigApplied = [...this.settings.agentConfigApplied, id];
		await this.saveSettings();
	}

	/** Shows the notice for a config sync result (a warning wins over "written"). */
	noticeConfigResult(result: { status: string; warning?: string }, writtenKey: MessageKey): void {
		if (result.warning) {
			new Notice(result.warning);
		} else if (result.status === "written") {
			new Notice(t(writtenKey));
		}
	}

	/** Where OpenCode's `tui.json` lives: the XDG_CONFIG_HOME OpenCode runs with (its own
	 * "environment variables" setting, then the login shell's, then the system's), else `~/.config`. */
	opencodeTuiPath(): string {
		const xdg = agentEnvFor(this.settings, this.loginEnvVars).XDG_CONFIG_HOME || process.env.XDG_CONFIG_HOME;
		return defaultOpencodeTuiPath(homedir(), xdg);
	}

	/**
	 * Brings OpenCode's `tui.json` keybinds in line with the submit and editor keys: the editor key
	 * is managed while OpenCode is enabled, the submit pair too when the key isn't Enter, and
	 * everything is restored to the user's own values when OpenCode is disabled
	 * (`syncOpencodeTui`). Returns the result and shows the notices for it; call it wherever
	 * `syncCodexConfig` is called, and when OpenCode is switched on or off.
	 */
	syncOpencodeTui(): OpencodeTuiResult {
		const result = syncOpencodeTui(
			this.opencodeTuiPath(),
			join(RUNTIME_DIR, BACKUP_FILENAME),
			this.settings.submitKey,
			this.settings.editorKey,
			this.settings.agents.opencode.enabled
		);
		if (result.warning) {
			new Notice(result.warning);
		} else if (result.status === "written") {
			new Notice(t("notice.opencodeTuiWritten"));
		} else if (result.status === "restored") {
			new Notice(t("notice.opencodeTuiRestored"));
		}
		return result;
	}

	/**
	 * Reads `keybindings.json`'s `Chat` block and brings the `submitKey` setting in line with
	 * it, without writing to `keybindings.json` itself. Returns `true` if it changed anything
	 * (also called from the settings tab's "match the file" button).
	 */
	async syncSubmitKeyFromKeybindings(): Promise<boolean> {
		const next = reconcileSubmitKey(readChatBindings(this.keybindingsPath()), this.settings.submitKey);
		if (next === this.settings.submitKey) {
			return false;
		}
		this.settings.submitKey = next;
		await this.saveSettings();
		return true;
	}

	/**
	 * Opens a session's tab. Just brings it to front if it's already open. A running Remote Control
	 * session is not resumed here — that would make a second writer — so its claude.ai link opens in
	 * the browser instead, or a Notice explains where it runs (`planRemoteOpen`). An ended one opens
	 * like any ended Claude Code session. An open that is about a local process — one with a daemon
	 * id, an existing tab, or a daemon run (plugin.sock `open` skips this method for the same reason)
	 * — goes to the tab, and the registry (not the row's
	 * `status`, `null` until its first read) says whether the remote process is still alive.
	 */
	openSession(id: string, opts: OpenSessionOptions = {}): Promise<WorkspaceLeaf | null> {
		if (!opts.daemonId && this.sessionTabLeaves(id).length === 0) {
			const remote = planRemoteOpen(this.index.sessions.get(id), this.index.registry.get(id) !== null);
			if (remote) {
				if (remote.kind === "browser") {
					openExternal(remote.url);
				} else {
					new Notice(t("notice.remoteSession"));
				}
				return Promise.resolve(null);
			}
		}
		return this.opener.open(id, opts);
	}

	/**
	 * Forks a Claude Code session into a new conversation (`agent-sessions fork`). The command opens
	 * the fork's tab itself through plugin.sock; when it could not, the new id is opened the usual way.
	 */
	async forkSession(id: string): Promise<void> {
		try {
			const result = await runForkSession(this.agentSessionsPath(), this.vaultPath(), id);
			if (!result.ok || !result.id) {
				new Notice(t("notice.forkFailed", { error: result.error ?? t("common.unknown") }));
				return;
			}
			if (!result.opened) {
				await this.openSession(result.id, { agent: "claude", cwd: result.cwd ?? "" });
			}
			await this.index.rescan();
		} catch (err) {
			new Notice(t("notice.forkFailed", { error: messageOf(err) }));
		}
	}

	/**
	 * Whether Claude Code is in fullscreen layout (`tui: "fullscreen"` in
	 * `~/.claude/settings.json`). When true, the terminal's jump buttons work via Claude's own
	 * scroll keys instead of markers.
	 */
	isFullscreenTui(): boolean {
		return this.fullscreenTui;
	}

	private refreshTuiMode(): void {
		this.fullscreenTui = readFullscreenTui(claudeSettingsPath(homedir(), process.env.CLAUDE_CONFIG_DIR));
	}

	/**
	 * The last-frontmost Markdown view. `null` if it's been closed. If nothing has been in
	 * front yet, falls back to whichever Markdown view is currently active.
	 */
	lastMarkdownView(): MarkdownView | null {
		const alive = (view: MarkdownView | null): view is MarkdownView =>
			!!view && this.app.workspace.getLeavesOfType("markdown").some((leaf) => leaf.view === view);
		if (alive(this.lastMarkdown)) {
			return this.lastMarkdown;
		}
		this.lastMarkdown = this.app.workspace.getActiveViewOfType(MarkdownView);
		return this.lastMarkdown;
	}

	/**
	 * Writes the last-frontmost note to the target terminal as `@path[#Lx-y] `. The target is
	 * the frontmost terminal view, or failing that, the first open terminal tab.
	 */
	insertNoteAt(): void {
		const md = this.lastMarkdownView();
		if (!md || !md.file) {
			new Notice(t("notice.noActiveNote"));
			return;
		}
		const file = md.file;
		const view = this.frontTerminalView();
		if (!view) {
			new Notice(t("notice.noActiveTerminal"));
			return;
		}
		const abs = join(this.vaultPath(), file.path);
		const range = selectionLineRange(md.editor);
		const token = buildAtToken(abs, view.getCwd(), range);
		view.sendCommand(`@${token} `);
		view.focusTerminal();
	}

	/** The frontmost terminal view (whichever tab is visible). Falls back to the first open tab. */
	private frontTerminalView(): TerminalView | undefined {
		const views = this.app.workspace
			.getLeavesOfType(VIEW_TYPE_TERMINAL)
			.map((leaf) => leaf.view)
			.filter((view): view is TerminalView => view instanceof TerminalView);
		return views.find((view) => view.containerEl.isShown()) ?? views[0];
	}

	/**
	 * What reloading the plugin now would interrupt, for whoever is about to do it: whether a
	 * built-in editor pane is open, how long ago a key was last typed into a terminal tab or the
	 * editor pane, and which sessions have an unsent draft in their prompt line.
	 */
	reloadSafety(): ReloadSafety {
		const tabs = this.app.workspace
			.getLeavesOfType(VIEW_TYPE_TERMINAL)
			.map((leaf) => leaf.view)
			.filter((view): view is TerminalView => view instanceof TerminalView)
			.map((view) => {
				const row = this.index.sessions.get(view.sessionId);
				return {
					name: sessionDisplayName({ name: row?.name, label: row?.label, agent: view.sessionAgent, id: view.sessionId }),
					editorOpen: view.isEditorOpen(),
					hasDraft: view.promptHasDraft(),
				};
			});
		return summarizeReloadSafety(tabs, msSinceKey());
	}

	sockPath(): string {
		return defaultSockPath();
	}

	/** The socket `agent-sessions edit` connects to. */
	pluginSockPath(): string {
		return join(RUNTIME_DIR, "plugin.sock");
	}

	/** The `VISUAL` value put into `start`'s `env`: `agent-sessions-code`, next to the program in use. */
	visualPath(): string {
		return join(dirname(this.agentSessionsPath()), process.platform === "win32" ? "agent-sessions-code.cmd" : "agent-sessions-code");
	}

	/** Claude Code's binary as configured or found, `null` if it isn't there (Windows install dialog). */
	async findClaudeBinary(): Promise<string | null> {
		return resolveAgentBinary("claude", this.settings.agents.claude.path, Platform.isMacOS).catch(() => null);
	}

	/** Windows: installs Python or Claude Code with WinGet (per-user). Rejects with WinGet's error. */
	async wingetInstall(pkg: WingetPackage): Promise<void> {
		await wingetInstall(pkg);
		resetLoginEnvCache();
		if (pkg === "claude" && !this.settings.agents.claude.path) {
			// Detection of the freshly installed binary happens on the next lookup; nothing to save.
			this.events.trigger("settings-changed");
		}
	}

	/** The built-in editor's env for `agent`'s process: `VISUAL` (Claude Code, Codex) — and
	 * `EDITOR` too for OpenCode, which reads `$EDITOR` only. Same shim either way. On Windows the
	 * shim is named without spaces (`windowsEditorShimPath`), and OpenCode, which runs the editor
	 * through `cmd.exe` with its temp file unquoted, also gets `TEMP`/`TMP` without spaces;
	 * `launchEnv` is the environment the session starts with. */
	async editorEnv(agent: AgentId, launchEnv: Record<string, string>): Promise<Record<string, string>> {
		const windows = process.platform === "win32";
		const shim = windows ? await windowsEditorShimPath(this.visualPath()) : this.visualPath();
		if (agent !== "opencode") {
			return { VISUAL: shim };
		}
		const vars: Record<string, string> = { VISUAL: shim, EDITOR: shim };
		if (windows) {
			for (const name of ["TEMP", "TMP"]) {
				const value = launchEnv[name];
				if (value?.includes(" ")) {
					vars[name] = await windowsShortPath(value);
				}
			}
		}
		return vars;
	}

	/**
	 * `buildAgentArgv` plus the launch settings: OpenCode set to start through ollama gets
	 * `ollama launch opencode --model <M> -y -- …`; a named Claude session that resumes into Remote
	 * Control (`resumeConnectsRemoteControl`) gets `--remote-control=<name>`. Refuses (a `Notice`, and a thrown error the
	 * caller shows in the tab) when the model is empty — otherwise ollama would open its own
	 * model picker inside the terminal.
	 */
	async launchArgv(agent: AgentId, bin: string, id: string, fresh: boolean): Promise<string[]> {
		const settings = this.settings.agents[agent];
		const start = fresh ? this.launchStarts.get(id) : undefined;
		this.launchStarts.delete(id);
		if (agent === "codex") {
			return buildAgentArgv(agent, bin, id, fresh, undefined, await codexNoDaemon(bin), undefined, start);
		}
		if (agent === "claude") {
			const name = fresh ? this.launchNames.get(id) : undefined;
			this.launchNames.delete(id);
			const row = fresh ? undefined : this.index.sessions.get(id);
			const rcName = row?.name && this.resumeConnectsRemoteControl(row.transcript) ? row.name : undefined;
			return buildAgentArgv(agent, bin, id, fresh, undefined, false, name, start, rcName);
		}
		if (agent !== "opencode" || settings.launchVia !== "ollama") {
			return buildAgentArgv(agent, bin, id, fresh, undefined, false, undefined, start);
		}
		const model = (settings.ollamaModel ?? "").trim();
		if (!model) {
			const message = t("error.ollamaModelMissing");
			new Notice(message);
			throw new Error(message);
		}
		const ollamaBin = await locateProgram("ollama", Platform.isMacOS);
		if (!ollamaBin) {
			throw new BackendError(t("error.agentMissing", { name: "ollama" }));
		}
		return buildAgentArgv(agent, bin, id, fresh, { ollamaBin, model }, false, undefined, start);
	}

	/**
	 * An `edit` request: finds the session's terminal view (replying `no-tab` if there isn't
	 * one), opens the editor pane, and replies with the result. Send/back to prompt reply `ok`;
	 * cancel (the tab closed) replies `cancel`. On send for a prompt edit (`claude-prompt-*`),
	 * waits for Claude to read the file back before sending the submit sequence. If claude's
	 * side disconnects (`onAbort`), closes the editor pane without sending a reply.
	 */
	private handleEdit(req: EditRequest, reply: EditReply): void {
		// `req.session` is the daemon's id for the session, which is not the tab's own id once the
		// tab is linked to its real thread id (Codex/OpenCode).
		const view = this.terminalViews().find((v) =>
			tabOwnsEditSession({ sessionId: v.sessionId, daemonId: v.daemonSessionId }, req.session)
		);
		if (!view) {
			this.coach?.feed({ kind: "editor-result", sessionId: req.session, result: "no-tab" });
			reply(false, "no-tab");
			return;
		}
		let aborted = false;
		req.onAbort = () => {
			aborted = true;
			view.abortEditor();
		};
		void view
			.openEditor(req.file, req.cwd)
			.then((result) => {
				if (aborted) {
					return;
				}
				if (result !== "busy") {
					this.coach?.feed({ kind: "editor-result", sessionId: view.sessionId, result });
				}
				const { ok, error } = editReplyFor(result);
				reply(ok, error);
				if (result === "send" && submitsAfterEdit(req.file, view.sessionAgent)) {
					const change = view.takeEditorSwitch();
					if (change) {
						void this.switchThenSubmit(view, change.commands, change.text);
					} else {
						window.setTimeout(() => view.submitPrompt(), SUBMIT_AFTER_EDIT_MS);
					}
				}
			})
			.catch((err) => {
				console.warn("agent-sessions: couldn't open the editor pane", err);
				if (!aborted) {
					reply(false, "no-tab");
				}
			});
	}

	/**
	 * The `agent-sessions` program in use: the path set in settings if any; otherwise the `~/bin`
	 * link `install.sh` makes, if present; otherwise the copy installed from inside the plugin
	 * (`installBackend`). With none of them, still the `~/bin` path (for error messages).
	 */
	agentSessionsPath(): string {
		if (this.settings.agentSessionsPath) {
			return this.settings.agentSessionsPath;
		}
		if (!existsSync(LINKED_AGENT_SESSIONS) && this.bundled) {
			return launcherPath(this.bundled.dir);
		}
		return LINKED_AGENT_SESSIONS;
	}

	/** Whether the program `agentSessionsPath` names exists — `false` means it still needs installing. */
	backendAvailable(): boolean {
		return existsSync(this.agentSessionsPath());
	}

	/**
	 * Brings an install made from inside the plugin up to the version bundled with this build.
	 * Runs on every load, so updating the plugin updates the program with it. Keeps the Python
	 * it was installed with while that still exists; otherwise leaves it for the user to
	 * reinstall (settings), since picking a different interpreter silently could surprise them.
	 */
	private refreshBundledBackend(): void {
		const info = this.bundled;
		if (!info || info.version === BACKEND_VERSION || !existsSync(info.python)) {
			return;
		}
		try {
			this.bundled = writeBundle(info.dir, BACKEND_FILES, BACKEND_VERSION, info.python);
			// OpenCode's plugin files ship inside the program too; `refreshOpencodeFiles`, which runs
			// right after this on every load, brings them up to it.
			// The skill ships in the program too, so it is written again with the new text (created if
			// it is missing: the skill is part of the program, not an extra).
			void this.installAgentSkills();
		} catch (err) {
			console.warn("agent-sessions: couldn't update the installed program", err);
		}
	}

	/** What an install would use, for the install dialog to show before anything is written. */
	async planBackendInstall(): Promise<{ python: PythonInfo | null; location: InstallDirChoice }> {
		const isMac = Platform.isMacOS;
		const python =
			process.platform === "win32"
				? await findPythonIn(await windowsPythonCandidates(), (bin, args) => runProgram(bin, args, 15000))
				: await findPython(isMac, {
						locate: () => locateProgram("python3", isMac),
						run: (bin, args) => runProgram(bin, args, 15000),
						exists: (path) => existsSync(path),
					});
		const location = chooseInstallDir(installCandidates(homedir(), process.env), this.vaultPath());
		return { python, location };
	}

	/**
	 * Writes the bundled program into `dir`, running under `python`, and — with Claude Code
	 * enabled — points Claude Code's hooks and statusLine at it (`agent-sessions setup`, which
	 * backs `settings.json` up first) and, with OpenCode enabled, installs OpenCode's status
	 * plugin (`setup --opencode`). Then rescans, so the side panel comes to life.
	 */
	async installBackend(python: PythonInfo, dir: string): Promise<void> {
		this.bundled = writeBundle(dir, BACKEND_FILES, BACKEND_VERSION, python.path);
		const launcher = launcherPath(dir);
		if (this.settings.agents.claude.enabled) {
			await runProgram(launcher, ["setup", "--command", hookLauncher(dir, homedir())]);
		}
		if (this.settings.agents.codex.enabled) {
			// The `status_line` default and the keymap in Codex's config.toml come with the install.
			const result = this.syncCodexConfig();
			this.noticeConfigResult(result, "notice.codexConfigWritten");
			if (result.status !== "failed") {
				await this.markAgentConfigApplied("codex");
			}
		}
		if (this.settings.agents.opencode.enabled) {
			// Reports its own outcome (a `Notice`) and never throws: a plugin folder that can't be
			// written must not fail the rest of the install.
			if (await this.installOpencodePlugin({ notify: true, program: launcher })) {
				await this.markAgentConfigApplied("opencode");
			}
			this.syncOpencodeTui();
		}
		await this.installAgentSkills({ notify: true, force: true });
		this.syncVaultState();
		await this.index.rescan();
	}

	/**
	 * Runs `setup` for OpenCode's status plugin file (`mode`: `install` writes or refreshes it,
	 * `update-only` refreshes an existing one and never creates it, `remove` deletes our file and
	 * nothing else) and returns what the program reports (`opencode-plugin: <status>`). `notify`
	 * says what happened in a `Notice`; a failure is always reported that way, never thrown. `null`
	 * when there was nothing to run (no installed program; `install`/`update-only` with OpenCode
	 * disabled) or the run failed.
	 */
	/** Brings OpenCode's status plugin and status line files up to the program's version (when
	 * OpenCode is enabled), then syncs tui.json against the files actually present. */
	private async refreshOpencodeFiles(): Promise<void> {
		if (this.settings.agents.opencode.enabled) {
			await this.installOpencodePlugin({ mode: "update-only" });
		}
		this.syncOpencodeTui();
	}

	async installOpencodePlugin(
		opts: { mode?: OpencodePluginMode; notify?: boolean; program?: string } = {}
	): Promise<OpencodePluginStatus | null> {
		const mode = opts.mode ?? "install";
		const program = opts.program ?? this.agentSessionsPath();
		if ((mode !== "remove" && !this.settings.agents.opencode.enabled) || !existsSync(program)) {
			return null;
		}
		try {
			// The plugin folder is found through XDG_CONFIG_HOME, which must be the one OpenCode runs with.
			const login = await loginEnv(Platform.isMacOS).catch((): Record<string, string> => ({}));
			const env = { ...process.env, ...agentEnvFor(this.settings, login) };
			const status = parseOpencodePluginStatus(await runProgram(program, opencodePluginArgs(mode), undefined, env));
			const key = status ? OPENCODE_PLUGIN_NOTICE[status] : null;
			if (opts.notify && key) {
				new Notice(t(key));
			}
			return status;
		} catch (err) {
			const stderr = (err as { stderr?: string }).stderr?.trim();
			new Notice(t("notice.opencodeSetupFailed", { error: stderr ? stderr.split("\n")[0] : messageOf(err) }));
			return null;
		}
	}

	/**
	 * Runs `setup --skills` for the program `agentSessionsPath` names: writes the skill into the
	 * vault folders the enabled agents read and takes it out of the others, naming that program as
	 * the launcher. Does nothing while the program isn't there (nothing is written into the vault
	 * without it) and, unless `force`, while the last write was made for the same program version,
	 * launcher and agents (`skillsStamp`). Returns what the program reports
	 * (`agent-skills: <status>`); `null` when nothing was run or the run failed — a failure is
	 * reported in a `Notice`, never thrown, and leaves the stamp alone so the next load tries again.
	 * `notify` says what happened in a `Notice`. Runs one at a time.
	 */
	async installAgentSkills(opts: { notify?: boolean; force?: boolean } = {}): Promise<AgentSkillsStatus | null> {
		const previous = this.skillsRun;
		const run = (async () => {
			await previous;
			return this.runAgentSkills(opts);
		})();
		this.skillsRun = run.then(
			() => undefined,
			() => undefined
		);
		return run;
	}

	private skillsRun: Promise<void> = Promise.resolve();

	private async runAgentSkills(opts: { notify?: boolean; force?: boolean }): Promise<AgentSkillsStatus | null> {
		try {
			const result = await syncAgentSkills({
				program: this.agentSessionsPath(),
				exists: existsSync,
				run: (program, args) => runProgram(program, args),
				version: BACKEND_VERSION,
				home: homedir(),
				vault: this.vaultPath(),
				agents: AGENT_IDS.filter((id) => this.settings.agents[id].enabled),
				savedStamp: this.settings.agentSkillsStamp,
				force: opts.force,
			});
			if (!result.ran) {
				return null;
			}
			this.settings.agentSkillsStamp = result.stamp;
			await this.saveSettings();
			const key = result.status ? AGENT_SKILLS_NOTICE[result.status] : null;
			if (opts.notify && key) {
				new Notice(t(key));
			}
			return result.status;
		} catch (err) {
			const stderr = (err as { stderr?: string }).stderr?.trim();
			new Notice(t("notice.agentSkillsFailed", { error: stderr ? stderr.split("\n")[0] : messageOf(err) }));
			return null;
		}
	}

	/**
	 * Undoes `installBackend`: stops the daemon (ending any running session), removes its
	 * Claude Code hooks/statusLine, the Codex config lines, OpenCode's status plugin and
	 * its tui.json keybinds it manages (`setup --remove`), then deletes the files.
	 */
	async uninstallBackend(): Promise<void> {
		const info = this.bundled;
		if (!info) {
			return;
		}
		const launcher = launcherPath(info.dir);
		await runProgram(launcher, ["daemon", "--stop"]).catch(() => undefined);
		await runProgram(launcher, ["setup", "--remove", "--vault", this.vaultPath()]).catch((err) => {
			console.warn("agent-sessions: setup --remove failed", err);
		});
		removeBundle(info.dir);
		this.bundled = null;
		this.settings.agentSkillsStamp = "";
		await this.saveSettings();
		await this.index.rescan();
	}

	/**
	 * Switches an agent on or off, with everything that follows from it (the settings tab and the
	 * welcome guide both call this). Returns `false` when refused: at least one agent stays enabled.
	 */
	async setAgentEnabled(id: AgentId, value: boolean): Promise<boolean> {
		const others = AGENT_IDS.filter((other) => other !== id);
		if (!value && others.every((other) => !this.settings.agents[other].enabled)) {
			new Notice(t("notice.needsOneAgentEnabled"));
			return false;
		}
		this.settings.agents[id].enabled = value;
		await this.saveSettings();
		// Codex's config.toml follows the switch — the key lines and the
		// status_line default when it's enabled, the key lines taken away
		// again when it's disabled.
		if (id === "codex") {
			const result = this.syncCodexConfig();
			this.noticeConfigResult(result, "notice.codexConfigWritten");
			if (value && result.status !== "failed") {
				await this.markAgentConfigApplied("codex");
			}
		}
		// OpenCode's status comes from a plugin file the program installs into
		// OpenCode's own config folder — put it there right when it's enabled,
		// and take it away again when it's disabled (it would keep writing status
		// files for an agent nobody is tracking).
		if (id === "opencode") {
			// Its tui.json keybinds and status line entry follow the same switch, once the
			// files are in place (or gone).
			void this.installOpencodePlugin({ mode: value ? "install" : "remove", notify: true }).then(async (status) => {
				if (value && status) {
					await this.markAgentConfigApplied("opencode");
				}
				this.syncOpencodeTui();
			});
		}
		// The skill follows the enabled agents (a disabled agent's copy goes).
		void this.installAgentSkills({ notify: true });
		return true;
	}

	/** Writes a submit key to `keybindings.json` and the other agents' configs, and saves it. */
	private commitSubmitKey(next: SubmitKey): void {
		const result = applySubmitKey(this.keybindingsPath(), next);
		this.settings.submitKey = next;
		void this.saveSettings();
		if (result.warning) {
			new Notice(result.warning);
		} else if (result.status === "written") {
			new Notice(t("notice.keybindingsWritten"));
		} else if (result.status === "unchanged") {
			new Notice(t("notice.keybindingsUnchanged"));
		}
		// keeps Codex's own config.toml in step with the same setting.
		this.noticeConfigResult(this.syncCodexConfig(), "notice.codexConfigWritten");
		// The same for OpenCode's tui.json (restores it when the key goes back to Enter).
		this.syncOpencodeTui();
	}

	/**
	 * Changes the submit key the way the settings tab does: anything but Enter asks for
	 * confirmation first (it writes the agents' config files). `onApplied` runs once it is written;
	 * returns whether the change was applied right away (so a caller can revert its control while
	 * the confirmation is open).
	 */
	requestSubmitKey(next: SubmitKey, onApplied: () => void): boolean {
		if (next === this.settings.submitKey) {
			return false;
		}
		if (next === "enter") {
			this.commitSubmitKey(next);
			onApplied();
			return true;
		}
		const agents = this.settings.agents;
		const message =
			(agents.codex.enabled ? t("confirm.writeKeybindings.messageWithCodex") : t("confirm.writeKeybindings.message")) +
			(agents.opencode.enabled ? t("confirm.writeKeybindings.opencodeNote") : "");
		new ConfirmModal(this.app, message, t("action.write"), () => {
			this.commitSubmitKey(next);
			onApplied();
		}).open();
		return false;
	}

	/**
	 * Opens the welcome guide. `"restart"` runs it from the language step; `"continue"` picks up the
	 * saved run (a session it was watching that has since gone puts its steps back); `"update"` runs
	 * what an update brought, leaving an unfinished earlier run alone for its "Continue" button.
	 */
	openOnboarding(how: "restart" | "continue" | "update" = "restart"): void {
		// The guide lives in the main window only; a command run from a popout does nothing there.
		if (activeWindow !== window) {
			return;
		}
		this.showOnboarding(how);
	}

	/** Opens the dialog in the main window (the plugin's own `document`), whichever window is active.
	 * Returns whether it is on screen. */
	private showOnboarding(how: "restart" | "continue" | "update"): boolean {
		const saved = this.settings.onboardingProgress;
		const backendInstalled = this.backendAvailable();
		let progress: OnboardingProgress;
		let persist = true;
		let hasEarlierRun = false;
		if (how === "continue" && canContinue(saved)) {
			// Only steps still waiting on the guide's session can need redoing; a run whose session
			// steps are all through has nothing to put back.
			const waiting = SESSION_STEPS.some((step) => saved.steps.includes(step) && stepState(saved, step) === "pending");
			progress = waiting ? resumeProgress(saved, (id) => this.index.sessions.has(id)) : saved;
		} else if (how === "update") {
			progress = startProgress("update", { backendInstalled, whatsNew: true });
			hasEarlierRun = canContinue(saved);
			persist = !hasEarlierRun;
		} else {
			progress = startProgress("first", { backendInstalled, whatsNew: false });
		}
		if (progress.steps.length === 0) {
			return false;
		}
		if (persist) {
			// Opening the guide re-arms the resume notice for the next time it is left unfinished.
			const { resumeNoticed: _noticed, ...open } = progress;
			progress = open;
			void this.saveOnboardingProgress(progress);
		}
		const whatsNew: readonly WhatsNewItem[] = this.whatsNewItems;
		// One guide at a time: an open one is closed first rather than stacked under the new one.
		this.onboardingModal?.close();
		const modal = new OnboardingModal(this.app, this, { progress, persist, hasEarlierRun, whatsNew });
		this.onboardingModal = modal;
		modal.open();
		return true;
	}

	/** The agent the guide's session runs (see `guideAgent`). */
	onboardingAgent(): AgentId {
		const agents = this.settings.agents;
		return guideAgent(
			this.settings.lastNewSessionAgent,
			{ claude: agents.claude.enabled, codex: agents.codex.enabled, opencode: agents.opencode.enabled }
		);
	}

	/** What the what's-new step lists: the entries since the version last shown, found at startup. A
	 * run opened some other way (or picked up after a restart) lists the current version's entries. */
	private whatsNewItems: readonly WhatsNewItem[] = [];

	/** Saves the guide's progress (`null` clears it) without redrawing the views, since nothing else
	 * shows it. Also what the coach window calls as steps get done. */
	async saveOnboardingProgress(progress: OnboardingProgress | null): Promise<void> {
		this.settings.onboardingProgress = progress;
		await this.saveData(this.settings);
	}

	/** Decides at startup what the guide does: opens from the top on first install, runs the update
	 * flow when a new version has something to show, or offers (in a notice, never a dialog) to pick
	 * up an unfinished run. The version is recorded once that is on screen, so each version asks once. */
	private maybeShowOnboarding(): void {
		const version = this.manifest.version;
		const s = this.settings;
		const start = shouldOpenOnStartup(s.onboardingShownVersion, version, s.onboardingOnUpdate, s.onboardingProgress);
		if (start === null) {
			// Nothing to show; the version is still recorded so an update with nothing new stays quiet.
			if (s.onboardingShownVersion !== version) {
				s.onboardingShownVersion = version;
				void this.saveSettings();
			}
			return;
		}
		this.whatsNewItems = whatsNewSince(s.onboardingShownVersion, version);
		if (this.whatsNewItems.length === 0) {
			this.whatsNewItems = WHATS_NEW[version] ?? [];
		}
		// Only once the dialog or notice is on screen is the version recorded, so a guide that could not
		// open (the main window was in the background) is offered again.
		this.whenMainWindowFocused(() => {
			let shown = false;
			if (start === "first") {
				shown = this.showOnboarding("restart");
			} else if (start === "update") {
				shown = this.showOnboarding("update");
			} else {
				const pending = this.settings.onboardingProgress;
				if (pending) {
					void this.saveOnboardingProgress({ ...pending, resumeNoticed: true });
				}
				const notice = new Notice("", 15000);
				notice.messageEl.createSpan({ text: t("notice.onboardingResume") + " " });
				notice.messageEl.createEl("a", { text: t("action.continueGuide"), href: "#" }).addEventListener("click", (event) => {
					event.preventDefault();
					notice.hide();
					this.openOnboarding("continue");
				});
				shown = true;
			}
			if (shown) {
				s.onboardingShownVersion = version;
				void this.saveSettings();
			}
		});
	}

	/** Runs `run` now if the main window has focus, else the next time it gets it: a dialog opened while
	 * another window (or none) is active could attach to the wrong document. */
	private whenMainWindowFocused(run: () => void): void {
		if (activeWindow === window) {
			run();
			return;
		}
		const onFocus = (): void => {
			window.removeEventListener("focus", onFocus);
			run();
		};
		window.addEventListener("focus", onFocus);
		this.register(() => window.removeEventListener("focus", onFocus));
	}

	/** Opens the install dialog (side panel's empty state, settings); `onDone` runs after a successful install. */
	openInstallBackend(onDone?: () => void, onClosed?: () => void, titleKey: MessageKey = "action.installBackend"): void {
		new InstallBackendModal(this.app, this, onDone, onClosed, titleKey).open();
	}

	vaultPath(): string {
		return (this.app.vault.adapter as FileSystemAdapter).getBasePath();
	}

	/** Opens this plugin's settings tab. `app.setting` isn't in the public types. */
	openSettings(): void {
		const setting = (this.app as unknown as { setting?: { open(): void; openTabById(id: string): void } }).setting;
		setting?.open();
		setting?.openTabById(this.manifest.id);
	}

	storePath(): string {
		return join(this.vaultPath(), ".agents", "sessions", "sessions.json");
	}

	/** Opens the manager tab (creates it in the main area if it doesn't exist, otherwise brings it to front). */
	async openManagerTab(): Promise<WorkspaceLeaf> {
		const { workspace } = this.app;
		const existing = workspace.getLeavesOfType(VIEW_TYPE_MANAGER)[0];
		if (existing) {
			await workspace.revealLeaf(existing);
			return existing;
		}
		const leaf = workspace.getLeaf("tab");
		await leaf.setViewState({ type: VIEW_TYPE_MANAGER, active: true });
		await workspace.revealLeaf(leaf);
		return leaf;
	}

	/** Opens the activity calendar tab (brings the existing one to front). */
	async openActivityTab(): Promise<WorkspaceLeaf> {
		const { workspace } = this.app;
		const existing = workspace.getLeavesOfType(VIEW_TYPE_ACTIVITY)[0];
		if (existing) {
			await workspace.revealLeaf(existing);
			return existing;
		}
		const leaf = workspace.getLeaf("tab");
		await leaf.setViewState({ type: VIEW_TYPE_ACTIVITY, active: true });
		await workspace.revealLeaf(leaf);
		return leaf;
	}

	async openSidePanel(): Promise<void> {
		const { workspace } = this.app;
		const existing = workspace.getLeavesOfType(VIEW_TYPE_SIDE)[0];
		if (existing) {
			await workspace.revealLeaf(existing);
			return;
		}
		const leaf = workspace.getRightLeaf(false);
		if (!leaf) {
			return;
		}
		await leaf.setViewState({ type: VIEW_TYPE_SIDE, active: true });
		await workspace.revealLeaf(leaf);
	}

	// ---- Session actions. `updateStore`'s `StoreLockError` is turned into a `Notice` here. --------

	/**
	 * New session: creates a uuid, records it in `sessions.json`, then opens the tab. A name given
	 * here reaches the session the way its agent takes one (`createNameRoute`).
	 *
	 * Returns the new session's id (`undefined` when the store couldn't be written), which the
	 * welcome guide keeps to watch the session.
	 *
	 * `agent` defaults to the last one used (`settings.lastNewSessionAgent`, what the new-session
	 * dialog remembers) and is saved back as the new "last used" value. Claude's `--session-id`
	 * lets the caller assign `id` as the session's own persistent id, so a `sessions.json` entry
	 * under it is meaningful from the very first scan. Codex and OpenCode have no equivalent
	 * (`buildAgentArgv`) — the real thread id is only known once the agent itself creates its
	 * transcript/session — so a fresh Codex or OpenCode session instead runs under `id` as a
	 * *daemon-only* placeholder at first (the tab's own `TerminalView.daemonId` tracks it) while
	 * `resolveAgentSession` polls `json resolve <agent>` in
	 * the background to learn the real thread id; once found, the tab's own `id` is swapped to it
	 * (`TerminalView.relinkId`) and `sessions.json` links the two (design.md §3.3). A Claude name
	 * goes on the command line (`--name`, `launchArgv`), so a Remote Control session started with it
	 * carries the same title from the start, and is sent as `/rename` once the session is idle,
	 * which writes it to the transcript before the first message does; `index.waitForName` then
	 * waits for `Row.name` to reflect it. A Codex or OpenCode name is kept in memory
	 * (`pendingNames`, shown in the tab title and the side panel at once) and written to
	 * `sessions.json` when `linkAgentSession` learns the real id. Codex also gets it as `/rename`
	 * typed into its composer as soon as that is on screen and empty (`nameNewCodexSession`) — Codex
	 * names its thread before the first message, and holds input typed before the thread has started
	 * until it has — and once the tab is linked, `confirmCodexName` sends it again if Codex's own
	 * title didn't take it. A Codex session started with its first message is named only by
	 * `confirmCodexName`, after that turn (`createNameRoute`'s `afterTurn`).
	 */
	newSession(
		name?: string,
		agent: AgentId = this.settings.lastNewSessionAgent,
		opts: NewSessionOptions = {}
	): string | undefined {
		if (rememberAgent(this.settings, agent, opts)) {
			void this.saveSettings();
		}
		name = name === undefined ? undefined : oneLineName(name);
		const id = crypto.randomUUID();
		// OpenCode on Windows can't start with a long first message on its command line: it is
		// typed in once the TUI is ready instead (`typeFirstMessage`).
		const typed = typesFirstMessage(agent, opts.prompt) ? opts.prompt : undefined;
		const start = launchStart(typed ? { ...opts, prompt: undefined } : opts);
		if (start) {
			this.launchStarts.set(id, start);
		}
		const cwd = this.vaultPath();
		if (agent === "claude") {
			try {
				updateStore(this.storePath(), (store) => {
					store.sessions[id] = { agent, cwd };
				});
			} catch (err) {
				this.notifyLockError(err);
				return undefined;
			}
			this.index.refreshStore();
			if (name) {
				this.launchNames.set(id, name);
			}
		}
		if (name) {
			// The tab title and the side panel show the name until the session's own takes over.
			this.pendingNames.set(id, name);
		}
		const opened = this.openSession(id, { agent, cwd, fresh: true });
		if (agent !== "claude") {
			this.trackNewAgentSession(agent, id, cwd);
		}
		if (typed) {
			void opened.then(() => this.typeFirstMessage(id, typed));
		}
		if (!name) {
			return id;
		}
		const route = createNameRoute(agent, Boolean(opts.prompt));
		if (route === "pending") {
			// OpenCode has no `/rename`: the name waits here until the session has its real id.
			return id;
		}
		if (route === "afterTurn") {
			// `confirmCodexName` sends it once the tab is linked and the first turn has ended.
			this.codexCreateNames.set(id, name);
			this.codexNamesAfterTurn.add(id);
			return id;
		}
		if (route === "composer") {
			this.codexCreateNames.set(id, name);
			void opened
				.then(() => this.nameNewCodexSession(id, name))
				.catch((err) => {
					new Notice(t("notice.renameFailed", { error: messageOf(err) }));
				});
			return id;
		}
		// Claude Code writes a `--name` to the transcript only with the first message; the same
		// name sent as `/rename` once it is idle writes it at once, so the row shows it. A session
		// started with its first message already has one (and may be waiting on a plan approval,
		// where typed text would be read as a choice), so it gets no `/rename`.
		if (start?.prompt) {
			return id;
		}
		void opened
			.then(async () => {
				if (!(await this.index.registry.waitFor(id, "idle", WAIT_IDLE_MS))) {
					return;
				}
				await this.sendCommand(id, renameCommand(name));
				void this.index.waitForName(id, name);
			})
			.catch((err) => {
				new Notice(t("notice.renameFailed", { error: messageOf(err) }));
			});
		return id;
	}

	/** Types a new OpenCode tab's first message once its TUI is ready (`opencodeReady`, at most
	 * `WAIT_FIRST_MESSAGE_MS`), pasted and submitted like a command. When it never gets ready, the
	 * message goes to the clipboard and a notice says so. */
	private async typeFirstMessage(id: string, text: string): Promise<void> {
		const deadline = Date.now() + WAIT_FIRST_MESSAGE_MS;
		for (;;) {
			const view = this.findTerminalView(id);
			if (!view) {
				return;
			}
			if (view.isAttached() && opencodeReady(view.screenText())) {
				break;
			}
			if (Date.now() > deadline) {
				void navigator.clipboard.writeText(text).catch(() => undefined);
				new Notice(t("notice.firstMessageCopied"));
				return;
			}
			await sleep(DRAFT_POLL_MS * 4);
		}
		try {
			await this.sendCommand(id, text);
		} catch (err) {
			void navigator.clipboard.writeText(text).catch(() => undefined);
			new Notice(t("notice.firstMessageCopied"));
			console.warn("agent-sessions: first message", err);
		}
	}

	/**
	 * Types `/rename <name>` into a new Codex tab still under `placeholderId`, once its composer is
	 * on screen and empty (`TerminalView.promptHasDraft() === false` — a `/rename` pasted into a
	 * draft would join it). Codex names its thread before the first message, and holds input typed
	 * before the thread has started until it has, so this is the earliest it can be sent. It goes
	 * through `typeHeldLine`, so the user's keys wait until the line is submitted. Gives up
	 * quietly when the tab closes, is linked first, or the composer stays busy past
	 * `WAIT_CODEX_COMPOSER_MS`; `confirmCodexName` still checks the name once the tab is linked.
	 */
	private async nameNewCodexSession(placeholderId: string, name: string): Promise<void> {
		const view = this.findTerminalView(placeholderId);
		if (!view) {
			return;
		}
		const deadline = Date.now() + WAIT_CODEX_COMPOSER_MS;
		for (;;) {
			if (view.sessionId !== placeholderId || this.codexCreateNames.get(placeholderId) !== name || !this.findTerminalView(placeholderId)) {
				return;
			}
			if (view.isAttached() && view.promptHasDraft() === false) {
				break;
			}
			if (Date.now() >= deadline) {
				return;
			}
			await sleep(CODEX_COMPOSER_POLL_MS);
		}
		await this.typeHeldLine(view, renameCommand(name));
	}

	/** `typeLine` with the user's input held back meanwhile (`TerminalView.holdInput`): keys typed
	 * into the composer before the line's submit lands would join the line (a `/rename` would take
	 * them into the name). Other commands for the tab wait as well (`sendViaView`). */
	private async typeHeldLine(view: TerminalView, line: string): Promise<void> {
		await view.inputFree();
		const release = view.holdInput();
		try {
			await this.typeLine(view, line);
		} finally {
			release();
		}
	}

	/**
	 * Types `line` into a Codex tab's empty composer and makes sure it, and only it, is submitted.
	 * Codex on Windows, while it starts up, can take part of a paste or drop the submit key after
	 * it: a partial line submitted picks whatever its slash popup shows first (`/model`), and a
	 * line left in the composer takes the next thing typed into it. So the submit key goes only once
	 * the composer shows exactly the line (`lineState`); a line that doesn't show in full within
	 * `LINE_ECHO_MS` is erased and pasted again, up to `LINE_ATTEMPTS` times. After the submit key,
	 * while the composer still holds the line, the key goes again at most once every
	 * `LINE_RESUBMIT_MS`, until the composer is empty or `LINE_SUBMIT_WAIT_MS` has passed.
	 */
	private async typeLine(view: TerminalView, line: string): Promise<void> {
		const send = (text: string) => view.sendBytes(Buffer.from(text, "utf8"));
		let shown = false;
		for (let attempt = 0; attempt < LINE_ATTEMPTS && !shown; attempt++) {
			if (!(await this.waitDraft(view, (draft) => draft === "", LINE_ECHO_MS))) {
				return;
			}
			// A bare command needs a trailing space to close Codex's popup (`commandChunks`).
			send(PASTE_BEGIN + pasteSafe(line.includes(" ") ? line : line + " ") + PASTE_END);
			shown = await this.waitDraft(view, (draft) => lineState(draft, line) === "resubmit", LINE_ECHO_MS);
			if (!shown) {
				const draft = view.promptDraft();
				if (draft) {
					send("\x7f".repeat(Math.max(draft.length, line.length) + 4));
				}
				await this.waitDraft(view, (d) => d === "", LINE_ECHO_MS);
			}
		}
		if (!shown) {
			return;
		}
		const submit = submitSequence(this.settings, "codex");
		send(submit);
		let submitted = Date.now();
		const start = submitted;
		while (Date.now() - start < LINE_SUBMIT_WAIT_MS && view.isAttached()) {
			await sleep(LINE_SUBMIT_POLL_MS);
			const state = lineState(view.promptDraft(), line);
			if (state === "done" || state === "other") {
				return;
			}
			if (state === "resubmit" && Date.now() - submitted >= LINE_RESUBMIT_MS) {
				send(submit);
				submitted = Date.now();
			}
		}
	}

	/** Polls the tab's composer (`promptDraft`) until `test` holds (`true`) or `ms` has passed (`false`). */
	private async waitDraft(view: TerminalView, test: (draft: string | null) => boolean, ms: number): Promise<boolean> {
		const deadline = Date.now() + ms;
		for (;;) {
			if (test(view.promptDraft())) {
				return true;
			}
			if (Date.now() >= deadline || !view.isAttached()) {
				return false;
			}
			await sleep(LINE_SUBMIT_POLL_MS);
		}
	}

	/**
	 * Once a new Codex tab named at creation is linked to its real id (`resolveAgentSession`):
	 * waits for its row to show the name, and when Codex's own title didn't take it (the `/rename`
	 * at start was never sent, or this Codex version dropped it) sends `/rename` once more after
	 * its turn has ended and its composer is empty. A session started with its first message gets
	 * its only `/rename` here, once that turn has ended (`codexNamesAfterTurn`). Does nothing when
	 * the session was renamed again in the meantime (`renameSession` drops the entry).
	 */
	private async confirmCodexName(placeholderId: string, id: string): Promise<void> {
		const name = this.codexCreateNames.get(placeholderId);
		const afterTurn = this.codexNamesAfterTurn.delete(placeholderId);
		if (name === undefined) {
			return;
		}
		// From here on keyed by the real id, which a Rename now goes through.
		this.codexCreateNames.delete(placeholderId);
		this.codexCreateNames.set(id, name);
		// Codex's own title, not the name `sessions.json` shows in its place (`Row.nameStored`).
		const named = (): boolean => {
			const row = this.index.sessions.get(id);
			return row?.name === name && !row.nameStored;
		};
		try {
			const nameDeadline = Date.now() + CODEX_NAME_WAIT_MS;
			while (!named() && Date.now() < nameDeadline) {
				await sleep(CODEX_NAME_POLL_MS);
				await this.index.rescan([id]);
			}
			if (named()) {
				return;
			}
			const renamed = (): boolean => this.codexCreateNames.get(id) !== name;
			if (!(await this.waitCodexSettled(id, afterTurn ? WAIT_CODEX_FIRST_TURN_MS : WAIT_CODEX_COMPOSER_MS, renamed))) {
				return;
			}
			await this.index.rescan([id]);
			if (this.codexCreateNames.get(id) !== name || named()) {
				return;
			}
			const view = this.findTerminalView(id);
			if (view?.isAttached()) {
				await this.typeHeldLine(view, renameCommand(name));
			} else {
				await this.sendCommand(id, renameCommand(name));
			}
			void this.index.waitForName(id, name);
		} catch (err) {
			new Notice(t("notice.renameFailed", { error: messageOf(err) }));
		} finally {
			if (this.codexCreateNames.get(id) === name) {
				this.codexCreateNames.delete(id);
			}
		}
	}

	/**
	 * Waits until the Codex tab of `id` has ended its turn and its composer is empty. Codex reports
	 * no status of its own to the registry; its tab does (the title's spinner, `titleStatus`).
	 * `false` when that takes longer than `timeoutMs` or `cancelled` turns true; `true` at once
	 * without a tab.
	 */
	private async waitCodexSettled(
		id: string,
		timeoutMs = WAIT_CODEX_COMPOSER_MS,
		cancelled: () => boolean = () => false
	): Promise<boolean> {
		const view = this.findTerminalView(id);
		if (!view) {
			return true;
		}
		const settled = (): boolean => {
			const status = this.terminalStatuses.get(id);
			return status !== "working" && status !== "asking" && status !== "connecting" && view.promptHasDraft() === false;
		};
		const deadline = Date.now() + timeoutMs;
		while (!settled() && Date.now() < deadline) {
			if (cancelled()) {
				return false;
			}
			await sleep(CODEX_COMPOSER_POLL_MS);
		}
		return settled();
	}

	/**
	 * Remote Control keeps the title a session had when Claude Code created it: a resumed session
	 * reconnects to the same Remote Control session, and a rename made
	 * while it was not connected (a headless rename, Remote Control off or still connecting) stays
	 * behind there. Once the Claude session resumed at `launchedAt` reports Remote Control
	 * connected and idle, this sends `/rename` with its current name — the one way Claude Code
	 * pushes a title to a connected session (also the fallback when the launch's
	 * `--remote-control=<name>` did not set it). Nothing happens for a session without a name or
	 * without Remote Control.
	 */
	async syncRemoteControlTitle(id: string, launchedAt: number): Promise<void> {
		const connected = await this.index.registry.waitUntil(
			id,
			(e) => e.rc && e.status === "idle" && (e.startedAt === undefined || e.startedAt >= launchedAt - CLOCK_SLACK_MS),
			WAIT_RC_CONNECT_MS
		);
		const name = this.index.sessions.get(id)?.name;
		if (!connected || !name) {
			return;
		}
		try {
			await this.sendCommand(id, renameCommand(name));
		} catch (err) {
			console.warn("agent-sessions: Remote Control title", err);
		}
	}

	/** Starts finding the real id of a new Codex/OpenCode session that runs under `placeholderId`
	 * (`newSession`, and a tab's "Start fresh"). */
	trackNewAgentSession(agent: AgentId, placeholderId: string, cwd: string, since?: number): void {
		if (this.unresolvedIds.has(placeholderId)) {
			return;
		}
		this.unresolvedIds.add(placeholderId);
		void this.resolveAgentSession(agent, placeholderId, cwd, since);
	}

	/**
	 * Called with the daemon's session list on every live refresh: a running Codex/OpenCode session
	 * that no `sessions.json` entry links and no resolver is looking for (`orphanDaemonSessions` — one
	 * started by `agent-sessions new`, which cannot learn the real id at launch) gets the same
	 * resolve-and-link flow as a tab of the plugin's own, for as long as it runs. A name `new` left in
	 * `pendingRenames` under the daemon id is picked up by `linkAgentSession`.
	 */
	private adoptOrphanSessions(sessions: DaemonSession[]): void {
		if (!this.backendAvailable() || sessions.length === 0) {
			return;
		}
		let stored: Store;
		try {
			stored = loadStore(this.storePath());
		} catch {
			return;
		}
		const linkedDaemonIds = new Set<string>();
		for (const entry of Object.values(stored.sessions)) {
			if (entry.daemon) {
				linkedDaemonIds.add(entry.daemon);
			}
		}
		const sessionIds = new Set<string>([...Object.keys(stored.sessions), ...this.index.sessions.keys()]);
		for (const s of orphanDaemonSessions(sessions, { linkedDaemonIds, sessionIds, resolving: this.unresolvedIds })) {
			this.trackNewAgentSession(asAgentId(s.agent), s.id, s.cwd, s.startedAt ?? undefined);
		}
	}

	/**
	 * For a freshly-started Codex/OpenCode session (`newSession`, no caller-assignable id — see
	 * `buildAgentArgv`): finds the daemon-tracked `placeholderId` session's own pid, then polls
	 * `json resolve <agent>` (`backend.ts`'s `resolve`) until it learns the real thread id. Codex
	 * doesn't create its rollout file until the first turn completes (OpenCode's session row only
	 * counts once it has a user message), which can be well after the
	 * tab opens — this keeps retrying for as long as the tab stays open (checked each iteration via
	 * `findTerminalView`), rather than giving up after a fixed window, so a tab left idle for a
	 * while before its first message still gets linked once one is sent. Once found: links
	 * `sessions.json` (`linkAgentSession` — design.md §3.3), rescans so the row appears under that
	 * id, and swaps every open tab for `placeholderId` (normally one, but a split can make several)
	 * over to it (`TerminalView.relinkId`) so `id` is the real id everywhere from then on — row
	 * matching, `sendCommand` route ①, and the saved workspace layout.
	 */
	private async resolveAgentSession(agent: AgentId, placeholderId: string, cwd: string, startedAt?: number): Promise<void> {
		try {
			const since = startedAt ?? Date.now() / 1000;
			let client: DaemonClient;
			try {
				client = await ensureDaemon(this.sockPath(), this.agentSessionsPath());
			} catch {
				return;
			}
			try {
				await client.hello("plugin");
				let pid: number | null = null;
				// Wanted while a tab of it is open, or its daemon session runs (one nobody has open — from
				// `agent-sessions new` — has no tab). An unanswered `list` doesn't end the wait.
				const wanted = async (): Promise<DaemonSession | "unknown" | null> => {
					const list = await client.list().catch(() => null);
					if (!list) {
						return this.findTerminalView(placeholderId) ? "unknown" : null;
					}
					const found = ((list.sessions as DaemonSession[] | undefined) ?? []).find((s) => s.id === placeholderId);
					return found && found.exited === null ? found : this.findTerminalView(placeholderId) ? "unknown" : null;
				};
				for (let i = 0; i < RESOLVE_PID_ATTEMPTS && pid === null; i++) {
					const state = await wanted();
					if (state === null) {
						return;
					}
					pid = state === "unknown" ? null : state.pid ?? null;
					if (pid === null) {
						await sleep(RESOLVE_POLL_MS);
					}
				}
				if (pid === null) {
					return;
				}
				while (pid !== null && (await wanted()) !== null) {
					const { thread } = await resolve(this.agentSessionsPath(), this.vaultPath(), agent, pid, since, cwd).catch(
						() => ({ thread: null, transcript: null })
					);
					if (thread) {
						this.linkAgentSession(agent, thread, cwd, placeholderId);
						this.agentLinkedAt.set(thread, Date.now());
						this.relinkTerminalViews(placeholderId, thread);
						void this.confirmCodexName(placeholderId, thread);
						return;
					}
					await sleep(RESOLVE_POLL_MS);
				}
			} finally {
				client.close();
			}
		} finally {
			this.unresolvedIds.delete(placeholderId);
		}
	}

	/**
	 * Writes/overwrites `sessions.json`'s daemon link for a Codex/OpenCode session (`sessions[id] =
	 * {agent, cwd, daemon: daemonId}` — design.md §3.3) and rescans so the row picks it up. Called
	 * both by `resolveAgentSession` (the first link, keyed by the real thread id it just learned) and by
	 * `TerminalView.startSession`'s resume-after-daemon-restart relaunch (re-linking the same
	 * thread id to a brand-new `daemonId` — the daemon has no rename op, so the old one just stops
	 * being referenced once a new PTY exists under a different id).
	 */
	linkAgentSession(agent: AgentId, id: string, cwd: string, daemonId: string): void {
		try {
			updateStore(this.storePath(), (store) => {
				// Keeps a name the user already gave (OpenCode stores it here — see `renameSession`),
				// or the one given while the session was still under its placeholder id.
				// A session started by `agent-sessions new` has its name in `pendingRenames[daemonId]`.
				// A Claude session that restarted itself had its entry under the id the tab started with
				// (`newSession`): that entry's name moves over and the entry goes, and an earlier id of
				// the same process stops claiming the daemon session.
				const name =
					this.pendingNames.get(daemonId) ?? store.pendingRenames[daemonId] ?? store.sessions[id]?.name ?? store.sessions[daemonId]?.name;
				delete store.pendingRenames[daemonId];
				if (daemonId !== id) {
					delete store.sessions[daemonId];
					for (const entry of Object.values(store.sessions)) {
						if (entry.daemon === daemonId) {
							delete entry.daemon;
						}
					}
				}
				store.sessions[id] = { agent, cwd, daemon: daemonId, ...(name ? { name } : {}) };
			});
			this.index.refreshStore();
			// The tab is about to be keyed by the real id; until its row exists (a session is listed
			// once it has a user message) the title still shows the name.
			const pending = this.pendingNames.get(daemonId);
			if (pending !== undefined) {
				this.pendingNames.delete(daemonId);
				this.pendingNames.set(id, pending);
			}
			void this.index.rescan();
		} catch (err) {
			this.notifyLockError(err);
		}
	}

	/**
	 * Claude Code that restarted itself under a new session id (`sessions/successor.ts`): a tab
	 * whose session runs but whose id the ledger never shows is matched with the unowned ledger entry
	 * that continues it, preferably by the entry's parent pid being the tab's daemon child. The link is
	 * the one a Codex thread gets (`linkAgentSession`: `sessions[realId].daemon = the tab's daemon id`)
	 * and the tab is swapped over to the real id (`TerminalView.relinkId`), so status, rename,
	 * analytics and the row all follow the real id from then on. An in-flight caller still holding the
	 * old id is redirected by `registry.setAlias`.
	 */
	private async linkSuccessors(): Promise<void> {
		if (this.linkingSuccessors || !this.backendAvailable()) {
			return;
		}
		const registry = this.index.registry;
		const running = new Map(this.daemonSessions.filter((s) => s.exited === null).map((s) => [s.id, s]));
		const views = new Map<string, TerminalView>();
		const tabs: SuccessorTab[] = [];
		for (const view of this.terminalViews()) {
			// A linked tab's daemon session is listed under the id it was linked to.
			const daemon = running.get(view.daemonSessionId) ?? running.get(view.sessionId);
			if (
				view.sessionAgent !== "claude" ||
				view.sessionId === RC_SERVER_ID ||
				!daemon ||
				registry.get(view.sessionId) !== null ||
				views.has(view.sessionId)
			) {
				continue;
			}
			views.set(view.sessionId, view);
			tabs.push({ id: view.sessionId, cwd: view.getCwd() || daemon.cwd, startedAt: daemon.startedAt * 1000, daemonPid: daemon.pid ?? null });
		}
		if (tabs.length === 0) {
			return;
		}
		const candidates: SuccessorCandidate[] = [...registry.all()].map(([id, e]) => ({ id, pid: e.pid, cwd: e.cwd, startedAt: e.startedAt }));
		// `/clear`: the tab's own process now runs under another id. No alias: the old id stays a
		// session of its own (its row and transcript), and must not take the new one's status.
		const heldElsewhere = (id: string, tab: SuccessorTab) =>
			this.terminalViews().some((v) => v.sessionId !== tab.id && (v.sessionId === id || v.daemonSessionId === id)) ||
			(running.has(id) && running.get(id)?.pid !== tab.daemonPid);
		const movedTabs = new Set<string>();
		for (const link of planInPlace(tabs, candidates, heldElsewhere)) {
			const view = views.get(link.tabId);
			if (!view || view.sessionId !== link.tabId) {
				continue;
			}
			movedTabs.add(link.tabId);
			this.linkAgentSession("claude", link.successorId, view.getCwd() || this.vaultPath(), view.daemonSessionId);
			this.relinkTerminalViews(link.tabId, link.successorId);
			this.movedInPlace.set(link.tabId, { id: link.successorId, at: Date.now() });
			this.matchClear(link.tabId);
		}
		const waiting = tabs.filter((tab) => !movedTabs.has(tab.id));
		if (waiting.length === 0) {
			return;
		}
		const owned = (id: string) => this.knowsSession(id) || running.has(id);
		const possible = possibleSuccessors(waiting, candidates, owned);
		if (possible.length === 0) {
			return;
		}
		this.linkingSuccessors = true;
		try {
			const parents = await parentPids(
				this.agentSessionsPath(),
				this.vaultPath(),
				possible.map((c) => c.pid)
			).catch(() => null);
			for (const link of planSuccessors({ tabs: waiting, candidates, owned, parents })) {
				const view = views.get(link.tabId);
				if (!view || view.sessionId !== link.tabId) {
					continue;
				}
				this.linkAgentSession("claude", link.successorId, view.getCwd() || this.vaultPath(), view.daemonSessionId);
				registry.setAlias(link.tabId, link.successorId);
				this.relinkTerminalViews(link.tabId, link.successorId);
				this.coach?.onRegistryChange();
			}
		} finally {
			this.linkingSuccessors = false;
		}
	}

	/**
	 * Codex's `/new` and `/clear`, and OpenCode's `/new`, in a tab linked to its real session id
	 * (`sessions/agent-new.ts`): asks `json moved` about the tabs worth asking (`tabsToAsk`). For a
	 * tab whose process started a session of its own since the tab took its current id, links that
	 * session to the tab's daemon session (`linkNewSession`), moves the tab over
	 * (`relinkTerminalViews`) and hands both ids to `finishClear`, which archives the old session and
	 * gives the new one the next number of its name. Runs one at a time; a call that comes in
	 * meanwhile runs it once more afterwards.
	 */
	private async followAgentNew(): Promise<void> {
		if (!this.backendAvailable()) {
			return;
		}
		if (this.followingNew) {
			this.followNewAgain = true;
			return;
		}
		const running = new Map(this.daemonSessions.filter((s) => s.exited === null).map((s) => [s.id, s]));
		const views = new Map<string, TerminalView>();
		const tabs: AgentNewTab[] = [];
		for (const view of this.terminalViews()) {
			const agent = view.sessionAgent;
			if (
				(agent !== "codex" && agent !== "opencode") ||
				views.has(view.sessionId) ||
				this.unresolvedIds.has(view.sessionId) ||
				this.unresolvedIds.has(view.daemonSessionId)
			) {
				continue;
			}
			// `json live` lists a linked tab's daemon session under the id it is linked to.
			const daemon = running.get(view.sessionId) ?? running.get(view.daemonSessionId);
			if (!daemon?.pid) {
				continue;
			}
			views.set(view.sessionId, view);
			tabs.push({ id: view.sessionId, agent, pid: daemon.pid, startedAt: daemon.startedAt * 1000, linkedAt: this.agentLinkedAt.get(view.sessionId) });
		}
		let newOpencode = false;
		if (tabs.some((tab) => tab.agent === "opencode")) {
			let stored = new Set<string>();
			try {
				stored = new Set(Object.keys(loadStore(this.storePath()).sessions));
			} catch {
				// Unreadable for now: every OpenCode session counts as unknown this once.
			}
			const unknown = unknownOpencode(this.index.registry.all().keys(), (id) => this.knowsSession(id) || stored.has(id));
			newOpencode = unknown.some((id) => !this.unknownOpencodeIds.has(id));
			this.unknownOpencodeIds = new Set(unknown);
		}
		const now = Date.now();
		const ask = tabsToAsk(tabs, { due: this.agentNewDue, newOpencode, askedAt: this.agentNewAskedAt, now });
		this.agentNewDue.clear();
		if (ask.length === 0) {
			return;
		}
		this.followingNew = true;
		try {
			for (const tab of ask) {
				this.agentNewAskedAt.set(tab.id, now);
				const { thread } = await moved(this.agentSessionsPath(), this.vaultPath(), tab.agent, tab.pid, newSince(tab)).catch(() => ({
					thread: null,
					transcript: null,
				}));
				const view = views.get(tab.id);
				if (!thread || !view || view.sessionId !== tab.id || this.knowsSession(thread)) {
					continue;
				}
				this.linkNewSession(tab.agent, thread, view.getCwd() || this.vaultPath(), view.daemonSessionId);
				this.relinkTerminalViews(tab.id, thread);
				this.agentLinkedAt.delete(tab.id);
				this.agentLinkedAt.set(thread, Date.now());
				this.agentNewAskedAt.delete(tab.id);
				void this.finishClear(tab.id, thread, tab.agent).catch((err) => {
					new Notice(t("notice.renameFailed", { error: messageOf(err) }));
				});
			}
		} finally {
			this.followingNew = false;
		}
		if (this.followNewAgain) {
			this.followNewAgain = false;
			void this.followAgentNew();
		}
	}

	/**
	 * Links a session that `/new` started in a tab's process (`followAgentNew`) to the tab's daemon
	 * session: `sessions[id] = {agent, cwd, daemon}`, and no other entry claims that daemon session
	 * any more. Unlike `linkAgentSession` it leaves the earlier session's entry, and the name in it,
	 * as they are: that session stays one of its own.
	 */
	private linkNewSession(agent: AgentId, id: string, cwd: string, daemonId: string): void {
		try {
			updateStore(this.storePath(), (store) => {
				for (const entry of Object.values(store.sessions)) {
					if (entry.daemon === daemonId) {
						delete entry.daemon;
					}
				}
				store.sessions[id] = { agent, cwd, daemon: daemonId };
			});
			this.index.refreshStore();
			void this.index.rescan();
		} catch (err) {
			this.notifyLockError(err);
		}
	}

	/**
	 * Pairs a `/clear` the `SessionEnd` hook reported for `oldId` with the tab that moved from
	 * `oldId` to a new id in its own process (`linkSuccessors`), whichever came first, and hands
	 * the pair to `finishClear`. Either half left unpaired for `CLEAR_MATCH_MS` is dropped: a
	 * `/clear` outside the plugin's tabs, or a tab that moved for another reason (`/resume`).
	 */
	private matchClear(oldId: string): void {
		const now = Date.now();
		for (const [id, at] of this.clearedIds) {
			if (now - at > CLEAR_MATCH_MS) {
				this.clearedIds.delete(id);
			}
		}
		for (const [id, moved] of this.movedInPlace) {
			if (now - moved.at > CLEAR_MATCH_MS) {
				this.movedInPlace.delete(id);
			}
		}
		const moved = this.movedInPlace.get(oldId);
		if (!moved || !this.clearedIds.has(oldId)) {
			return;
		}
		this.clearedIds.delete(oldId);
		this.movedInPlace.delete(oldId);
		void this.finishClear(oldId, moved.id).catch((err) => {
			new Notice(t("notice.renameFailed", { error: messageOf(err) }));
		});
	}

	/**
	 * After `/clear` in a tab (Codex: `/new` or `/clear`; OpenCode: `/new`): the session it ended
	 * (`oldId`) is archived, and the one it started (`newId`, which Claude Code gives the same name)
	 * is renamed `<name> 2` — or the next number (`clearedName`) — the way `renameSession` names
	 * that agent's sessions: `/rename` for Claude Code (so Remote Control has it too) once it is
	 * idle and for Codex once its turn has ended, `sessions.json` for OpenCode. An unnamed session
	 * stays unnamed; its old part is archived all the same.
	 */
	private async finishClear(oldId: string, newId: string, agent: AgentId = "claude"): Promise<void> {
		await this.index.rescan([oldId, newId]);
		const old = this.index.sessions.get(oldId);
		if (old) {
			this.archive(oldId, sessionDisplayName(old), old.agent);
		}
		const name = old?.name ?? this.pendingNames.get(newId);
		if (!name) {
			return;
		}
		const taken = new Set<string>();
		for (const row of this.index.sessions.values()) {
			if (row.name) {
				taken.add(row.name);
			}
		}
		const ready =
			agent === "claude"
				? await this.index.registry.waitFor(newId, "idle", WAIT_IDLE_MS)
				: agent === "codex"
					? await this.waitCodexSettled(newId)
					: true;
		if (!ready) {
			return;
		}
		await this.renameSession(newId, clearedName(name, taken));
	}

	/** The id a tab started under `id` now runs as, when the agent restarted itself (`linkSuccessors`);
	 * `null` while it still has `id`. */
	successorOf(id: string): string | null {
		return restartedAs(
			this.terminalViews().map((v) => ({ sessionId: v.sessionId, daemonId: v.daemonSessionId, agent: v.sessionAgent })),
			id
		);
	}

	/** The name given to an OpenCode tab that has no row yet (`id` = the tab's current id), if any. */
	pendingName(id: string): string | undefined {
		return this.pendingNames.get(id);
	}

	/** Calls `TerminalView.relinkId(newId)` on every open tab currently at `oldId` (normally one,
	 * but a split can make several), and tells the index which ids have a tab now: a relink is no
	 * layout change, so the side panel wouldn't (the row's tab mark, `Row.hasTab`). */
	private relinkTerminalViews(oldId: string, newId: string): void {
		let relinked = false;
		for (const view of this.terminalViews()) {
			if (view.sessionId === oldId) {
				view.relinkId(newId);
				relinked = true;
			}
		}
		if (relinked) {
			this.index.setOpenTabs(leafIdsOf(this.app.workspace.getLeavesOfType(VIEW_TYPE_TERMINAL)));
		}
	}

	/**
	 * The daemon-tracked id to use for `client.list()`-level lookups (route ②/③ of `sendCommand`),
	 * for a given row/session id. The same as `id` for everything except a linked Codex/OpenCode
	 * session (see `resolveAgentSession`), where the row's own id (the real thread id) and the daemon's
	 * tracked id (`TerminalView.daemonId`) differ — `sessions.json`'s `daemon` field on that entry
	 * is the link. Not used for route ① (`findTerminalView`) — an open tab's own `sessionId` is
	 * already the real id post-relink, so that lookup uses `id` directly. Swallows a lock/read
	 * failure by falling back to `id` unchanged — a transient store error shouldn't block sending a
	 * command entirely.
	 *
	 * `sessions` (the daemon's current list) wins over the link when it holds `id` itself: a linked
	 * session resumed from its row runs under its real id, while the link still names the
	 * placeholder of an earlier, since-ended run.
	 */
	private daemonIdFor(id: string, sessions?: DaemonSession[]): string {
		if (sessions?.some((s) => s.id === id)) {
			return id;
		}
		try {
			return loadStore(this.storePath()).sessions[id]?.daemon || id;
		} catch {
			return id;
		}
	}

	/** Rename: sends `/rename` right away (even without a tab). OpenCode has no `/rename` — its
	 * name goes into `sessions.json` instead and the index overlays it on the row; nothing is
	 * sent to the TUI. */
	async renameSession(id: string, name: string): Promise<void> {
		name = oneLineName(name);
		const view = this.findTerminalView(id);
		let stored: string | undefined;
		try {
			stored = loadStore(this.storePath()).sessions[id]?.agent;
		} catch {
			stored = undefined;
		}
		const route = renameRoute(
			sessionAgentOf({ tab: view?.sessionAgent, row: this.index.sessions.get(id)?.agent, stored }),
			this.unresolvedIds.has(id)
		);
		// A new name replaces the one given at creation: nothing checks for that one any more.
		this.codexCreateNames.delete(id);
		if (route === "command" && this.pendingNames.has(id)) {
			this.pendingNames.set(id, name);
			view?.refreshTitle();
		}
		if (route !== "command") {
			// The tab title shows the name at once, also while the session has no row yet.
			this.pendingNames.set(id, name);
			view?.refreshTitle();
			if (route === "pending") {
				// Still under the placeholder id: `linkAgentSession` writes it once the id is known.
				return;
			}
			try {
				updateStore(this.storePath(), (store) => {
					const entry = store.sessions[id] ?? {
						agent: "opencode",
						cwd: this.index.sessions.get(id)?.cwd ?? view?.getCwd() ?? "",
					};
					store.sessions[id] = { ...entry, name };
				});
			} catch (err) {
				this.notifyLockError(err);
				return;
			}
			this.index.refreshStore();
			await this.index.rescan([id]);
			return;
		}
		try {
			await this.sendCommand(id, renameCommand(name), t("progress.renaming"));
			// `/rename` doesn't call the model and doesn't show up in events.log, so wait for it
			// by repeatedly rescanning. Once `Row.name` changes, subscribers redraw the tab title.
			void this.index.waitForName(id, name);
		} catch (err) {
			new Notice(t("notice.renameFailed", { error: messageOf(err) }));
		}
	}

	/** `open` on `plugin.sock`: a session `agent-sessions new`/`resume` already started in the daemon,
	 * opened as a tab that attaches to it (never fresh — the PTY keeps running either way). */
	private async handleOpenRequest(req: OpenRequest): Promise<OpenReply> {
		const decision = planOpenTab(req, {
			enabled: (agent) => this.settings.agents[agent].enabled,
			tabExists: (id) => this.sessionTabLeaves(id).length > 0,
		});
		if (!decision.ok) {
			return { ok: false, error: decision.error };
		}
		const plan = decision.plan;
		if (plan.rememberName && plan.name) {
			this.pendingNames.set(plan.session, plan.name);
		}
		// Straight to the opener, past `openSession`'s Remote Control guard: the daemon already runs
		// this session, so the tab attaches to it — even when it is a resumed Remote Control session
		// whose live entry appeared before the daemon poll marked the row as the daemon's.
		const leaf = await this.opener.open(plan.session, { agent: plan.agent, cwd: plan.cwd, daemonId: plan.daemonId });
		if (!leaf) {
			return { ok: false, error: "no tab opened" };
		}
		// A tab that already showed the session (an ended run) attaches to the PTY started now.
		for (const view of this.terminalViews()) {
			if (view.sessionId === plan.session) {
				view.adoptRunning(plan.daemonId ?? plan.session);
			}
		}
		if (plan.trackNewAgent) {
			this.trackNewAgentSession(plan.agent, plan.session, plan.cwd);
		}
		return { ok: true };
	}

	/**
	 * A `rename` request from `agent-sessions suggest-name --apply`: renames through `renameSession`,
	 * as the dialog does. A session in the middle of a turn (working, running a command or asking)
	 * — typically the one that asked — is renamed once that turn ends, so `/rename` never lands in
	 * the middle of it: the reply says `queued` and comes before the rename.
	 */
	private async handleRenameRequest(req: RenameRequest): Promise<RenameReply> {
		const id = req.session;
		if (!this.index.sessions.has(id) && !this.findTerminalView(id)) {
			return { ok: false, error: "no-session" };
		}
		const inTurn = (): boolean => isInTurn(this.index.sessions.get(id)?.status);
		const queued = inTurn();
		void renameWhenTurnEnds({
			inTurn,
			now: () => Date.now(),
			sleep,
			timeoutMs: WAIT_TURN_END_MS,
			pollMs: TURN_END_POLL_MS,
			rename: () => this.renameSession(id, req.name),
		}).then((outcome) => {
			if (outcome === "timeout") {
				new Notice(t("notice.renameFailed", { error: t("error.renameTurnWaitFailed") }));
			}
		});
		return queued ? { ok: true, queued: true } : { ok: true };
	}

	/**
	 * Whether the session has just been compacted and no instruction has been sent since —
	 * `row.compacted` (`compacted.ts`'s `isCompacted`: the SessionStart(compact) marker, or the
	 * transcript's `after_compact`, which local commands such as `/rename` don't clear). Not the
	 * transcript's most recent slash command: that stays `/compact` through any number of ordinary
	 * prompts afterwards.
	 */
	isJustCompacted(id: string): boolean {
		return this.index.sessions.get(id)?.compacted === true;
	}

	/** Compact: does nothing right after a compaction (`isJustCompacted`); otherwise sends `/compact` (even without a tab). */
	async compactSession(id: string): Promise<void> {
		if (this.isJustCompacted(id)) {
			new Notice(t("notice.compactAlready"));
			return;
		}
		try {
			await this.sendCommand(id, "/compact", t("progress.compacting"));
		} catch (err) {
			new Notice(t("notice.compactFailed", { error: messageOf(err) }));
		}
	}

	/** Copies a session id to the clipboard and says so. */
	copySessionId(id: string): void {
		void navigator.clipboard.writeText(id).then(() => new Notice(t("notice.idCopied")));
	}

	/** Sends `/reload-skills` to a running Claude Code session. */
	async reloadSkills(id: string): Promise<void> {
		await this.sendReload(id, "/reload-skills", t("progress.reloadingSkills"), "notice.reloadSkillsFailed");
	}

	/** Sends `/reload-plugins` to a running Claude Code session. */
	async reloadPlugins(id: string): Promise<void> {
		await this.sendReload(id, "/reload-plugins", t("progress.reloadingPlugins"), "notice.reloadPluginsFailed");
	}

	private async sendReload(id: string, command: string, progress: string, failed: "notice.reloadSkillsFailed" | "notice.reloadPluginsFailed"): Promise<void> {
		try {
			await this.sendCommand(id, command, progress);
		} catch (err) {
			new Notice(t(failed, { error: messageOf(err) }));
		}
	}

	/** Sends `/model` / `/effort` commands (`planModelChange`) one after another, letting each settle. */
	async applyModelCommands(id: string, commands: string[]): Promise<void> {
		try {
			await this.applyModelCommandsOrThrow(id, commands);
		} catch (err) {
			new Notice(t("notice.modelChangeFailed", { error: messageOf(err) }));
		}
	}

	/**
	 * The built-in editor's Send with a model/effort change: the text is already back in the
	 * prompt (the reply was a return), so the commands run over it — `sendCommand` stashes a
	 * draft around each — and the prompt is submitted last. If the draft hasn't come back by
	 * then, it is pasted again from `text`. Without a visible draft to stash, nothing is sent:
	 * a command typed after the text would be submitted with it.
	 */
	private async switchThenSubmit(view: TerminalView, commands: string[], text: string): Promise<void> {
		await sleep(SUBMIT_AFTER_EDIT_MS);
		const hasDraft = async (): Promise<boolean> => {
			for (let waited = 0; waited < DRAFT_WAIT_MS; waited += DRAFT_POLL_MS) {
				if (view.promptHasDraft() === true) {
					return true;
				}
				await sleep(DRAFT_POLL_MS);
			}
			return view.promptHasDraft() === true;
		};
		try {
			if (!(await hasDraft())) {
				throw new Error(t("error.draftNotShown"));
			}
			await this.applyModelCommandsOrThrow(view.sessionId, commands);
			if (!(await hasDraft())) {
				view.sendBytes(Buffer.from(PASTE_BEGIN + pasteSafe(text) + PASTE_END, "utf8"));
				await sleep(SUBMIT_AFTER_EDIT_MS);
			}
			view.submitPrompt();
		} catch (err) {
			new Notice(t("notice.modelChangeFailed", { error: messageOf(err) }));
		}
	}

	/**
	 * `/model` in a conversation with history opens a "Switch model?" dialog; the user chose the
	 * model, so answers it with Enter and waits for it to close. Needs the session's tab to read
	 * the screen — without one nothing is looked at.
	 */
	private async confirmModelSwitch(id: string, command: string): Promise<void> {
		const view = this.findTerminalView(id);
		if (!view || !mayAskToConfirm(command)) {
			return;
		}
		for (let waited = 0; waited < DIALOG_WAIT_MS; waited += DRAFT_POLL_MS) {
			await sleep(DRAFT_POLL_MS);
			if (isModelSwitchDialog(view.screenText())) {
				view.sendBytes(Buffer.from(CONFIRM_KEY, "utf8"));
				for (let gone = 0; gone < DIALOG_WAIT_MS && isModelSwitchDialog(view.screenText()); gone += DRAFT_POLL_MS) {
					await sleep(DRAFT_POLL_MS);
				}
				return;
			}
		}
	}

	private async applyModelCommandsOrThrow(id: string, commands: string[]): Promise<void> {
		for (const command of commands) {
			await this.sendCommand(id, command, t("progress.changingModel"));
			await this.confirmModelSwitch(id, command);
			await sleep(MODEL_COMMAND_SETTLE_MS);
			await this.index.registry.waitFor(id, "idle", WAIT_BUSY_MS);
		}
	}

	// ---- Sending commands ------------------------------------------------------
	//
	// Sends `text` (`/rename NAME`, `/compact`) by one of three routes depending on where the
	// session currently is. Every route sends the same shape of sequence (`commandChunks`): for
	// Claude, Ctrl+S (`chat:stash` — stashes the draft if there is one, does nothing if empty;
	// Claude Code-specific, so skipped for any other agent, which may not treat Ctrl+S as
	// harmless) → the command as bracketed paste (goes in as one block without opening `/`
	// completion — a standard terminal convention, not Claude-specific, so kept for every agent)
	// → the submit sequence (the configured submit key's for Claude and Codex, see
	// `terminal.ts`'s `sendSubmit`; always plain `\r` for OpenCode, which runs the highlighted
	// popup command on it in either mode). The stashed draft
	// isn't restored explicitly — Claude Code does that itself after the next submit ("Draft
	// restored"); sending a restore here would just get it stashed again.
	// ① A tab exists and is attached: write to that tab.
	// ② No tab, but the daemon has it: attach temporarily and write.
	// ③ Not on the daemon: `start` (`--resume`) headless → wait for `idle` → write → once the
	//    reply is done, `/exit` → `forget`.

	/**
	 * Sends a command. `progress` is only shown as a `Notice` for route ③ (headless start).
	 * Failures throw (the caller turns them into a `Notice`).
	 */
	async sendCommand(id: string, text: string, progress = t("progress.sending")): Promise<void> {
		// Route ①: an open tab's own `sessionId` is the real id post-relink (or the only id it's
		// ever had, for Claude / a not-yet-linked Codex session), so this looks it up by `id`
		// directly — no `daemonIdFor` conversion needed here.
		const view = this.findTerminalView(id);
		if (view?.isAttached()) {
			await this.sendViaView(view, text);
			return;
		}
		const client = await ensureDaemon(this.sockPath(), this.agentSessionsPath());
		client.on("error", (err: Error) => console.warn("agent-sessions: socket", err));
		try {
			await client.hello("plugin");
			const list = await client.list();
			const sessions = (list.sessions as DaemonSession[] | undefined) ?? [];
			// Routes ②/③ talk to the daemon's raw session list, which is always keyed by its own
			// tracked id (`daemonIdFor`) — for a linked Codex session that can differ from `id`.
			const daemonId = this.daemonIdFor(id, sessions);
			const existing = sessions.find((s) => s.id === daemonId);
			if (existing && existing.exited === null) {
				await this.sendViaAttach(client, daemonId, text, existing.agent);
			} else {
				if (existing) {
					await client.forget(daemonId).catch(() => undefined);
				}
				// Headless start/resume always uses the row's own id (`id`, not `daemonId`) —
				// `codex resume <id>` needs the real, persistent thread id, not a placeholder
				// from a since-ended daemon session (see `buildAgentArgv`).
				await this.sendHeadless(client, id, text, progress);
			}
		} finally {
			client.close();
		}
	}

	/** Writes `commandChunks` through `write`, pausing `COMMAND_CHUNK_GAP_MS` between chunks.
	 * `draft`: whether the input box holds a draft to stash first (known only for an open tab). */
	private async writeCommand(write: (data: Buffer) => void, text: string, agent: AgentId, draft = false): Promise<void> {
		const chunks = commandChunks(text, agent, draft, submitSequence(this.settings, agent));
		for (let i = 0; i < chunks.length; i++) {
			if (i > 0) {
				await sleep(COMMAND_CHUNK_GAP_MS);
			}
			write(Buffer.from(chunks[i], "utf8"));
		}
	}

	/** Route ①: write straight to that tab, after a line the plugin is still typing there. A short,
	 * single line for an empty Codex composer goes through `typeHeldLine`, which makes sure it is
	 * submitted. */
	private async sendViaView(view: TerminalView, text: string): Promise<void> {
		await view.inputFree();
		if (view.sessionAgent === "codex" && isTypedLine(text) && view.promptDraft() === "") {
			await this.typeHeldLine(view, text);
			return;
		}
		await this.writeCommand((data) => view.sendBytes(data), text, asAgentId(view.sessionAgent), view.promptHasDraft() === true);
	}

	/** Route ②: attach temporarily and write. */
	private async sendViaAttach(client: DaemonClient, id: string, text: string, agent: string): Promise<void> {
		const res = await client.attach(id, HEADLESS_COLS, HEADLESS_ROWS);
		if (!res.ok) {
			throw new Error(t("error.attachFailed", { error: res.error ?? "unknown" }));
		}
		try {
			await this.writeCommand((data) => client.writeInput(data), text, asAgentId(agent));
		} finally {
			await client.detach().catch(() => undefined);
		}
	}

	/**
	 * Route ③: starts headless, sends, then exits. Progress is shown as a `Notice`.
	 * `idle` → send → `busy` then back to `idle` (commands that never go busy give up after
	 * `WAIT_BUSY_MS`) → `/exit` → the `exit` event → `forget`.
	 */
	private async sendHeadless(client: DaemonClient, id: string, text: string, progress: string): Promise<void> {
		const row = this.index.sessions.get(id);
		if (!row) {
			throw new Error(t("error.sessionNotFound"));
		}
		const notice = new Notice(progress, 0);
		this.headless.add(id);
		const exited = new Promise<void>((resolve) => {
			client.on("exit", (exitedId: string) => {
				if (exitedId === id) {
					resolve();
				}
			});
		});
		let lastOutputAt: number | null = null;
		const noteOutput = (): void => {
			lastOutputAt = Date.now();
		};
		client.on("data", noteOutput);
		client.on("replay", noteOutput);
		let started = false;
		/** Ends the background process and forgets it — every way out of here but success. */
		const tearDown = async (): Promise<void> => {
			if (!started) {
				return;
			}
			await client.kill(id).catch(() => undefined);
			await Promise.race([exited, sleep(WAIT_KILL_MS)]);
			await client.detach().catch(() => undefined);
			await client.forget(id).catch(() => undefined);
		};
		try {
			const agent = asAgentId(row.agent);
			const agentSettings = this.settings.agents[agent];
			const bin = await resolveAgentBinary(agent, agentSettings.path, Platform.isMacOS);
			// `AGENT_SESSIONS_VAULT`/`withBinDirOnPath`: same reason as terminal.ts's startSession.
			const launchEnv = await loginEnv(Platform.isMacOS);
			const env = withBinDirOnPath(
				{
					...launchEnv,
					...(await this.editorEnv(agent, launchEnv)),
					AGENT_SESSIONS_VAULT: this.vaultPath(),
					...parseEnvLines(agentSettings.env),
				},
				bin
			);
			const argv = await this.launchArgv(agent, bin, id, false);
			const res = await client.start({
				id,
				agent: row.agent || "claude",
				cwd: row.cwd || this.vaultPath(),
				argv,
				env,
				cols: HEADLESS_COLS,
				rows: HEADLESS_ROWS,
			});
			if (!res.ok) {
				throw new Error(t("error.startFailed", { error: res.error ?? "unknown" }));
			}
			started = true;
			const attached = await client.attach(id, HEADLESS_COLS, HEADLESS_ROWS);
			if (!attached.ok) {
				throw new Error(t("error.attachFailed", { error: attached.error ?? "unknown" }));
			}
			const registry = this.index.registry;
			const ready = (timeoutMs: number): Promise<boolean> =>
				agent === "opencode"
					? waitUntilReady({
							agent,
							status: () => registry.get(id)?.status ?? null,
							lastOutputAt: () => lastOutputAt,
							now: () => Date.now(),
							sleep,
							timeoutMs,
							quietMs: OPENCODE_QUIET_MS,
							pollMs: 250,
						})
					: registry.waitFor(id, "idle", timeoutMs);
			if (!(await ready(WAIT_IDLE_MS))) {
				throw new Error(t("error.agentStartWaitFailed", { name: t(AGENT_DISPLAY_NAME_KEY[agent]) }));
			}
			const plan = planHeadlessCommand(agent, text);
			if (agent === "claude" && plan.wait.kind === "name" && this.resumeConnectsRemoteControl(row.transcript)) {
				// Claude Code sends a new title to Remote Control only while connected: rename once it is.
				await registry.waitUntil(id, (e) => e.rc && e.status === "idle", WAIT_RC_HEADLESS_MS);
			}
			const clearLine = async (seq: string): Promise<void> => {
				if (seq) {
					client.writeInput(Buffer.from(seq, "utf8"));
					await sleep(COMMAND_CHUNK_GAP_MS);
				}
			};
			await clearLine(plan.clearBeforeCommand);
			await this.writeCommand((data) => client.writeInput(data), text, agent);
			if (plan.wait.kind === "name") {
				// `/rename` never goes busy; the name showing up is the sign it was submitted.
				const named = await this.index.waitForName(id, plan.wait.name, plan.wait.timeoutMs);
				if (afterWait(plan.wait, named) === "teardown") {
					throw new Error(t("error.renameWaitFailed"));
				}
				if (registry.get(id)?.rc) {
					// Claude Code sends the new title to Remote Control after the transcript has it.
					await sleep(RC_TITLE_SETTLE_MS);
				}
			} else {
				await registry.waitFor(id, "busy", WAIT_BUSY_MS);
				if (!(await ready(WAIT_IDLE_MS))) {
					throw new Error(t("error.replyWaitFailed"));
				}
			}
			await clearLine(plan.clearBeforeExit);
			await this.writeCommand((data) => client.writeInput(data), "/exit", agent);
			const timeout = new Promise<"timeout">((resolve) => window.setTimeout(() => resolve("timeout"), WAIT_EXIT_MS));
			if ((await Promise.race([exited, timeout])) === "timeout") {
				await tearDown();
			} else {
				await client.detach().catch(() => undefined);
				await client.forget(id).catch(() => undefined);
			}
			void this.index.rescan([id]);
		} catch (err) {
			await tearDown();
			throw err;
		} finally {
			this.headless.delete(id);
			notice.hide();
		}
	}

	/** Whether resuming a Claude session connects Remote Control: on for all sessions in Claude Code's
	 * settings, or recorded in the session's transcript (`sessions/remote-control.ts`). */
	private resumeConnectsRemoteControl(transcript: string | null): boolean {
		const read = (file: string | null): string | null => {
			if (!file) {
				return null;
			}
			try {
				return readFileSync(file, "utf8");
			} catch {
				return null;
			}
		};
		return resumeConnectsRemoteControl(read(claudeSettingsPath(homedir(), process.env.CLAUDE_CONFIG_DIR)), read(transcript));
	}

	/** End session: confirm → `kill`, addressed by the daemon's own id (`daemonIdFor` — a linked
	 * Codex session's row id isn't one the daemon knows). The confirmation can also archive the
	 * session (not for a tab-only row) and, when a tab owns it, close that tab. */
	endSession(id: string, target: Row | null = this.index.sessions.get(id) ?? null): void {
		const header = dialogHeaderSpec(this, "action.endSession", target);
		const openAsTab = this.sessionTabLeaves(id).length > 0;
		const dialog = endSessionDialogModel(openAsTab, target?.tabOnly === true);
		new ConfirmModal(
			this.app,
			t("confirm.endSession.message"),
			t("action.endSession"),
			() => {
				void (async () => {
					let client: DaemonClient | null = null;
					try {
						const daemon = await ensureDaemon(this.sockPath(), this.agentSessionsPath());
						client = daemon;
						await daemon.hello("plugin");
						const list = await daemon.list();
						const sessions = (list.sessions as DaemonSession[] | undefined) ?? [];
						await runEndSessionOptions(openAsTab, dialog.choices, {
							end: async () => {
								const res = await daemon.kill(this.daemonIdFor(id, sessions));
								if (!res.ok) {
									throw new Error(res.error ?? "unknown");
								}
							},
							archive: () => {
								const row = target ?? this.index.sessions.get(id);
								if (row) {
									this.archive(id, sessionDisplayName(row), row.agent);
								}
							},
							closeTab: () => this.closeSessionTabs(id),
						});
						const closedTab = openAsTab && dialog.choices.closeTab;
						void this.refreshUntilExited(id).then(() => {
							// The tab's detach also triggers this, but its 500 ms delay can fall inside the
							// daemon's kill grace; run it once more now that the session has exited, as
							// `TerminalView.closeTab(true)` does.
							if (closedTab) {
								this.scheduleCleanupExited();
							}
						});
					} catch (err) {
						new Notice(t("notice.endFailed", { error: messageOf(err) }));
					} finally {
						client?.close();
					}
				})();
			},
			header,
			dialog.options.map((option) => ({
				label: t(option.labelKey),
				onChange: (checked) => {
					dialog.choices[option.id] = checked;
				},
			}))
		).open();
	}

	/** Whether "Restart session" is available for the row, and whether to confirm first
	 * (`restartDecision`). A Codex/OpenCode session still under its placeholder id has no real
	 * conversation id to resume yet. */
	restartState(row: Row): RestartDecision {
		return restartDecision({
			running: row.daemon && row.exited === null,
			resumable: !this.unresolvedIds.has(row.id),
			status: resolveRowStatus(this, row),
		});
	}

	/**
	 * Restart session: (confirm if busy) → `kill` like `endSession` → wait for the exit → resume the
	 * same conversation by its real id. An open tab restarts in place (`TerminalView.resumeAfterEnd`,
	 * the same path as its "Resume" button, which also re-links a Codex/OpenCode tab to the new
	 * daemon id); without a tab the exited daemon entry is forgotten and the session is opened like
	 * any recent one.
	 */
	restartSession(row: Row): void {
		const decision = this.restartState(row);
		if (!decision.enabled) {
			return;
		}
		const run = () => void this.doRestart(row);
		if (decision.needsConfirm) {
			new ConfirmModal(this.app, t("confirm.restartSession.message"), t("action.restartSession"), run, dialogHeaderSpec(this, "action.restartSession", row)).open();
		} else {
			run();
		}
	}

	private async doRestart(row: Row): Promise<void> {
		const id = row.id;
		let client: DaemonClient | null = null;
		try {
			client = await ensureDaemon(this.sockPath(), this.agentSessionsPath());
			await client.hello("plugin");
			const list = await client.list();
			const daemonId = this.daemonIdFor(id, (list.sessions as DaemonSession[] | undefined) ?? []);
			const res = await client.kill(daemonId);
			if (!res.ok) {
				throw new Error(res.error ?? "unknown");
			}
			const until = Date.now() + END_REFRESH_MAX_MS;
			for (;;) {
				const found = (((await client.list()).sessions as DaemonSession[] | undefined) ?? []).find((s) => s.id === daemonId);
				if (!found || found.exited !== null) {
					break;
				}
				if (Date.now() > until) {
					throw new Error(t("error.restartTimeout"));
				}
				await sleep(300);
			}
			const view = this.findTerminalView(id);
			if (view) {
				await view.resumeAfterEnd();
			} else {
				await client.forget(daemonId).catch(() => undefined);
				await this.openSession(id, { agent: row.agent, cwd: row.cwd });
			}
			void this.index.refreshLive();
		} catch (err) {
			new Notice(t("notice.restartFailed", { error: messageOf(err) }));
		} finally {
			client?.close();
		}
	}

	/** Re-reads the daemon's list once a second (for up to `END_REFRESH_MAX_MS`, the kill grace
	 * plus a margin) until the row of `id` shows as exited, so an ended session leaves "Running"
	 * without a rescan — nothing else prompts a re-read for a Codex/OpenCode session without a tab. */
	private async refreshUntilExited(id: string): Promise<void> {
		const until = Date.now() + END_REFRESH_MAX_MS;
		while (Date.now() < until) {
			await sleep(1000);
			await this.index.refreshLive();
			const row = this.index.sessions.get(id);
			if (!row || !row.daemon || row.exited !== null) {
				return;
			}
		}
	}

	/** Opens the session analytics modal. */
	showUsage(id: string): void {
		const row = this.index.sessions.get(id);
		const target = row ?? { id, agent: "claude", name: null, label: null };
		new UsageModal(this.app, this.agentSessionsPath(), this.vaultPath(), id, dialogHeaderSpec(this, "action.usage", target)).open();
	}

	archive(id: string, name: string, agent: string): void {
		try {
			updateStore(this.storePath(), (store) => {
				if (!store.archived.some((a) => a.id === id)) {
					const entry: ArchivedSession = { id, name, agent };
					store.archived.push(entry);
				}
			});
			this.index.refreshStore();
		} catch (err) {
			this.notifyLockError(err);
		}
	}

	unarchive(id: string): void {
		try {
			updateStore(this.storePath(), (store) => {
				store.archived = store.archived.filter((a) => a.id !== id);
			});
			this.index.refreshStore();
		} catch (err) {
			this.notifyLockError(err);
		}
	}

	setFolded(group: string, folded: boolean): void {
		try {
			updateStore(this.storePath(), (store) => {
				const has = store.folded.includes(group);
				if (folded && !has) {
					store.folded.push(group);
				} else if (!folded && has) {
					store.folded = store.folded.filter((g) => g !== group);
				}
			});
		} catch (err) {
			this.notifyLockError(err);
		}
	}

	private terminalViews(): TerminalView[] {
		return this.app.workspace
			.getLeavesOfType(VIEW_TYPE_TERMINAL)
			.map((leaf) => leaf.view)
			.filter((view): view is TerminalView => view instanceof TerminalView);
	}

	/** The leaves of the open terminal tabs that own `id` — normally one, but a split can show it
	 * twice. A restored tab whose view hasn't loaded yet (`DeferredView`) is read from its state. */
	private sessionTabLeaves(id: string): WorkspaceLeaf[] {
		return this.app.workspace.getLeavesOfType(VIEW_TYPE_TERMINAL).filter((leaf) => {
			if (leaf.view instanceof TerminalView) {
				return leaf.view.sessionId === id || leaf.view.daemonSessionId === id;
			}
			const state = leaf.getViewState().state as { id?: unknown; daemonId?: unknown } | undefined;
			return state?.id === id || state?.daemonId === id;
		});
	}

	/** Whether an open terminal tab owns `id`. (A row in the index is not enough: the scan lists a
	 * restarted agent's new session within seconds, before any tab has it.) */
	knowsSession(id: string): boolean {
		return this.terminalViews().some((v) => v.sessionId === id || v.daemonSessionId === id);
	}

	/** Closes every tab that owns `id`; "Close the tab" in the End session confirmation. */
	private closeSessionTabs(id: string): void {
		for (const leaf of this.sessionTabLeaves(id)) {
			leaf.detach();
		}
	}

	private findTerminalView(id: string): TerminalView | undefined {
		return this.terminalViews().find((view) => view.sessionId === id);
	}

	/**
	 * Called whenever a `TerminalView` changes state (`updateIcon()`) or closes (`onClose()`).
	 * Looks at every view for `id` (there can be several, from splits) and keeps whichever has
	 * higher priority in `terminalStatuses`; removes the entry if no view is left. Row markers
	 * (side panel, manager) update off this `terminal-status` event.
	 */
	refreshTerminalStatus(id: string): void {
		let combined: TerminalStatus | null = null;
		for (const view of this.terminalViews()) {
			if (view.sessionId !== id || !view.isOpen()) {
				continue;
			}
			const status = view.currentStatus();
			combined = combined ? higherPriorityStatus(combined, status) : status;
		}
		if (combined) {
			this.terminalStatuses.set(id, combined);
		} else {
			this.terminalStatuses.delete(id);
		}
		// The end of a Codex turn: the first message after `/new` has written the new rollout.
		if (combined === "working" && this.findTerminalView(id)?.sessionAgent === "codex") {
			this.codexWorking.add(id);
		} else if (this.codexWorking.delete(id) && combined) {
			this.agentNewDue.add(id);
			void this.followAgentNew();
		}
		this.events.trigger("terminal-status", id);
	}

	/**
	 * Fixes up the icon and title for deferred tabs (`leaf.view` is Obsidian's own
	 * `DeferredView` rather than a `TerminalView` — this is what a tab restored but not yet
	 * brought to front looks like). There's no `TerminalView` yet, so `updateIcon()`/
	 * `refreshName()` aren't available; instead this works from what's knowable via the `Row` in
	 * `plugin.index.sessions` (status from `rowTerminalStatus`, or `detached` without even a
	 * ledger entry; name/label from the `Row` if there is one, agent from the `Row` or else the
	 * leaf's own persisted state — `sessionDisplayName`'s "New Claude Code session"/"New Codex
	 * session" fallback if neither has a name or label yet).
	 *
	 * Two things get fixed:
	 * 1. `leaf.view.icon`/`leaf.view.title` — `DeferredView` is still an instance of `View` (the
	 *    public type), where `icon: IconName` is a public field (`getIcon()` just returns it).
	 *    `title` isn't in the public type but does exist at runtime, and is read from here
	 *    instead of `getDisplayText()`. Left stale, either would keep returning
	 *    `lucide-ghost` (Obsidian's default) or `agent-sessions-terminal` (`TerminalView`'s
	 *    `getViewType()` — Obsidian persists whatever was last drawn, and that value carries
	 *    straight into the `DeferredView` it creates).
	 * 2. The tab header's DOM (the icon's `agent-sessions-status-<status>` class, tooltip, and
	 *    actual `<svg>`; the title's `.workspace-tab-header-inner-title` text) — fixing (1) alone
	 *    doesn't guarantee Obsidian redraws it on its own, so this is kept in sync directly too.
	 */
	private refreshDeferredTerminalTabs(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_TERMINAL)) {
			if (!leaf.isDeferred) {
				continue;
			}
			const state = leaf.getViewState().state as { id?: string; agent?: string } | undefined;
			const id = typeof state?.id === "string" ? state.id : "";
			const row = id ? this.index.sessions.get(id) : undefined;
			const status: TerminalStatus = row ? rowTerminalStatus(row) : "detached";
			const iconName = TERMINAL_STATUS_ICON[status];
			const agent = row?.agent ?? state?.agent ?? "claude";
			const name = sessionDisplayName({ name: row?.name, label: row?.label, agent, id });

			leaf.view.icon = iconName;
			(leaf.view as unknown as { title?: string }).title = name;

			const headerEl = (leaf as unknown as { tabHeaderEl?: HTMLElement }).tabHeaderEl;
			const titleEl = headerEl?.querySelector<HTMLElement>(".workspace-tab-header-inner-title");
			if (titleEl) {
				titleEl.setText(name);
			}
			syncTabGoalMark(headerEl, row?.goal, status);
			const iconEl = headerEl?.querySelector<HTMLElement>(".workspace-tab-header-inner-icon");
			if (!iconEl) {
				continue;
			}
			setIcon(iconEl, iconName);
			for (const s of ALL_TERMINAL_STATUSES) {
				iconEl.toggleClass(terminalStatusClass(s), s === status);
			}
			setTooltip(iconEl, statusTooltip(status));
		}
	}

	// ---- Notifications and cleanup -----------------------------------------------------

	/**
	 * On `busy|shell → idle`, notifies if that tab isn't in front or Obsidian isn't the active
	 * window. The idle transition usually lands before the periodic scan has picked up the
	 * session's first prompt, so a session with neither a name nor a label yet is rescanned
	 * first — otherwise the notice would show the agent's placeholder name.
	 */
	private async notifyIdle(id: string): Promise<void> {
		if (!this.settings.notifyOnIdle || this.headless.has(id)) {
			return;
		}
		const front = this.app.workspace.getActiveViewOfType(TerminalView);
		if (front?.sessionId === id && document.hasFocus()) {
			return;
		}
		const known = this.index.sessions.get(id);
		if (!known?.name && (!known?.label || known.label === id)) {
			await this.index.rescan([id]);
		}
		const row = this.index.sessions.get(id);
		const name = sessionDisplayName({ name: row?.name, label: row?.label, agent: row?.agent ?? "claude", id });
		const notice = new Notice(t("notice.waitingForInput", { name }), 8000);
		notice.messageEl.addEventListener("click", () => void this.openSession(id));
	}

	private scheduleCleanupExited(): void {
		if (this.cleanupExitedTimer) {
			window.clearTimeout(this.cleanupExitedTimer);
		}
		this.cleanupExitedTimer = window.setTimeout(() => {
			this.cleanupExitedTimer = null;
			void this.cleanupExited();
		}, 500);
	}

	/**
	 * Sends `forget` for exited sessions (`exited !== null`) that have no terminal tab. Does
	 * nothing if the daemon can't be reached (doesn't start it).
	 */
	private async cleanupExited(): Promise<void> {
		const client = new DaemonClient(this.sockPath());
		try {
			await client.connect();
		} catch {
			return;
		}
		try {
			await client.hello("plugin");
			const list = await client.list();
			const sessions = (list.sessions as DaemonSession[] | undefined) ?? [];
			const openIds = new Set(
				this.app.workspace
					.getLeavesOfType(VIEW_TYPE_TERMINAL)
					.map((leaf) => leaf.view)
					.filter((view): view is TerminalView => view instanceof TerminalView)
					.map((view) => view.sessionId)
			);
			for (const s of sessions) {
				if (s.exited !== null && !openIds.has(s.id)) {
					await client.forget(s.id).catch(() => undefined);
				}
			}
		} catch (err) {
			console.warn("agent-sessions: failed to clean up exited sessions", err);
		} finally {
			client.close();
		}
	}

	private notifyLockError(err: unknown): void {
		if (err instanceof StoreLockError) {
			new Notice(t("notice.storeLocked"));
			return;
		}
		new Notice(t("notice.storeUpdateFailed", { error: messageOf(err) }));
	}
}

/** The whole settings tab on a platform this plugin can't run on. */
class UnsupportedSettingTab extends PluginSettingTab {
	/** Obsidian 1.13+: the message as the tab's only row. */
	getSettingDefinitions(): SettingDefinitionItem[] {
		return [{ name: t("notice.unsupportedPlatform") }];
	}

	/** Before Obsidian 1.13. */
	display(): void {
		this.containerEl.empty();
		this.containerEl.createEl("p", { text: t("notice.unsupportedPlatform") });
	}
}

/**
 * One row of the settings tab. `render` fills in a row that already carries `name` (and `desc`,
 * when given); a row with `mount` instead draws a whole block of rows into an element of its own.
 */
interface SettingsRow {
	name: string;
	desc?: string;
	/** More words Obsidian's settings search matches this row by (Obsidian 1.13+). */
	aliases?: string[];
	/** Whether the row is shown; asked again each time the tab is drawn. */
	visible?: () => boolean;
	render?: (setting: Setting) => void;
	mount?: (el: HTMLElement) => void;
}

interface SettingsSection {
	heading: string;
	rows: SettingsRow[];
}

/** The plugin's settings tab. */
class AgentSessionsSettingTab extends PluginSettingTab {
	plugin: AgentSessionsPlugin;
	/** `ollama list`'s model names for OpenCode's model dropdown. Lives as long as the tab is open
	 * (`hide()` clears it), so redrawing the page never runs `ollama list` again. */
	private ollamaModels = new OllamaModelCache();

	constructor(app: import("obsidian").App, plugin: AgentSessionsPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	hide(): void {
		this.ollamaModels.reset();
	}

	/**
	 * Obsidian 1.13+ draws the tab from these definitions, and its settings search finds every
	 * row by them. Each section is a group under its heading; each row is drawn by the same code
	 * `display()` uses.
	 */
	getSettingDefinitions(): SettingDefinitionItem[] {
		return this.sections().map((section) => ({
			type: "group",
			heading: section.heading,
			items: section.rows.map((row) => ({
				name: row.name,
				desc: row.desc,
				aliases: row.aliases,
				visible: row.visible,
				render: (setting: Setting) => {
					if (row.mount) {
						setting.settingEl.empty();
						setting.settingEl.addClass("agent-sessions-settings-block");
						row.mount(setting.settingEl);
						return;
					}
					row.render?.(setting);
				},
			})),
		}));
	}

	/** Before Obsidian 1.13: the same sections, each under a heading row. */
	display(): void {
		this.renderSections();
	}

	private renderSections(): void {
		const { containerEl } = this;
		containerEl.empty();
		for (const section of this.sections()) {
			new Setting(containerEl).setName(section.heading).setHeading();
			for (const row of section.rows) {
				if (row.visible && !row.visible()) {
					continue;
				}
				if (row.mount) {
					row.mount(containerEl);
					continue;
				}
				const setting = new Setting(containerEl).setName(row.name);
				if (row.desc) {
					setting.setDesc(row.desc);
				}
				row.render?.(setting);
			}
		}
	}

	/** Draws the open tab again after a change that alters what it shows. On Obsidian 1.13+
	 * `update()` also re-reads the definitions, so names follow a change of language. */
	private redraw(): void {
		if (requireApiVersion("1.13.0")) {
			this.update();
		} else {
			this.renderSections();
		}
	}

	/**
	 * Section order: display (how the plugin
	 * looks/reads) → input (how a session receives a keystroke) → other (everything else — paths,
	 * sizes, counts with no natural home in the first two) → agents (which CLI to launch, and how)
	 * last. Submit key has its own "Input" heading, so it doesn't read as part of the last agent's
	 * block in the Agents section; putting agents at the very end (its own
	 * settings are the most involved on the page — two sub-headings, six rows each) also means
	 * every section above it is a short, uniform list, with nothing left to visually blend into.
	 */
	private sections(): SettingsSection[] {
		const keybindingsPath = this.plugin.keybindingsPath();
		return [
			{
				heading: t("settings.display.heading"),
				rows: [
					{
						name: t("settings.font.name"),
						render: (setting) => {
							setting.addText((text) =>
								text.setValue(this.plugin.settings.fontFamily).onChange(async (value) => {
									this.plugin.settings.fontFamily = value;
									await this.plugin.saveSettings();
								})
							);
						},
					},
					{
						name: t("settings.fontSize.name"),
						render: (setting) => {
							setting.addText((text) =>
								text.setValue(String(this.plugin.settings.fontSize)).onChange(async (value) => {
									const n = Number(value);
									if (Number.isFinite(n) && n > 0) {
										this.plugin.settings.fontSize = n;
										await this.plugin.saveSettings();
									}
								})
							);
						},
					},
					{
						name: t("settings.padding.name"),
						render: (setting) => {
							setting.addDropdown((dropdown) =>
								dropdown
									.addOptions({
										comfortable: t("settings.padding.comfortable"),
										compact: t("settings.padding.compact"),
										none: t("settings.padding.none"),
									})
									.setValue(this.plugin.settings.padding)
									.onChange(async (value) => {
										this.plugin.settings.padding = value as AgentSessionsSettings["padding"];
										await this.plugin.saveSettings();
									})
							);
						},
					},
					{
						name: t("settings.language.name"),
						render: (setting) => {
							this.renderLanguageSetting(setting);
						},
					},
				],
			},
			{
				heading: t("settings.input.heading"),
				rows: [
					{ name: t("settings.submitKey.name"), render: (setting) => this.renderSubmitKeySetting(setting, keybindingsPath) },
					{
						name: t("settings.submitKeyMismatch.name"),
						visible: () => this.submitKeyMismatched(keybindingsPath),
						render: (setting) => this.renderSubmitKeyMismatch(setting),
					},
					{
						name: t("settings.editorKey.name"),
						desc: t("settings.editorKey.desc"),
						render: (setting) => this.renderEditorKeySetting(setting, keybindingsPath),
					},
				],
			},
			{
				heading: t("settings.other.heading"),
				rows: [
					{
						name: t("settings.recentCount.name"),
						render: (setting) => {
							setting.addText((text) =>
								text.setValue(String(this.plugin.settings.recentCount)).onChange(async (value) => {
									const n = Number(value);
									if (Number.isFinite(n) && n >= 0) {
										this.plugin.settings.recentCount = n;
										await this.plugin.saveSettings();
									}
								})
							);
						},
					},
					{
						name: t("settings.notifyOnIdle.name"),
						render: (setting) => {
							setting.addToggle((toggle) =>
								toggle.setValue(this.plugin.settings.notifyOnIdle).onChange(async (value) => {
									this.plugin.settings.notifyOnIdle = value;
									await this.plugin.saveSettings();
								})
							);
						},
					},
					{ name: t("settings.backend.name"), render: (setting) => this.renderBackendSetting(setting) },
					{
						name: t("settings.onboarding.name"),
						desc: t("settings.onboarding.desc"),
						render: (setting) => this.renderOnboardingSetting(setting),
					},
					{
						name: t("settings.onboardingImages.name"),
						desc: t("settings.onboardingImages.desc"),
						render: (setting) => {
							setting.addToggle((toggle) =>
								toggle.setValue(this.plugin.settings.onboardingImages).onChange(async (value) => {
									this.plugin.settings.onboardingImages = value;
									await this.plugin.saveSettings();
								})
							);
						},
					},
					{
						name: t("settings.onboardingOnUpdate.name"),
						render: (setting) => {
							setting.addToggle((toggle) =>
								toggle.setValue(this.plugin.settings.onboardingOnUpdate).onChange(async (value) => {
									this.plugin.settings.onboardingOnUpdate = value;
									await this.plugin.saveSettings();
								})
							);
						},
					},
					{
						name: t("settings.agentSessionsPath.name"),
						desc: t("settings.agentSessionsPath.desc"),
						render: (setting) => {
							setting.addText((text) =>
								text.setValue(this.plugin.settings.agentSessionsPath).onChange(async (value) => {
									this.plugin.settings.agentSessionsPath = value;
									await this.plugin.saveSettings();
								})
							);
						},
					},
					{
						name: t("settings.editorHeight.name"),
						desc: t("settings.editorHeight.desc"),
						render: (setting) => {
							setting.addText((text) =>
								text.setValue(String(this.plugin.settings.editorHeight)).onChange(async (value) => {
									const n = Number(value);
									if (Number.isFinite(n) && n >= 10 && n <= 90) {
										this.plugin.settings.editorHeight = n;
										await this.plugin.saveSettings();
									}
								})
							);
						},
					},
					{
						name: t("settings.scrollback.name"),
						render: (setting) => {
							setting.addText((text) =>
								text.setValue(String(this.plugin.settings.scrollback)).onChange(async (value) => {
									const n = Number(value);
									if (Number.isFinite(n) && n > 0) {
										this.plugin.settings.scrollback = n;
										await this.plugin.saveSettings();
									}
								})
							);
						},
					},
					{
						name: t("settings.organizeModel.name"),
						desc: t("settings.organizeModel.desc"),
						render: (setting) => {
							setting.addDropdown((dropdown) =>
								dropdown
									.addOptions({
										sonnet: t("settings.organizeModel.sonnet"),
										haiku: t("settings.organizeModel.haiku"),
									})
									.setValue(this.plugin.settings.organizeModel)
									.onChange(async (value) => {
										this.plugin.settings.organizeModel = value as OrganizeModel;
										await this.plugin.saveSettings();
									})
							);
						},
					},
				],
			},
			{
				heading: t("settings.efficiency.heading"),
				rows: [
					{
						name: t("settings.efficiencyThreshold.name"),
						desc: t("settings.efficiencyThreshold.desc"),
						render: (setting) => {
							setting.addText((text) =>
								text.setValue(String(this.plugin.settings.efficiencyThreshold)).onChange(async (value) => {
									const n = Number(value);
									if (Number.isFinite(n) && n >= EFFICIENCY_THRESHOLD_RANGE.min && n <= EFFICIENCY_THRESHOLD_RANGE.max) {
										this.plugin.settings.efficiencyThreshold = n;
										await this.plugin.saveSettings();
									}
								})
							);
						},
					},
					{
						name: t("settings.efficiencyBudget.name"),
						desc: t("settings.efficiencyBudget.desc"),
						render: (setting) => {
							setting.addText((text) =>
								text.setValue(String(this.plugin.settings.efficiencyBudget)).onChange(async (value) => {
									const n = Number(value.replace(/[,_\s]/g, ""));
									if (Number.isFinite(n) && n >= EFFICIENCY_BUDGET_RANGE.min && n <= EFFICIENCY_BUDGET_RANGE.max) {
										this.plugin.settings.efficiencyBudget = n;
										await this.plugin.saveSettings();
									}
								})
							);
						},
					},
					{
						name: t("settings.efficiencyModel.name"),
						desc: t("settings.efficiencyModel.desc"),
						render: (setting) => {
							setting.addDropdown((dropdown) =>
								dropdown
									.addOptions({
										sonnet: t("settings.efficiencyModel.sonnet"),
										opus: t("settings.efficiencyModel.opus"),
									})
									.setValue(this.plugin.settings.efficiencyModel)
									.onChange(async (value) => {
										this.plugin.settings.efficiencyModel = value as EfficiencyModel;
										await this.plugin.saveSettings();
									})
							);
						},
					},
				],
			},
			{
				heading: t("settings.agents.heading"),
				rows: [
					{
						// The agents' rows are one block: each agent's heading carries its own toggle,
						// and its rows dim and redraw together with it.
						name: t("settings.agents.heading"),
						desc: t("settings.agents.desc"),
						aliases: [
							...AGENT_IDS.map((id) => t(AGENT_DISPLAY_NAME_KEY[id])),
							t("settings.agents.path.name"),
							t("settings.agents.env.name"),
							t("settings.agents.launchVia.name"),
							t("settings.agents.ollamaModel.name"),
							t("settings.agents.detect.name"),
							t("settings.agents.rcMode.name"),
						],
						mount: (el) => this.renderAgentsSetting(el),
					},
				],
			},
		];
	}

	/**
	 * The "Agents" section (one sub-heading per agent, replacing the old flat list where
	 * both agents' "Executable" and "Environment variables" rows looked identical and only their
	 * position told them apart). Each agent's block: an icon+name heading with its enabled toggle
	 * on the same row, then the path field (empty = auto-detect), the multi-line "environment
	 * variables" field (`KEY=VALUE` per line), and last a "Find again" button with its own result
	 * text (path/version once run, or "Enable" if it found a still-disabled agent) — one button
	 * per agent, re-detecting just that agent, not both (a click on Codex's button has no reason
	 * to also re-probe Claude's binary). A disabled agent's path/env/result rows are dimmed (not
	 * hidden — the settings are still there to edit before flipping it back on), only its heading
	 * row stays full-strength. The enabled toggle refuses to turn off the last remaining enabled
	 * agent (at least one must stay on). Never flips a toggle on its own from detection — that
	 * only happens automatically once, on a genuine first run (see `main.ts`'s `onload`).
	 */
	private renderAgentsSetting(containerEl: HTMLElement): void {
		const sectionEl = containerEl.createDiv();
		const detected: Partial<Record<AgentId, string | null>> = {};
		/** `<bin> --version` for whichever entries in `detected` have one, filled in after detection
		 * (`agentVersion` is a second, separate call — no reason to hold up showing the path on it). */
		const versions: Partial<Record<AgentId, string | null>> = {};
		const detecting: Partial<Record<AgentId, boolean>> = {};

		const redraw = (): void => {
			sectionEl.empty();
			sectionEl.createDiv({ cls: "setting-item-description agent-sessions-agents-desc", text: t("settings.agents.desc") });

			for (const id of AGENT_IDS) {
				const agentSettings = this.plugin.settings.agents[id];
				const agentEl = sectionEl.createDiv({ cls: "agent-sessions-settings-agent" });

				const heading = new Setting(agentEl).setHeading();
				const iconEl = heading.nameEl.createSpan({ cls: "agent-sessions-settings-agent-icon" });
				setIcon(iconEl, AGENT_ICON_ID[id]);
				heading.nameEl.createSpan({ text: t(AGENT_DISPLAY_NAME_KEY[id]) });
				heading.addToggle((toggle) =>
					toggle.setValue(agentSettings.enabled).onChange(async (value) => {
						if (!(await this.plugin.setAgentEnabled(id, value))) {
							toggle.setValue(true);
							return;
						}
						redraw();
					})
				);

				const bodyEl = agentEl.createDiv({
					cls: agentSettings.enabled ? "agent-sessions-settings-agent-body" : "agent-sessions-settings-agent-body is-disabled",
				});

				new Setting(bodyEl)
					.setName(t("settings.agents.path.name"))
					.setDesc(t("settings.agents.path.desc"))
					.addText((text) =>
						text.setValue(agentSettings.path).onChange(async (value) => {
							agentSettings.path = value;
							await this.plugin.saveSettings();
						})
					);

				new Setting(bodyEl)
					.setName(t("settings.agents.env.name"))
					.setDesc(t("settings.agents.env.desc"))
					.addTextArea((textArea) => {
						textArea.setValue(agentSettings.env).onChange(async (value) => {
							agentSettings.env = value;
							await this.plugin.saveSettings();
						});
						if (id === "codex") {
							// A new `CODEX_HOME` is a new profile: its config.toml gets the managed
							// lines once the field is left, not on every keystroke of a path.
							let configPath = this.plugin.codexConfigPath();
							textArea.inputEl.addEventListener("change", () => {
								const next = this.plugin.codexConfigPath();
								if (codexProfileNeedsSync(configPath, next, (dir) => existsSync(dir)) && agentSettings.enabled) {
									this.plugin.noticeConfigResult(this.plugin.syncCodexConfig(), "notice.codexConfigWritten");
								}
								configPath = next;
							});
						}
						textArea.inputEl.rows = 3;
						textArea.inputEl.addClass("agent-sessions-agent-env");
					});

				if (id === "opencode") {
					this.renderOpencodeLaunch(bodyEl, agentSettings);
				}
				if (id === "claude" && agentSettings.enabled) {
					this.renderRcModeSetting(bodyEl);
				}

				const resultSetting = new Setting(bodyEl);
				if (id in detected) {
					const found = detected[id];
					const version = versions[id];
					const text = found
						? version
							? t("settings.agents.detected.foundWithVersion", { path: found, version })
							: t("settings.agents.detected.found", { path: found })
						: t("settings.agents.detected.notFound");
					resultSetting.descEl.createDiv({ cls: "agent-sessions-agent-detected", text });
					// A user with settings already saved never runs `autoDetectAgentsOnFirstRun` — if
					// "Find again" now finds an agent that's still off (e.g. installed after that
					// first run, or found only once the search order below covered a version manager),
					// offer to flip it on right here rather than making them go find the toggle above.
					if (found && !agentSettings.enabled) {
						resultSetting.addButton((button) =>
							button.setButtonText(t("settings.agents.detected.enable")).onClick(async () => {
								agentSettings.enabled = true;
								await this.plugin.saveSettings();
								redraw();
							})
						);
					}
				}
				resultSetting.addButton((button) => {
					button.setButtonText(t("settings.agents.detect.name")).onClick(async () => {
						try {
							// Also re-probes the interactive-shell PATH a session launches with
							// (`loginEnv`'s own cache) — otherwise "Find again" could find a binary
							// while a session started right after still launches with the stale PATH.
							resetLoginEnvCache();
							// A fresh redraw right away (rather than calling this button's own
							// `setDisabled` in place) so it's disabled the same way every other
							// state change here shows up — through `detecting[id]` and `redraw()`,
							// not a mix of direct component mutation and rebuilding from scratch.
							detecting[id] = true;
							redraw();
							const found = await detectAgent(id, Platform.isMacOS);
							detected[id] = found;
							versions[id] = null;
							redraw();
							versions[id] = found ? await agentVersion(found) : null;
						} finally {
							detecting[id] = false;
							redraw();
						}
					});
					button.setDisabled(!!detecting[id]);
				});
			}
		};

		redraw();
	}

	/** The Remote Control server's permission mode, shown with Claude Code enabled (as the rc
	 * switch is). Applies from the next start; leaving auto means auto asks again (`rcAcceptedAfterModeChange`). */
	private renderRcModeSetting(bodyEl: HTMLElement): void {
		const settings = this.plugin.settings;
		new Setting(bodyEl)
			.setName(t("settings.agents.rcMode.name"))
			.setDesc(t(this.plugin.rcServer.running() ? "settings.agents.rcMode.running" : "settings.agents.rcMode.desc"))
			.addDropdown((dropdown) => {
				for (const mode of RC_PERMISSION_MODES) {
					dropdown.addOption(mode, t(`settings.agents.rcMode.${mode}`));
				}
				dropdown.setValue(settings.rcServerMode).onChange(async (value) => {
					const mode = value as RcPermissionMode;
					settings.rcServerMode = mode;
					settings.rcServerAccepted = rcAcceptedAfterModeChange(mode, settings.rcServerAccepted);
					await this.plugin.saveSettings();
				});
			});
	}

	/**
	 * OpenCode's two launch settings: "Launch with" (`opencode` / `ollama launch opencode`) and,
	 * for the latter, the Ollama model — a dropdown of `ollama list`'s models next to a free-text
	 * field. The model list is loaded once per open settings tab (`ollamaModels`); it fills the
	 * dropdown in place, so the text field keeps its focus and nothing else on the page is redrawn.
	 */
	private renderOpencodeLaunch(bodyEl: HTMLElement, agentSettings: AgentSettings): void {
		const modelEl = bodyEl.createDiv();
		let fillPicker: (() => void) | null = null;
		const loadNames = async (): Promise<string[]> => {
			const ollamaBin = await locateProgram("ollama", Platform.isMacOS);
			return ollamaBin ? await listOllamaModels(ollamaBin) : [];
		};
		const drawModel = (): void => {
			modelEl.empty();
			fillPicker = null;
			if (agentSettings.launchVia !== "ollama") {
				return;
			}
			let textEl: HTMLInputElement | null = null;
			let picker: DropdownComponent | null = null;
			new Setting(modelEl)
				.setName(t("settings.agents.ollamaModel.name"))
				.setDesc(t("settings.agents.ollamaModel.desc"))
				.addDropdown((dropdown) => {
					picker = dropdown;
					dropdown.onChange(async (value) => {
						if (!value) {
							return;
						}
						agentSettings.ollamaModel = value;
						if (textEl) {
							textEl.value = value;
						}
						await this.plugin.saveSettings();
					});
				})
				.addText((text) => {
					textEl = text.inputEl;
					text
						.setPlaceholder(t("settings.agents.ollamaModel.placeholder"))
						.setValue(agentSettings.ollamaModel ?? "")
						.onChange(async (value) => {
							agentSettings.ollamaModel = value.trim();
							await this.plugin.saveSettings();
						});
				});
			fillPicker = () => {
				if (!picker) {
					return;
				}
				const models = this.ollamaModels.list ?? [];
				picker.selectEl.empty();
				picker.addOption("", t("settings.agents.ollamaModel.pick"));
				for (const name of models) {
					picker.addOption(name, name);
				}
				picker.setValue(models.includes(agentSettings.ollamaModel ?? "") ? (agentSettings.ollamaModel ?? "") : "");
			};
			fillPicker();
			void this.ollamaModels.ensure(loadNames, () => {
				if (modelEl.isConnected) {
					fillPicker?.();
				}
			});
		};

		new Setting(bodyEl)
			.setName(t("settings.agents.launchVia.name"))
			.setDesc(t("settings.agents.launchVia.desc"))
			.addDropdown((dropdown) => {
				for (const via of OPENCODE_LAUNCH_VIA) {
					dropdown.addOption(via, t(`settings.agents.launchVia.${via}`));
				}
				dropdown.setValue(agentSettings.launchVia ?? "opencode").onChange(async (value) => {
					agentSettings.launchVia = value as OpencodeLaunchVia;
					await this.plugin.saveSettings();
					drawModel();
				});
			});
		// The model row sits after the "Launch with" row, whatever order they were created in.
		bodyEl.appendChild(modelEl);
		drawModel();
	}

	/** Language: auto / Japanese / English. Changing it calls `setLang` → `saveSettings()`
	 * (each view, and this tab itself, redraws on `settings-changed`). */
	/**
	 * The `agent-sessions` program: which one is in use, and the install / reinstall / remove
	 * buttons for the copy installed from inside the plugin. A program set in the path field
	 * below, or linked into `~/bin` by `install.sh`, is only reported — the plugin didn't put it
	 * there, so it doesn't offer to replace or remove it.
	 */
	private renderBackendSetting(setting: Setting): void {
		const plugin = this.plugin;
		const bundled = plugin.bundled;
		const inUse = plugin.agentSessionsPath();
		if (!plugin.backendAvailable()) {
			setting.setDesc(t("settings.backend.missing"));
			setting.addButton((button) =>
				button
					.setButtonText(t("action.installBackend"))
					.setCta()
					.onClick(() => plugin.openInstallBackend(() => this.redraw()))
			);
			return;
		}
		if (!bundled || inUse !== launcherPath(bundled.dir)) {
			setting.setDesc(t("settings.backend.external", { path: inUse }));
			return;
		}
		setting.setDesc(t("settings.backend.bundled", { dir: bundled.dir, python: bundled.python }));
		setting.addButton((button) =>
			button.setButtonText(t("action.reinstall")).onClick(() => plugin.openInstallBackend(() => this.redraw(), undefined, "action.reinstall"))
		);
		setting.addButton((button) =>
			markDestructive(button)
				.setButtonText(t("action.uninstallBackend"))
				.onClick(() => {
					new ConfirmModal(this.app, t("uninstall.confirm", { dir: bundled.dir }), t("action.uninstallBackend"), () => {
						void plugin.uninstallBackend().then(
							() => {
								new Notice(t("uninstall.done"));
								this.redraw();
							},
							(err: unknown) => new Notice(t("uninstall.failed", { error: String(err) }))
						);
					}, dialogHeaderSpec(plugin, "action.uninstallBackend", null)).open();
				})
		);
	}

	/** The welcome guide's buttons: continue it (while it can be), or show it from the start. */
	private renderOnboardingSetting(guide: Setting): void {
		if (canContinue(this.plugin.settings.onboardingProgress)) {
			guide.addButton((button) =>
				button.setCta().setButtonText(t("action.continueWelcome")).onClick(() => this.plugin.openOnboarding("continue"))
			);
		}
		guide.addButton((button) => button.setButtonText(t("action.showWelcome")).onClick(() => this.plugin.openOnboarding("restart")));
	}

	private renderLanguageSetting(setting: Setting): void {
		setting.addDropdown((dropdown) =>
				dropdown
					.addOptions(languageOptions())
					.setValue(this.plugin.settings.language)
					.onChange(async (value) => {
						this.plugin.settings.language = value as AgentSessionsSettings["language"];
						this.plugin.applyLanguage();
						await this.plugin.saveSettings();
						this.redraw();
					})
			);
	}

	/** Only for displaying the current keybindings.json's Chat `enter` value — never used to change it. */
	private currentEnterBindingText(keybindingsPath: string): string {
		const info = readEnterMode(keybindingsPath);
		switch (info.mode) {
			case "unreadable":
				return t("settings.submitKey.currentUnreadable", { path: keybindingsPath });
			case "custom":
				return t("settings.submitKey.currentCustom", { raw: info.raw ?? "" });
			case "newline":
				return t("settings.submitKey.currentNewline");
			case "submit":
				return t("settings.submitKey.currentSubmit");
		}
	}

	/** The submit-key setting. Reads `keybindings.json` and shows the current value every time this is opened. */
	private renderSubmitKeySetting(setting: Setting, keybindingsPath: string): void {
		setting.descEl.createDiv({
			text: t("settings.submitKey.desc"),
		});
		setting.descEl.createDiv({ text: this.currentEnterBindingText(keybindingsPath) });
		setting.addDropdown((dropdown) => {
			// Non-macOS doesn't offer cmd+enter (Command — on non-macOS that's Super).
			for (const key of submitKeyChoices(Platform.isMacOS)) {
				dropdown.addOption(key, submitKeyOptionLabel(key, Platform.isMacOS));
			}
			dropdown.setValue(this.plugin.settings.submitKey);
			dropdown.onChange((value) => {
				const current = this.plugin.settings.submitKey;
				if (!this.plugin.requestSubmitKey(value as SubmitKey, () => this.redraw())) {
					// Revert the dropdown's appearance until confirmed (the redraw rebuilds it once applied).
					dropdown.setValue(current);
				}
			});
		});
	}

	/**
	 * The editor-key setting: the key that opens the agent's external editor (the built-in editor
	 * pane). A key other than Ctrl+G is written into Claude Code's `keybindings.json`, Codex's
	 * `config.toml` and OpenCode's `tui.json` after a confirmation; going back to Ctrl+G takes
	 * it out of the first two again (OpenCode's `editor_open` is written for every choice, since
	 * its own default is a different key).
	 */
	private renderEditorKeySetting(setting: Setting, keybindingsPath: string): void {
		const applyAndSave = (next: EditorKey) => {
			const result = applyEditorKey(keybindingsPath, next);
			this.plugin.settings.editorKey = next;
			void this.plugin.saveSettings();
			this.plugin.noticeConfigResult(result, "notice.keybindingsWritten");
			this.plugin.noticeConfigResult(this.plugin.syncCodexConfig(), "notice.codexConfigWritten");
			this.plugin.syncOpencodeTui();
			this.redraw();
		};

		setting.addDropdown((dropdown) => {
			for (const key of EDITOR_KEYS) {
				dropdown.addOption(key, editorKeyLabel(key, Platform.isMacOS));
			}
			dropdown.setValue(this.plugin.settings.editorKey);
			dropdown.onChange((value) => {
				const next = value as EditorKey;
				const current = this.plugin.settings.editorKey;
				if (next === current) {
					return;
				}
				if (next !== DEFAULT_SETTINGS.editorKey) {
					const agents = this.plugin.settings.agents;
					const vars = { key: editorKeyLabel(next, Platform.isMacOS) };
					const message =
						(agents.codex.enabled
							? t("confirm.writeEditorKey.messageWithCodex", vars)
							: t("confirm.writeEditorKey.message", vars)) +
						(agents.opencode.enabled ? t("confirm.writeEditorKey.opencodeNote", vars) : "");
					new ConfirmModal(this.app, message, t("action.write"), () => applyAndSave(next)).open();
					// Revert the dropdown's appearance until confirmed (the redraw rebuilds it once applied).
					dropdown.setValue(current);
				} else {
					applyAndSave(next);
				}
			});
		});
	}

	/**
	 * Warns when `keybindings.json`'s `Chat.enter` disagrees with the `submitKey` setting (e.g.
	 * the file has `chat:newline` but the setting is still `enter`). "Match the file" runs
	 * `syncSubmitKeyFromKeybindings()`.
	 */
	private submitKeyMismatched(keybindingsPath: string): boolean {
		const info = readEnterMode(keybindingsPath);
		const submitKey = this.plugin.settings.submitKey;
		return (info.mode === "newline" && submitKey === "enter") || (info.mode === "submit" && submitKey !== "enter");
	}

	/** The row shown while `submitKeyMismatched`: what disagrees, and a button to match the file. */
	private renderSubmitKeyMismatch(setting: Setting): void {
		setting.descEl.createSpan({
			text: t("settings.submitKeyMismatch.desc"),
			cls: "agent-sessions-settings-mismatch",
		});
		setting.addButton((button) =>
			button.setButtonText(t("action.matchFile")).onClick(async () => {
				const changed = await this.plugin.syncSubmitKeyFromKeybindings();
				if (changed) {
					new Notice(t("notice.matchedKeybindings"));
				}
				this.redraw();
			})
		);
	}
}
