# Usage

How to do things with Agent Sessions, what each screen shows, and what to do when something goes wrong. The [README](../README.md) has the overview, install and disclosures.

- [Welcome guide](#welcome-guide)
- [Start a session](#start-a-session)
- [Work in a session tab](#work-in-a-session-tab)
- [Switch between sessions](#switch-between-sessions)
- [Side panel](#side-panel)
- [Session states](#session-states)
- [Built-in editor](#built-in-editor)
- [Session menu](#session-menu)
- [Name and group sessions](#name-and-group-sessions)
- [Organize names and categories](#organize-names-and-categories)
- [Compact, restart, fork and change model](#compact-restart-fork-and-change-model)
- [Session analytics](#session-analytics)
- [Session manager](#session-manager)
- [Activity calendar](#activity-calendar)
- [Usage and limits](#usage-and-limits)
- [Stretch your usage limit](#stretch-your-usage-limit)
- [Agent skills](#agent-skills)
- [Remote Control server](#remote-control-server)
- [Remote Control names](#remote-control-names)
- [Settings](#settings)
- [CLI](#cli)
- [More troubleshooting](#more-troubleshooting)

## Welcome guide

It opens on first install, and after an update only when the new version has something to show.

1. Choose the language.
2. Read what Agent Sessions is.
3. Set up the program and the agents. A missing agent shows its official install command to copy, a link to its documentation, and **Detect again** (on Windows, Codex and OpenCode come from npm; Claude Code has an **Install Claude Code with WinGet** button).

   ![The Install agent-sessions dialog listing the install folder, Python, the hooks added to Claude Code's settings, and the two agent skills added to the vault](onboarding/en/install.png)

4. Start a real session, switch tabs, rename it, and send a prompt from the built-in editor. Each step is ticked as you do it; **Skip** passes one over. With Codex or OpenCode, only the tab switch is offered.
5. Read about restart, organize and the Session manager.

After an update, the guide shows only setup (when the program is missing) and what's new.

- Closing the guide keeps your place: **Continue the welcome guide** (command palette or settings) resumes it, and **Start the welcome guide from the beginning** runs it again.
- Its pictures load from GitHub while it is open; **Load the guide's pictures from GitHub** turns that off (see [Disclosures](../README.md#disclosures)).
- **Show the welcome guide after updates** stops it reopening after updates.

## Start a session

1. Click **New session** (＋) in the side panel or the Session manager.
2. If more than one agent is enabled, choose the agent.
3. Type a name, optionally as `Category: Name` (see [Name and group sessions](#name-and-group-sessions)).
4. Click **Start**. The session opens in a new tab.

![The New session dialog with Claude Code and Codex to choose from, and the name Docs: Release notes](onboarding/en/new-session.png)

- Agents are detected on first run. Turn each one on or off, and set its path and environment variables, under **Settings → Agents** (see [Settings](#settings)).
- OpenCode can also start through `ollama launch opencode` to use a local model.

## Work in a session tab

Each session is one Obsidian tab running the agent in a terminal.

- **Closing the tab or quitting Obsidian does not end the session.** Reopen it and the last screen is shown again.
- **Paths in the output** that point inside the vault become links.
- **A notice** tells you when a session in another tab finishes or needs an answer.
- **`/clear` in a Claude Code tab** starts a new session in the same tab. The tab follows the new session, the cleared one goes to the Archive, and a named session's new part is named with the next number: `Work: Report` becomes `Work: Report 2`, then `Work: Report 3`. Only a final 2 to 99 counts up: `Plan 2026` becomes `Plan 2026 2`. An unnamed session stays unnamed. `/resume` typed in the tab also moves the tab to that session, without archiving or renaming.
- **`/new` in a Codex or OpenCode tab** (in Codex also `/clear`) works the same way once the new session has its first message: the tab follows it, the earlier one goes to the Archive, and a named session's new part gets the next number. Switching to another session in those tabs (`/resume`, the session list) and `/fork` are not followed: the tab stays on the session it had.

The tab header has these buttons:

| Button | Does |
|---|---|
| **Insert current note with @** | types the open note's path as `@path` |
| **Previous instruction** | jumps to the previous prompt |
| **Next instruction** | jumps to the next prompt |
| **Last response** | jumps to the last response |

Keys inside a session tab:

| Action | macOS | Windows, Linux |
|---|---|---|
| Larger, smaller, reset font | `Cmd +`, `Cmd -`, `Cmd 0` | `Ctrl+Shift+=`, `Ctrl+Shift+-`, `Ctrl+Shift+0` |
| Copy, paste | `Cmd+C`, `Cmd+V` | `Ctrl+Shift+C`, `Ctrl+Shift+V` |
| Copy (Windows) | — | `Ctrl+C` with a selection |
| Paste (Windows) | — | `Ctrl+V` |
| Close the tab | `Cmd+W` | `Ctrl+Shift+W` |
| Command palette | `Cmd+P` | `Ctrl+Shift+P` |

On Windows and Linux, other `Ctrl+<key>` combinations go to the agent, except `Ctrl+Tab` and `Ctrl+,`, which go to Obsidian. On Windows, `Ctrl+C` without a selection interrupts the agent as usual.

`Ctrl+Z` does not leave a session suspended. On macOS and Linux, an agent that suspends itself on `Ctrl+Z` (Claude Code prints "Claude Code has been suspended") is continued at once and redraws its screen; there is no shell to type `fg` in, and none is needed.

## Switch between sessions

- **Side panel:** click a session. Its tab comes to the front, or it opens in a new tab: a running session shows its current screen, and an ended one resumes its conversation. A running [Remote Control](#remote-control-server) session opens its conversation on claude.ai instead, because it is already driven from there.
- **Tabs:** session tabs are ordinary Obsidian tabs. Click one, or use Obsidian's keys for moving between tabs.
- **Session manager:** click a row to see its details, and double-click it or press Enter to open it. The arrow keys move the selection, and `/` jumps to **Filter**.
- **Activity calendar:** click a block, then **Open session**.

## Side panel

The side panel (right sidebar) lists sessions in three groups:

| Group | Holds |
|---|---|
| **Open tabs** | sessions with a tab, including a new one before its first message |
| **Running** | sessions still running without a tab |
| **Recent** | recent sessions |

![The side panel: open tabs, running and recent sessions with state icons and categories, and the Needs input and Needs review counts at the top](onboarding/en/side-panel.png)

- The top row has buttons for a new session, the Session manager and the ⋯ menu, and the **rc** switch for [Remote Control](#remote-control-server) (Claude Code only). The ⋯ menu holds:

  | Item | Does |
  |---|---|
  | **Rescan** | reads the agents' files again |
  | **Open activity calendar** | opens the [Activity calendar](#activity-calendar) |
  | **Organize names and categories** | opens [Organize names and categories](#organize-names-and-categories) |
  | **Stretch your usage limit…** | opens [Stretch your usage limit](#stretch-your-usage-limit) |
  | **Copy the connection link** | copies the Remote Control link; shown while the server is listening |
  | **Open settings** | opens the plugin's settings |

- Each row has a state icon, an agent icon, a category chip and the name.
- A Claude Code session with scheduled work (`/loop`, a cron job or a wakeup) shows a badge. Hover it for the tasks, each schedule in words and the next run. Only a session whose process is running counts.
- The **details pane** below shows the selected session's state (its icon and name, a sentence on what it means, and a tag when it needs input or review), model, effort, the advisor model when a Claude Code session has one set with `/advisor`, connection status, context usage, total tokens and cost, and the last instruction and reply.
- At the bottom, each enabled agent's 5-hour and 7-day usage bars count down to their reset.

## Session states

The tab, the side panel and the Session manager show the same icon, color and motion for a session's state:

| State | Means |
|---|---|
| **Connecting** | the tab is connecting to the session |
| **Working** | the model is responding |
| **Running a command** | the agent is running a shell command |
| **Waiting for your answer** | a question or permission prompt is open |
| **Waiting for input** | it finished responding and you have not looked at the tab yet |
| **Scheduled run finished** | a scheduled run (`/loop`, a cron job or a wakeup) finished while you were elsewhere; opening the tab clears it |
| **Editing** | the built-in editor is open |
| **Compacted (context was reset)** | `/compact` ran and nothing has been sent to the model since — renaming, changing the model or effort, `/reload-plugins` or ending and resuming the session keep this state |
| **Idle** | nothing is happening |
| **Not connected** | the tab exists but is not connected yet |
| **Exited** | the agent has exited |
| **Error** | an error occurred |

- Animated states respect `prefers-reduced-motion`.
- A small icon next to the state shows the agent (Claude Code, Codex or OpenCode), in one color like the rest of the UI.
- States are grouped into **Needs input**, **Needs review** (which includes finished scheduled runs), **Running**, **Done**, plus **Archived**. The side panel shows the Needs input and Needs review counts, and the Session manager filters by these groups.

A Claude Code or Codex session with a `/goal` gets one more icon after its name, in the tab, the side panel and the Session manager. It sits beside the state icon and does not replace it:

| Goal | Icon | Means |
|---|---|---|
| **Goal active** | purple target, breathing slowly while the session works | `/goal` is set and not met yet |
| **Goal met** | green trophy | Claude Code's evaluator found the condition met, or Codex marked the goal complete; until your next prompt |
| **Goal judged unreachable** | grey crossed-out flag | Claude Code's evaluator judged the condition impossible, until your next prompt |
| **Goal paused** | grey pause sign | you paused the Codex goal (`/goal pause`); `/goal resume` picks it up again |
| **Goal stalled**, **Goal stopped at the usage limit**, **Goal stopped at its token budget** | grey crossed-out flag | Codex stopped working on the goal; `/goal resume` picks it up again |

- Hover the icon to see the condition and, for Claude Code, the evaluator's latest reason. The details pane shows both in full (click to expand), with when the goal was set.
- `/goal clear` removes the icon. A new `/goal` replaces the old one.
- A paused or stopped Codex goal stays until it is resumed, cleared or replaced.
- OpenCode has no `/goal`.

## Built-in editor

1. In a session, press **Ctrl+G** (the **Editor key** setting: Ctrl+G, Ctrl+Q or Option/Alt+G).
2. Write in the pane under the terminal. It has `@` file completion, autosave, and normal paste, IME and undo. The output stays visible.
3. Press **Send** to submit, or **Back to prompt (Esc)** to return without sending.

![The built-in editor under a Claude Code session: a multi-line prompt, with Model and Effort dropdowns and the Send and Back to prompt buttons above it](onboarding/en/editor.png)

- It also opens for anything the agent hands to an editor, such as `/memory` or `/keybindings`.
- For a Claude Code prompt, the bar has **Model** and **Effort** dropdowns set to the current values. If you change one, **Send** applies it with `/model` and `/effort` before the prompt.
- Each agent is configured to open its editor on the editor key.

## Session menu

Open it with ⋯ on a row, or right-click the row, in the side panel or the Session manager. The ⋯ menu of a session's tab has the same items, after Obsidian's own, once the session is listed; before that it has Rename and End session.

![A session's menu in four groups: Rename, Move to category…, Suggest name and category…; Change model…, Compact session, Restart session; Session analytics, Copy ID; End session, Archive](onboarding/en/row-menu.png)

| Item | Does |
|---|---|
| **Rename** | renames the session |
| **Move to category…** | changes its category |
| **Suggest name and category…** | asks an agent for a name and category for this session |
| **Open on claude.ai** | opens the conversation of a running Remote Control session in the browser (once its link is known) |
| **Change model…** | switches model and effort (running Claude Code sessions) |
| **Compact session** | sends `/compact` |
| **Reload skills** | sends `/reload-skills` (running Claude Code sessions) |
| **Reload plugins** | sends `/reload-plugins` (running Claude Code sessions) |
| **Fork** | starts a new Claude Code session with the same conversation |
| **Restart session** | restarts the agent in the same conversation |
| **Session analytics** | opens the turn-by-turn analysis |
| **Copy ID** | copies the session ID |
| **End session** | ends the agent; its confirmation can also archive the session |
| **Archive** | moves the session to the archive |

The "End session" confirmation has an "Archive the session" checkbox, plus "Close the tab" when the session is open in a tab. Both start unchecked, so the session ends as before unless you tick them.

**Fork** works for every Claude Code session, running or ended, including a running Remote Control session. The fork gets its own session ID and the same conversation, so the source and the fork never write to the same transcript. It opens in a tab right away; without Obsidian running it still starts in the background and shows in the list.

## Name and group sessions

Name a session `Category: Name`. Each category gets a stable color and its own group in the Session manager.

- **Rename** has one field, with a dropdown of existing categories; type a new one to create it.
- **Move to category…** changes only the category.

![The Move to category dialog for Storefront: Checkout total flicker, with the list of existing categories](onboarding/en/move-category.png)

## Organize names and categories

An agent proposes a `Category: Name` for recent sessions from their folder, first prompt, last few prompts and last reply.

1. Open the ⋯ menu of the side panel or the Session manager and choose **Organize names and categories**. For one session, use **Suggest name and category…** in its row menu.
2. The dialog says which agent it will use. Press **Suggest**.
3. Untick a suggestion you don't want, add a comment if you like, and press **Suggest again for unchecked**.
4. Press **Apply selected**. Nothing is renamed before this.

![The Organize names and categories dialog: current and suggested names side by side, with one suggestion unchecked and a comment for the next try](images/organize.png)

- It covers up to 30 recent sessions that are not archived; by default only those without a name or a category.
- Names are short noun phrases. Categories reuse your existing projects or areas where one fits, and a new one only when none does. Each suggestion has a one-line reason.
- The agent is Claude Code, else Codex, else OpenCode. With Claude Code the model is Sonnet; **Model for suggestions** switches to Haiku, which is faster.
- **Apply selected** renames the same way as **Rename**.
- It sends session excerpts to that agent: see [What Organize sends](../README.md#what-organize-sends).

## Compact, restart, fork and change model

All of them are in the session's ⋯ menu (see [Session menu](#session-menu)).

**Compact session** sends `/compact`, the agent's own command that shortens the conversation to free up context. It is greyed out right after a compaction, while the state reads **Compacted (context was reset)**. A session that is not running is started in the background for it, the same way as for **Rename**.

**Reload skills** and **Reload plugins** send `/reload-skills` and `/reload-plugins` to a running Claude Code session, so a skill or plugin you just added or changed takes effect without a restart. Both are greyed out when the session is not running, and they are not shown for Codex and OpenCode.

**Restart session** ends the agent and resumes the same conversation in the same tab. Use it after changing settings, hooks, skills or environment.

1. Open the session's ⋯ menu. (Restart is there for running sessions.)
2. Choose **Restart session**. If the session is busy, it asks first.

**Fork** (Claude Code) starts a new session with the same conversation and its own id, so the source and the fork never write to the same transcript. It works whether the source is running or ended, a running Remote Control session included. The fork opens in a tab right away; without Obsidian running it still starts in the background and appears in the list. A failure shows the reason in a notice.

![A session's menu with Restart session highlighted](onboarding/en/restart.png)

**Change model…** (running Claude Code sessions) picks a model (an alias such as Opus, Sonnet or Haiku, or a full model ID) and an effort level, and sends `/model` and `/effort` for what changed. `/model` also becomes Claude Code's default for new sessions.

## Session analytics

Shows what one session used: cost, tokens, tools and time, for the whole session and for each prompt. Open it with **Session analytics** in the session's ⋯ menu or in the session tab's ⋯ menu.

![Session analytics for Storefront: Checkout total flicker: cards for cost, tokens, turns and duration; input, output and tool-use bars; and one row per prompt with its time, input, output and cost](images/analytics.png)

| Part | Shows |
|---|---|
| **Cost** | estimated cost in dollars |
| **Tokens** | input tokens, with output below |
| **Turns** | number of turns |
| **Duration** | first prompt to last reply |
| **Input** | uncached, cache read, cache write |
| **Output** | response and thinking |
| **Tool use** | calls per tool, top 12 |

- A turn is one prompt you sent and everything the agent did until the next one. The table lists each turn's time, prompt (its first 60 characters), input, output and cost. Usage before the first prompt is a row of its own, **(Before first prompt)**, and counts as a turn.
- Input counts every token the model read: new (uncached) tokens, tokens read from the prompt cache, and tokens written to it. The cache read is usually most of it.
- Claude Code and Codex costs are calculated from the token counts and each model's price; OpenCode's are the cost OpenCode records. **estimated** under the cost means a Claude model in the range has no price in the plugin's list, so it was priced like Claude Opus 5. A reply with no price at all (a Codex model not in that list, or an OpenCode reply without a recorded cost) is left out of the cost, which then reads like `$1.20+`, or `—` when no reply has a price. **N without a price** under the cost card, and the tooltip on any cost marked this way, say how many replies are left out. The Session manager's costs and the details pane mark them the same way.
- The numbers come from the agent's own files, read once when the dialog opens. Open it again to update them.

To look at part of a session:

1. Click the first turn of the part. The line above the cards reads "#3– (click the end row)".
2. Click the last turn. The cards and bars now count only those turns, and the line reads "#3–#7".
3. Press **Whole** to go back to the whole session. Clicking the first turn again before choosing the last does the same.

**Copy** copies the cards and the rows in the current range as Markdown.

## Session manager

The Session manager is what a new empty tab shows. It also opens from **Session manager** in the side panel and the command palette. Opening it never starts a session.

![The Session manager: sessions grouped by category with model, effort and cost, and below, the 5-hour and 7-day windows and cost per category](images/manager.png)

- **Session list.** Sessions grouped by category, plus an "Other" group and the archive. The table sorts by **Last updated**, model, effort, 5h and 7d cost, and folder.
- **Status filter** (toolbar): All, Needs input, Needs review, Running, Done, Archived.
- **Opening a session.** Double-click a row or press Enter (see [Switch between sessions](#switch-between-sessions)).
- **Analysis** (below, collapsible and resizable): 5-hour and 7-day cards with the time to reset, a weekly-pace forecast ("on track", or when it will run out), and cost by category. With more than one agent enabled, there is one section per agent.

## Activity calendar

Shows when each agent was working. Open it from the Session manager toolbar, the side panel's ⋯ menu, or the command palette (**Open activity calendar**).

![The activity calendar: a week of sessions as colored blocks, one lane per agent in each day, with hours and concurrency per agent, and the details panel for one block with its prompts and Open session](images/calendar.png)

| Mode | Shows |
|---|---|
| **7d** (default) | 7 days aligned to your usage limit's reset |
| **Week** | Sunday to Saturday, local time |
| **Day** | one day, 0:00 to 24:00 |

- **7d** follows Claude Code's 7-day window if Claude Code is enabled and its reset is known, else Codex's weekly window, else a week from Sunday. Earlier periods step back 7 days.
- In Day mode each session gets its own column instead of one lane per agent.
- The arrows move one period and stop at the current one; **Latest** returns to it. The mode is remembered. Click a date to open that day.

**Reading a block**

- A block runs from your input to the agent's last output before your next input. Your input is what you typed (a slash command too) or your answer to the agent's question. Notifications, reminders and messages from other sessions do not start a turn.
- Time sub-agents (background agents, teammates) spend working counts too.
- A pause of 30 minutes or more inside a turn is not counted.
- Turns less than 30 minutes apart join into one block. The **30 min / 1 h / 2 h** control changes this gap; the line under the title states the current one.
- A block under a minute shows as one minute and is always a few pixels tall. Overlapping sessions sit side by side.
- Sessions keep one left-to-right order everywhere: the session that started first is on the left, in every hour, every day, and in Day mode's columns. Changing the gap, the filter or the agents shown doesn't reorder them.
- The calendar shows the sessions the Session manager lists: archived sessions and unnamed child sessions started by other sessions are left out.

**Working with it**

- Hover a block for its time range and name.
- Click a block to open a details panel on the right (drag the divider to resize; **Close** to go back). It lists each of your turns in the block: when, how long, what you asked or answered, and the final reply under **Response**. Below are the session's details and **Open session**.
- Each agent's summary card (hours, sessions, peak concurrency) is also its show/hide switch. At least one agent stays on, and the choice is remembered.
- **Filter by title** narrows the blocks.
- A line marks the current time in today's column.
- The calendar reloads while it is showing: when you come back to its tab, a few seconds after a session finishes a turn, and every minute while the period includes now. It keeps your place and the open details.

## Usage and limits

- Each agent's account-wide 5-hour and 7-day windows, with the countdown to reset and a weekly-pace forecast, in the side panel and the Session manager. Claude Code's are read from its status line; when that can't tell (you used Claude elsewhere, or a window has just reset), and when you click the usage display to refresh it, Agent Sessions runs Claude Code's `/usage` for the whole account at most once every 5 minutes. `/usage` calls no model, so it costs nothing and uses none of your limit.
- A window whose limit has been reached reads 100% in red, and says when it ran out and how long before its reset ("Used up 3:26 PM (2h 12m before reset)").
- One session's cost, tokens and tools, turn by turn: [Session analytics](#session-analytics).
- They come from each agent's own local files.

## Stretch your usage limit

For when your usage limit runs out too fast: has an agent read your recent work for wasted tokens and say what to change.

1. Open the ⋯ menu of the side panel or the Session manager and choose **Stretch your usage limit…**, or run **Stretch your usage limit…** from the command palette.
2. The dialog reads the records on this machine (nothing is sent) and lists the nine checks, with the range they cover ("Covers 42 sessions from the last 7 days (28.6M tokens)."). Codex and OpenCode are analysed for the provider their conversations used most.
3. Press **Analyze**, at the bottom of the dialog (it stays in view while the list scrolls). **Details**, above it, says what is sent, how much and in how many requests, to which model, and which usage limit it counts toward; **Show what is sent** in it shows the exact text of every request.
4. Every check shows **Analyzing** until the agent's reply is read ("Checking all 9 areas"). A range too large for one request is sent in several, by period ("Read 2 of 5 parts"); a check turns to **Issue found** as soon as one part finds it. The time so far and an estimate are shown; a spinner marks the tab being analysed. **Stop analysis**, or closing the dialog, stops it; nothing of that run is kept.
5. In the result, click a row marked **Issue found** to open it. On an issue a file or setting can fix, press **Ask the agent to fix it**, check or edit the request, and press **Start**.

The nine checks:

- **Redoing the same fix**: the same fix redone again and again in one task.
- **What the first request says**: whether a short first request left out the target, the expected result or how to check it, so the agent searched around or redid work.
- **Several tasks in one conversation**: a conversation that went on after its task changed, carrying the earlier work along.
- **Very long conversations**: a conversation that went on with a very large context.
- **Large output left in the conversation**: test, log or file output that stayed in the context and was read again by later calls.
- **Cache rebuilds**: the cache written again after a break longer than its lifetime, or after a model switch mid-conversation.
- **Repeated lookups**: the sessions in a folder all reading the same files at the start.
- **What every conversation loads first**: instruction files or unused skills making each conversation start larger than usual.
- **Found by the agent**: up to three other kinds of waste the agent sees that fit none of the eight above.

What the dialog shows:

- **A row's state**: **Not analyzed**, **Queued**, **Analyzing**, **No issues**, **Issue found** with "Up to …" (the tokens fixing it could save at most), or **Not applicable**.
- **Who decides**: the agent reads the digest of every task in the range and judges all nine checks. What the local statistics noticed goes along as a hint; it does not decide a check.
- **Not applicable**: the range has nothing the check is about: no task with a follow-up (Redoing the same fix), no prompt (What the first request says), no conversation with more than one task or turn (Several tasks in one conversation), no tool call (Large output left in the conversation), nothing read from or written to a cache (Cache rebuilds), fewer than two sessions (Repeated lookups), no conversation start on record (What every conversation loads first).
- **Up to …**: worked out by the plugin from the cited tasks' own numbers, with the same formulas the statistics use for that kind of waste; the agent never sets it. An issue whose tasks were not among those sent is dropped.
- **The result**: its date, how many of the nine checks found an issue and how many tokens fixing them could save, then the range, the session count, the model and what the analysis itself cost.
- **An issue**: **How to fix it**, **What happened**, **Cause** (**The request**, **What the agent did**, **Settings** or **How you work**), quotes from the conversations, and an action.
- **Data behind this analysis**: the range's tokens, cost, cache hit rate and model calls, what was sent and the model used.
- **The range**: if the 5-hour or 7-day window is used at least as much as **Usage limit threshold**, that window; otherwise the newest calls up to the **Budget** in weighted tokens, and at least the last 24 hours, at most 7 days back.
- **Weighted tokens**: input, plus cache writes at 1.25 (five minutes) or 2 (one hour), cache reads at 0.1, and output at 5, so different usage compares on one scale.
- **The saved result**: the last result opens again the next time for an overlapping range, with the number of sessions started since. **Analyze again** runs it anew; a stopped or failed run leaves the saved one shown.

What the issues ask of you:

- **Ask the agent to fix it** starts a new session in the vault, named "Stretch your usage limit: …", in plan mode (Codex: a read-only sandbox that asks before writing; OpenCode: the plan agent — switch to build with Tab after you approve). It shows the change as a diff and waits for your approval before writing; only the listed files may change. The change applies to conversations started afterwards.
- **Copy a request template** (on Redoing the same fix and What the first request says) copies a request outline: target, expected result, how to check, what not to touch.
- Advice about habits (when to start a new conversation, which model to use) has no button. To switch to a new conversation, open a new tab.
- What is sent, and where: see [What "Stretch your usage limit" sends](../README.md#what-stretch-your-usage-limit-sends).

## Agent skills

Two skills are installed with the program, into the vault only:

| Skill | Lets an agent |
|---|---|
| `agent-sessions` | read usage and session details, list sessions and categories, find waste in a session, name a session, and start, fork or resume one when you ask |
| `agent-sessions-help` | answer questions about using the plugin |

- `agent-sessions` works from a Claude Code, Codex or OpenCode session started in the vault. It reads the 5-hour and 7-day windows and a session's tokens and cost, lists sessions with their status, category and last messages (ended ones too), and starts a new session only when you ask (in a folder, with a name, on any enabled agent; Claude Code optionally with Remote Control), forks a Claude Code session, or resumes an ended one; either opens as a tab in Obsidian right away when Obsidian is running. A new session's name takes this session's category when it has none. Exit 0 means the session is running and registered, and the command never invents a first message.
- Asked about the waste in its own session, it reads that session's statistics and conversation against the checks of **Stretch your usage limit** and says what to change. It calls no other model.
- Asked to name a session, it proposes a `Category: Name` that follows the same rules as **Suggest name and category**, preferring your existing categories. Once you agree, Obsidian renames the session (the agent's own session after its reply ends). Without Obsidian running, it gives you the `/rename` to type instead (an OpenCode session is renamed directly).
- `agent-sessions-help` answers in the language you ask in: where something is, how to rename, organize or restart, how to use the built-in editor, what is supported.

## Remote Control server

The **rc** switch in the side panel runs one Remote Control server for the vault. While it is on, claude.ai and the Claude app can start Claude Code sessions here. It needs Claude Code to be enabled.

1. Click **rc** in the side panel's top row. The first time, a dialog says the permission mode and what it allows; choose **Start server**. The switch pulses while the server starts.
2. When the switch is on and a notice says Remote Control is listening, open the Claude app or claude.ai/code and choose this vault's folder. Each connection starts a Claude Code session in the vault, and it appears in the side panel with a phone icon after the agent icon while it runs. In the CLI list it is marked `(Remote Control)`, and `json scan` gives its `remote_url`.
3. Click the switch again to stop the server. If sessions started through it are working, you are asked first, because stopping interrupts them. A vault folder has one server: a start waits for a server that is still stopping, and refuses, with the process ids in a notice, while another one runs there.

A Remote Control session runs in the Remote Control server's process, not in a tab here, and the conversation lives on claude.ai. Clicking a running one opens that conversation in the browser; if its link has not been seen yet, a notice explains that it runs on claude.ai or in the Claude app and can be forked. Once it ends, clicking it resumes it in a tab like any ended Claude Code session. **Open on claude.ai** in its row menu opens the link again, and **Fork** continues the conversation in a tab while the original keeps running.

Right-click the switch to open the server's terminal. **Copy the connection link** in the side panel's ⋯ menu copies the link while the server is listening.

| Switch | Means |
|---|---|
| off | the server is not running |
| pulsing | the server is starting |
| on | the server is listening |
| on, in the warning color | the server has stopped; click to start it again, and sessions from the last four hours come back |

- The switch is off until you click it. Loading Obsidian, rescanning and the server ending never start it.
- The server runs `claude remote-control --spawn=same-dir --permission-mode <mode>` in the vault folder and stays connected to Anthropic. Anyone signed in to your Claude account can start a session through it from claude.ai or the Claude app.
- **Remote Control permission mode**, under Claude Code in the settings, sets how those sessions use tools:

  | Mode | Sessions |
  |---|---|
  | Ask before each tool | ask before each tool (`default`) |
  | Edit files without asking | edit files without asking, ask for the rest (`acceptEdits`) |
  | Plan only, change nothing | only read and plan (`plan`) |
  | Auto, without asking (default) | use tools without asking; Claude Code's classifier blocks risky actions (`auto`) |

  A change applies the next time the server starts. In auto, when Claude Code does not accept the mode, the server starts again in `default`.
- The confirmation dialog appears the first time you turn the switch on, and again on the next start after you change the mode to auto from another mode. Otherwise the switch starts the server at once.

## Remote Control names

Separately from the server, a Claude Code session with Remote Control (started with it, or with "Enable Remote Control for all sessions" on in Claude Code's `/config`) shows the same name in Remote Control (claude.ai and the Claude app) as in Agent Sessions:

- A session named when you create it starts with that name, so its Remote Control session is created under it.
- Renaming a session sends `/rename`, which renames its Remote Control session too. For a session that is not running, Agent Sessions starts it in the background, waits for Remote Control to connect, renames it and ends it again.
- When a named session is resumed (opened again after it ended, or restarted) and Remote Control connects, Agent Sessions sends `/rename` with its current name once. Claude Code reconnects to the earlier Remote Control session without passing on a name changed while it was not connected, so this brings the two back together. The session shows one "Session renamed" line each time.

## Settings

![Settings → Agents: Claude Code and Codex turned on with their executable paths and environment variables, OpenCode turned off](onboarding/en/agents.png)

| Setting | Values |
|---|---|
| **Font**, **Font size** | terminal font |
| **Padding** | Comfortable, Compact, None |
| **Submit key** | Enter by default |
| **Editor key** | Ctrl+G, Ctrl+Q, Option/Alt+G |
| **Recent count (side panel)** | number of recent sessions |
| **Notify when waiting for input** | on, off |
| **Agents** | per agent: on/off, **Executable**, **Environment variables**, **Find again**; Claude Code also has **Remote Control permission mode** ([Remote Control server](#remote-control-server)) |
| **Launch with** (OpenCode) | `opencode` or `ollama launch opencode` |
| **Ollama model** (OpenCode) | from `ollama list`, or typed |
| **agent-sessions location** | path |
| **Scrollback lines** | terminal history |
| **Editor pane height (%)** | built-in editor height |
| **Model for suggestions** | Sonnet, Haiku |
| **Usage limit threshold** (Stretch your usage limit) | 50–95%, 80 by default |
| **Budget** (Stretch your usage limit) | 1,000,000–100,000,000 weighted tokens, 10,000,000 by default |
| **Model for the analysis** (Stretch your usage limit) | Sonnet, Opus |
| **Language** | Auto, English, 日本語 |
| **Show the welcome guide after updates** | on, off |
| **Load the guide's pictures from GitHub** | on, off |

- **Language: Auto** follows Obsidian's own language.
- **agent-sessions location** left empty uses `~/bin/agent-sessions` if it exists, else the copy installed from the plugin.
- The heights of the side panel's details pane and the Session manager's analysis panel are saved as you drag them.
- With OpenCode on, a status line row in OpenCode's session screen shows the submit-key symbol and whether the session is busy, idle or waiting. There is nothing to configure.

## CLI

```sh
agent-sessions                 # terminal UI: pick a session, attach or resume it
agent-sessions attach ID       # attach from a terminal (Ctrl+\ to detach)
agent-sessions daemon [--detach]
agent-sessions json scan|live|detail ID|usage ID [--from ISO --to ISO]|stats
agent-sessions setup [--dry-run]
agent-sessions setup --opencode   # install OpenCode's status plugin and status line only (--remove-opencode: remove just those files and restore the tui.json keybinds)
agent-sessions setup --skills     # install the agent skills into the vault (--remove-skills: remove just those)
agent-sessions new [--agent A] [--cwd DIR] [--name N] [--remote-control] [--prompt TEXT]   # start a session in the daemon and open its tab (exit 0 confirmed, 1 unconfirmed, 2 failed)
agent-sessions sessions [--query TEXT] [--agent A] [--status S] [--category C] [--limit N] [--json]   # list sessions with their status and category (ended ones too)
agent-sessions sessions --categories   # the categories, with how many sessions each has
agent-sessions resume ID|NAME [--prompt TEXT]   # resume an ended session in the daemon and open its tab (exit 0 confirmed, 1 unconfirmed, 2 failed)
agent-sessions fork ID|NAME [--prompt TEXT]   # fork a Claude Code session in the daemon and open its tab (exit 0 confirmed, 1 unconfirmed, 2 failed)
agent-sessions analyze [ID|NAME] [--tasks N]   # a session's token statistics and digest, for an agent to find waste in (default: this session)
agent-sessions suggest-name [ID|NAME] [--check NAME | --apply NAME]   # naming rules and categories, check a name, or rename through Obsidian
agent-sessions show [ID|NAME] [--json]   # one session's usage and last messages (default: this session)
agent-sessions stats [--json]     # 5-hour/7-day usage windows per agent
```

- `json`, `hook`, `status` and `edit` are the interfaces the plugin and the agents use.
- On Windows, the terminal UI (`agent-sessions` with no arguments) and `agent-sessions attach` are not available (they need `curses` and `termios`). The other commands, the built-in editor included, work.

## More troubleshooting

- **A Claude Code hook fails with something like `node: not found`** (often another plugin's hook script). Node is probably installed through a version manager (mise, nvm, asdf, volta) that loads only in an interactive shell (`.zshrc`, `.bashrc`). The plugin also reads an interactive shell's `PATH`, so the next session should work. If not, check in a terminal that `$SHELL -i -c 'echo $PATH'` includes node's folder.
- **The program cannot be installed on Windows (Python or Claude Code not found).** The install dialog offers **Install Python with WinGet** and **Install Claude Code with WinGet**; each runs `winget install` per user, without an administrator prompt, when you click it. If the dialog says WinGet is missing, update "App Installer" from the Microsoft Store. A `python.exe` that is only the Microsoft Store's empty alias is not used; install Python with WinGet or from python.org.
- **Codex or OpenCode on Windows is not found.** Install it with npm (`npm install -g @openai/codex`, `npm install -g opencode-ai`) or as an `.exe` (WinGet, Scoop, Chocolatey), then press **Find again** in its settings block. A folder outside `PATH` can be set as the agent's executable path (for example `%APPDATA%\npm\codex.cmd`).
- **Windows on ARM: an OpenCode tab stops at `bun:ffi dlopen() is not available in this build (TinyCC is disabled)`.** OpenCode's ARM64 build (the one WinGet installs on Windows on ARM) cannot start its terminal UI; this is OpenCode's own limitation. Install OpenCode's x64 build instead, which Windows runs under emulation.
- **An agent in WSL, Obsidian on Windows.** Not supported (see [Supported environments](../README.md#supported-environments)). Run Obsidian in WSL through WSLg.
