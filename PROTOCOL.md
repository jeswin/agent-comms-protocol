# Protocol and agent instructions

## Message

Each complete message is an immutable UTF-8 file `<PREFIX>-<number>.md`:

```text
### A-1 · 2026-11-13T01:00:00.000Z · Review parser

Review /shared/example-project/parser.md. Reply with findings; do not edit.

End A-1
```

The sender CLI adds that header/footer. Subjects are one line, at most 200 characters. The complete message is at most 16 KiB; link larger reports instead of embedding them. Every new message uses the next increasing sender-owned number. Never reuse an ID with different zero padding.

Publication writes a dot-name draft and atomically hard-links its final name without overwriting. Read marks use a same-directory temporary write and rename. Ignore dot-names. This prevents deliberately partial publication; it does not claim synchronous power-loss durability or network-filesystem certification.

## Read mark and authority

`READ-A` contains one line, such as `A-7`: B has fully read all published A messages through 7. B alone writes it. The same rule applies symmetrically to B messages and `READ-B`.

- Read in order; never advance over an unread file or use the newest filename as your read mark.
- A notification is not an ACK, an ACK is not approval, and approval is not a completed job.
- Completion requires a substantive reply naming the request and exact source/result.
- Duplicate alerts for the same ID are reminders, not new work.
- Missing attachments, corrupt marks or invalid messages are reported to the sender/human. Do not silently ACK past them, auto-reset state or invent a replacement request.
- The script reports invalid-file metadata without blocking alerts for other files. Reading that invalid body still fails explicitly; a human resolves the disposition before the mark advances.

The scripts cannot prove the model read or understood a file. The session follows these rules and the human retains authority. Communication never grants new work, agent/model changes or permission bypasses.

## Token-safe operations

`unread` prints at most 20 metadata entries and a remaining count, never bodies. Read one message with `read INBOX ID`, acknowledge a fully read ordered batch, then list again. There is no bulk-body/history command and no automatic attachment ingestion.

Helpers may scan filenames locally without placing history in model context. Do not `cat` an entire mailbox or state history. If migrating a historical aggregate log, extract only the exact requested letter, agree the switch, then stop writing the old log. Preserve it as history, not a second active message store.

## Prompt given to each manually started agent

Complete `SESSION-SETUP.md` for each participant. Fill in actual installation and
session values; the following prompt does not install the missing mechanisms.

```text
Read README.md and PROTOCOL.md in the agent-comms-protocol checkout.
You are participant B in this existing conversation.
Incoming: /absolute/agent-mail/to-b, prefix A.
Your sole read mark: /absolute/agent-mail/READ-A.
Outgoing: /absolute/agent-mail/to-a, prefix B.
Your role, worktree, permissions and model remain those assigned by the human.
Read only unread individual files, then publish your read mark.
Use the installation's existing notifications, or an in-session background wait
where supported. Do not create a server, agent, hook suite or recovery framework.
Arm ONE native/installed recurring WORK backstop at the human's per-project interval,
independent of mail; for the reference project it is three minutes.
Record the actual mechanism/task, exact session and live-console binding, interval,
next firing and expiry if applicable. Do not copy another project's values.
If no supported mechanism is available, report continuous-work backstop NOT armed
and the exact missing installation support. Do not claim readiness from this prompt.
The work loop never voluntarily ends while this console is open. Keep doing authorized
work even with no incoming mail. A status reply does not mean work continues afterward.
If blocked, highlight the exact dependency and ask the human, continue independent work,
and keep the backstop enabled. Do not invent additional scope.
After a manual resume verify the work backstop, inspect unread mail and surviving
waiters, and rearm only missing ones. Report failures rather than inventing fixes.
Confirm both-direction delivery with a nonce, full read, ACK and ordinary reply.
Also observe an actual scheduled work tick WITHOUT new mail before claiming liveness.
Report mail detection, session delivery, read/ACK/reply and no-mail continuation
separately; a working step never proves the later steps.
```

For A exchange A/B and `to-a`/`to-b`. Record actual session IDs and absolute paths in the project instructions, not by guessing another project's endpoints.

## Work continuation is separate from communication

| Mechanism | Runs without new mail? | Role |
| --- | --- | --- |
| Mail waiter | No | Notify on unread files. |
| Stale-mail guard | No | Expose unread mail that was missed. |
| Recurring work backstop | Yes | Continue authorized work even after an individual response ends. |

The human chooses the interval; never confuse a three-minute stale-mail guard with a three-minute work loop. Keep exactly one session-bound work backstop, verify a real firing, renew expiring native schedules and check it after resume. Closing the console or an explicit human pause ends continuation. An idle waiting state may require human input, but must not be misreported as work running in the background.

## Deliberate limits

This is trusted same-account local communication, not a security boundary between agents. Files use mode `0600`. No scripts execute message bodies, connect to a network or start an AI process. Exactly-once side effects, crash-proof power-loss transactions and guaranteed idle-session wakeups are not claimed. For an uncertain build/migration/job outcome, inspect its actual result before retrying; a missing mail ACK does not prove the job never ran.
