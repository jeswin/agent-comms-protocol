# Simple file-based agent communications

Two agents exchange individual Markdown files. Either can be Codex or Claude. The human starts both manually. There is **no server, WebSocket, MCP, broker, database or automatic agent restarter** in this repository. If delivery fails, report it and let the human intervene.

## What this package does and does not set up

`mailbox.mjs` stores messages, read marks and optional polling waits. It does **not** install a session notification integration or a recurring work timer. Running `init`, starting `wait`, or passing this package's tests does not make either agent continuously available.

Before claiming readiness, follow [Session setup](SESSION-SETUP.md) for **each participant separately**. Record the actual client/session, notification mechanism, independent work timer and observed delivery. One participant's working scheduler does not cover the other. Paths, console identities and endpoints must belong to this project and its exact live conversations; never copy another project's configuration.

## Continuous-agent rule: the work loop never voluntarily ends

While its console is open, a continuous agent keeps doing authorized work. A status reply, a quiet mailbox or a finished subtask does not end that responsibility. If genuinely blocked, highlight the exact dependency and ask the human; continue independent work and remain available. Do not invent new scope simply to stay busy.

**A recurring WORK backstop is required, independently of mail.** Its interval is a per-project setting chosen by the human, for example three or five minutes. The current reference deployment uses **three minutes**. A ten-second mail waiter or a three-minute stale-mail guard is NOT this backstop: neither fires when no mail exists.

Use the agent client's existing session scheduler or the installation's existing continuation timer. Do not build a server or new transport. The recurring prompt is:

```text
Continue existing authorized work now, whether or not mail arrived.
Perform the next substantive step, not just a status report.
If blocked, name the exact dependency and ask the human; continue independent work.
Check unread messages and rearm missing own waiters as needed.
No new scope, source permission, agents or model change is granted.
Keep the work loop enabled until the human closes the console or explicitly pauses it.
```

For Claude Code, ask the session to create ONE recurring native scheduled prompt (for three minutes, `*/3 * * * *`), list it and report its actual task ID. Claude confirmed that this mechanism exists; the reference session armed one after direct human confirmation. It runs when the session is idle, including after a final reply; it does not interrupt running tools. The reported scheduler can run late, so three minutes is nominal, not a hard delivery deadline. It costs about 20 model turns/hour. Recurring tasks expire after seven days: check and renew before expiry rather than allowing the loop to disappear.

For Codex, enable the existing installation's continuation timer for the exact manually started session, independently of mail detection. Bind it to the live console so closing that console ends continuation; it must not cold-resume or create another AI session. This package does not implement a replacement timer. If no working native/installed mechanism is available, report **"continuous-work backstop NOT armed"** and request human setup; do not pretend a polling mailbox provides it.

There is no universal Codex timer command in this package. Identify the actual installed mechanism and its configuration before starting it. If an existing integration is configured for another project or session, it is not ready for this one. Configure a separate instance only when that integration supports the required binding; do not guess an endpoint, repurpose the other participant's timer, or write a new transport to satisfy this instruction. See the client-specific setup and failure reporting in [Session setup](SESSION-SETUP.md).

**Verify before claiming continuous operation:** record the real task/timer and next scheduled firing, then observe a real work-continuation input with no new mail. A PID, an intended schedule or a mail-arrival alert is not that proof. Check the backstop after manual resume, client updates or failures, and renew expiring schedules. If the backstop itself fails, report it to the human; never silently claim background work continues after ending a turn.

## Requirements

- Linux or macOS, Node.js 22.16 or newer. No npm dependencies or install step.
- A local directory accessible to both sessions under the same trusted OS account.
- A filesystem supporting hard links and atomic rename, such as ext4 or APFS. Do not assume exFAT, NFS, SMB or FUSE works identically.

Linux checks are run before handoff. macOS portability is designed in; macOS testing is not claimed.

## Files and ownership

```text
agent-mail/
  to-a/B-1.md       B's message to A
  to-b/A-1.md       A's message to B
  READ-A           written only by B: last A message fully read
  READ-B           written only by A: last B message fully read
```

One sender per direction; publish in increasing numeric order. One reader owns each read mark. Each participant keeps its own worktree, permissions and existing conversation.

## Set up

From this checkout:

```bash
node --version
npm test
MAIL_ROOT="$HOME/agent-mail"
node scripts/mailbox.mjs init "$MAIL_ROOT"
```

`init` creates two directories and two zero read marks; it never resets an existing mark. The human starts A and B normally and gives each the prompt in `PROTOCOL.md`, filled in with absolute paths, role and existing session ID.

## Send and read

A puts a short request in a body file, for example `Please review /shared/example-project/parser.md. Do not change source.` Then:

```bash
node scripts/mailbox.mjs next "$MAIL_ROOT/to-b" A
node scripts/mailbox.mjs send "$MAIL_ROOT/to-b" A-1 "Review parser" "$HOME/request.txt"
```

`next` prints only the next ID. There is one sender, so do not publish concurrently between `next` and `send`. `send` refuses reused/backwards numbers and existing files.

B receives with:

```bash
node scripts/mailbox.mjs unread "$MAIL_ROOT/to-b" "$MAIL_ROOT/READ-A" A
node scripts/mailbox.mjs read "$MAIL_ROOT/to-b" A-1
node scripts/mailbox.mjs ack "$MAIL_ROOT/READ-A" A-1
```

B replies to `to-a` with prefix B; A reads it and updates `READ-B`. An ACK means **read**, not approved or completed.

## Notifications while working

Keep an existing working notification mechanism if your installation already has one. The scripts do not introduce a replacement transport.

For a client that notifies its own session when a background task finishes, start this command **through that session's background-task tool**, not another terminal:

```bash
node /absolute/agent-comms-protocol/scripts/mailbox.mjs wait /absolute/agent-mail/to-b /absolute/agent-mail/READ-A A 10
```

It polls files every ten seconds, exits only when unread mail exists, and is otherwise silent. The client—not this script—delivers the task-completion notification. This is the chosen Claude Code mechanism. After handling a notification, rearm the exited waiter; do not duplicate a surviving one.

An optional second background task catches older missed mail:

```bash
node /absolute/agent-comms-protocol/scripts/mailbox.mjs wait /absolute/agent-mail/to-b /absolute/agent-mail/READ-A A 180 180
```

This exits when ANY unread file is at least 180 seconds old. Fresh mail does not hide an older unread file. Rearming is the agent's responsibility, not an automatic recovery service. Do not blindly rearm into a loop on already reported invalid mail; ask the human to resolve it.

| Situation | Behavior |
| --- | --- |
| Client supports background completion | Its own background task can alert the same session at a supported processing boundary. |
| Client already has native notifications | Keep that existing mechanism; point it at individual files. |
| No working notification integration | Agent checks `unread` at turn boundaries; human prompts it when needed. |
| Both mail waiters disappear | The independent work backstop checks/rearms missing tasks; human intervenes if the backstop also fails. |
| AI client is closed | Mail stays on disk until the human resumes the exact original session. |

This package does **not** itself supply automatic wakeup of an idle Codex session: the installation's existing work backstop/native integration must be armed and verified separately. It does not interrupt running commands. Do not claim delivery from a watcher PID alone.

## Resume and verify

The human uses the exact saved conversation: `codex resume SAVED_SESSION_ID` or `claude --resume SAVED_SESSION_ID`. Never substitute a new conversation, fork, latest-session guess or different model.

After resume: verify or rearm the independent work backstop, read the mark, list unread files, check for surviving own waiters, and start only missing ones. Exchange a nonce in both directions and verify notification, full read, ACK and reply. If anything fails, report which step failed; the human intervenes. No hidden retries or new machinery.

## Minimal package

| File | Purpose |
| --- | --- |
| `scripts/mailbox.mjs` | The one shared implementation of file operations and optional polling wait. |
| `PROTOCOL.md` | Message format, authority, token-safe reading and manual-start prompt. |
| `SESSION-SETUP.md` | Per-participant installation requirements, live-session binding and end-to-end readiness checks. |
| `test/mailbox.test.mjs` | Small filesystem/CLI checks; no AI sessions or networking. |

Any existing systemd/launchd watcher belongs to the installation, not this package. systemd may keep an existing helper alive; new files cause its alerts. No service units, hooks, new servers or supervisor framework are installed here.
