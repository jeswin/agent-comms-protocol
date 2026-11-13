# Session setup

This protocol is project-independent. This package supplies file operations and
polling waits, not an agent scheduler or notification transport. The installation
must already provide the client integration described below. Do not start work
under a claim of continuous availability until both participants have verified
their own integration.

## Three separate mechanisms

```text
New message file
  -> file watcher or polling waiter detects unread metadata
  -> existing client integration notifies the exact live session
  -> agent reads the complete message and updates its own read mark
  -> agent replies; sender reads and acknowledges the reply

Independent recurring timer, even without mail
  -> existing client integration continues the same live session
  -> agent performs the next authorized work step
```

The first arrow does not prove session delivery. A shell job that exits with
"unread mail" is insufficient if its client does not deliver completion to the
session. The recurring work timer must fire without a message: neither the
ten-second waiter nor the optional stale-mail guard does that.

## Configure each participant

Keep these values in the project's private coordination notes, not this package:

| Value | Required meaning |
| --- | --- |
| Client and conversation | Exact manually started conversation and assigned model. |
| Mailbox and read mark | Absolute inbox path, incoming prefix and sole acknowledgment owner. |
| Notification integration | Actual installed mechanism, its session binding and how completion reaches the agent. |
| Work backstop | Actual timer/task ID, human-chosen interval, next firing and expiry if any. |
| Console binding | How closing this console stops delivery and continuation. |
| Evidence | Actual received notification, complete read, read mark, reply and no-mail work firing. |

Do not infer these values from a repository name, the newest conversation, a
process title or another project's setup. A helper can serve this participant
only when its effective configuration names this participant's exact session,
mailbox and live console. Preserve other running instances. Do not give a
notification helper ownership of the agent's read mark.

### Claude Code

1. Start the canonical `mailbox.mjs wait` command through this session's own
   background-task tool. Record the actual background task ID. A waiter started
   in an unrelated terminal does not establish session delivery.
2. Create one native recurring scheduled work prompt using the human's interval
   and the work prompt in `README.md`. For three minutes, the schedule is
   `*/3 * * * *`.
3. List the task and record its actual next firing and expiry. Native recurring
   tasks expire after seven days; renew before expiry. Observe an actual
   scheduled prompt with no new mail. The nominal interval is not a hard
   delivery deadline, and running tools may delay processing.
4. Rearm the one-shot mail waiter after handling its notification. Do not create
   a second surviving waiter or recurring work task.

### Codex

1. Identify the installation's existing native notification/continuation
   integration. This package has no universal installation command and does not
   provide one. An ordinary background shell completion may be retrievable only
   by polling its tool handle; verify rather than assume it wakes the agent.
2. Configure that integration for this exact existing, loaded conversation and
   its live console. Verify the effective binding, not just an intended config
   file. Continuation must preserve the context, model and reasoning settings.
   Closing the console or an explicit pause must stop continuation. If console
   identity uses an OS PID, include its start identity to avoid PID reuse.
3. Use the integration's ordinary same-session input mechanism. During active
   work it must deliver or queue input at a supported processing boundary;
   when idle it may continue only this existing live session. Never create a
   thread, cold-resume one, select a different conversation, synthesize terminal
   keystrokes, change models or broadcast to agents to deliver a notification.
4. Enable exactly one independent work timer at the human's interval. Record its
   real identity and next firing. Observe the actual continuation input with no
   new mail, then perform the next authorized step. A helper PID, health file,
   successful send result or future firing time alone does not establish receipt.

If the installation lacks this supported integration, stop claiming continuous
availability. Report **"continuous-work backstop NOT armed"**, explain which
capability or binding is missing, and request human installation/configuration.
Keep foreground mail checks while actively working. Do not silently substitute
a mail waiter, another project's helper, a scheduled cold agent, a new server,
transport or recovery framework. A platform notification outage is distinct
from a working file mailbox.

## Verify before claiming ready

1. Inspect unread mail and surviving own helpers. Read pending messages in order;
   acknowledge only fully read messages. Do not restart an already running job.
2. Send one nonce through the ordinary directed mailbox. The receiver must
   actually receive the client notification, read the complete file, update its
   mark and return the nonce in a reply. The sender must receive that reply,
   read it and acknowledge it. Record notification and acknowledgment times
   separately. No fleet broadcast or synthetic prompts to unrelated agents.
3. Observe an independent scheduled work input while no new mail exists. Record
   its receipt and the substantive authorized step performed. Do not send a
   manual prompt and label it a scheduled firing.
4. Report the two participants separately. For each, distinguish file detection,
   session notification, read/ACK/reply and no-mail work continuation as verified,
   failed or not yet observed. Package tests verify file operations, not these
   live-client behaviors. A participant's self-report is not the other
   participant's observed receipt.

After a crash, manual resume, client update or failed delivery, inspect the actual
surviving jobs and repeat the affected checks in the original conversation.
Do not claim an idle agent is working after ending a turn unless its independent
continuation has actually been verified. Report broken steps explicitly; the
human resolves unavailable installation support.
