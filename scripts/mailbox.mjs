import { linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

export const messageByteLimit = 16384;
const identityPattern = /^([A-Z][A-Z0-9]*)-(\d+)$/u;

export function parseIdentity(identity) {
  const match = identityPattern.exec(identity);
  if (!match || !Number.isSafeInteger(Number(match[2]))) throw new Error('Invalid message ID');
  return { prefix: match[1], number: Number(match[2]) };
}

function identities(inbox, prefix) {
  return readdirSync(inbox, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => entry.name.slice(0, -3))
    .filter(identity => identityPattern.test(identity) && parseIdentity(identity).prefix === prefix)
    .sort((left, right) => parseIdentity(left).number - parseIdentity(right).number);
}

export function readMark(ackFile, prefix) {
  const identity = readFileSync(ackFile, 'utf8').split('\n', 1)[0].trim();
  if (!identityPattern.test(identity) || parseIdentity(identity).prefix !== prefix) throw new Error('Missing or mismatched read mark');
  return identity;
}

export function atomicWrite(filename, text) {
  const temporary = join(dirname(filename), `.${process.pid}-${randomUUID()}.tmp`);
  writeFileSync(temporary, text, { flag: 'wx', mode: 0o600 });
  try {
    renameSync(temporary, filename);
  } finally {
    try { unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

export function readMessage(inbox, identity) {
  parseIdentity(identity);
  const filename = join(inbox, `${identity}.md`);
  const metadata = lstatSync(filename);
  if (!metadata.isFile() || metadata.size > messageByteLimit) throw new Error('Message must be a regular file of at most 16 KiB; link larger documents');
  const text = readFileSync(filename, 'utf8');
  const header = text.split('\n', 1)[0];
  if (!header.startsWith(`### ${identity} `) || text.trimEnd().split('\n').at(-1) !== `End ${identity}`) {
    throw new Error(`Incomplete or mismatched message: ${identity}`);
  }
  return { id: identity, path: filename, title: header.slice(`### ${identity} `.length), modifiedAt: metadata.mtimeMs, text };
}

export function unreadMessages(inbox, ackFile, prefix) {
  const acknowledged = parseIdentity(readMark(ackFile, prefix)).number;
  return identities(inbox, prefix)
    .filter(identity => parseIdentity(identity).number > acknowledged)
    .map(identity => {
      try {
        const { text, ...metadata } = readMessage(inbox, identity);
        return metadata;
      } catch (error) {
        return { id: identity, path: join(inbox, `${identity}.md`), title: 'Invalid message', modifiedAt: 0, error: error.message };
      }
    });
}

export function acknowledge(ackFile, identity) {
  const parsed = parseIdentity(identity);
  const previous = parseIdentity(readMark(ackFile, parsed.prefix));
  if (parsed.number < previous.number) throw new Error('Read mark cannot move backwards');
  atomicWrite(ackFile, `${identity}\n`);
}

export function publishMessage(inbox, identity, subject, body) {
  const parsed = parseIdentity(identity);
  if (parsed.number === 0) throw new Error('Message numbering starts at 1');
  if (!subject || subject.length > 200 || /[\r\n]/u.test(subject)) throw new Error('Subject must be one nonempty line of at most 200 characters');
  const text = `### ${identity} · ${new Date().toISOString()} · ${subject}\n\n${body.trimEnd()}\n\nEnd ${identity}\n`;
  if (Buffer.byteLength(text, 'utf8') > messageByteLimit) throw new Error('Message exceeds 16 KiB; link larger documents');
  mkdirSync(inbox, { recursive: true });
  const previous = identities(inbox, parsed.prefix).at(-1);
  if (previous && parseIdentity(previous).number >= parsed.number) throw new Error('Message ID must increase; never overwrite or reuse a published number');
  const temporary = join(inbox, `.${identity}.${randomUUID()}.tmp`);
  writeFileSync(temporary, text, { flag: 'wx', mode: 0o600 });
  try {
    linkSync(temporary, join(inbox, `${identity}.md`));
  } finally {
    unlinkSync(temporary);
  }
  return join(inbox, `${identity}.md`);
}

export async function waitForUnread({ inbox, ackFile, prefix, intervalSeconds = 10, minimumAgeSeconds = 0, signal }) {
  if (!Number.isFinite(intervalSeconds) || intervalSeconds < 1 || !Number.isFinite(minimumAgeSeconds) || minimumAgeSeconds < 0) {
    throw new Error('Invalid wait interval or minimum age');
  }
  while (true) {
    signal?.throwIfAborted();
    const unread = unreadMessages(inbox, ackFile, prefix).filter(message => Date.now() - message.modifiedAt >= minimumAgeSeconds * 1000);
    if (unread.length > 0) return unread;
    await sleep(intervalSeconds * 1000, undefined, { signal });
  }
}

function printMetadata(unread) {
  process.stdout.write(`${JSON.stringify({ unread: unread.slice(0, 20), remaining: Math.max(0, unread.length - 20) })}\n`);
}

export async function main(argumentsList = process.argv.slice(2)) {
  const [command, ...args] = argumentsList;
  if (command === 'init' && args.length === 1) {
    const root = resolve(args[0]);
    for (const directory of ['to-a', 'to-b']) mkdirSync(join(root, directory), { recursive: true });
    for (const prefix of ['A', 'B']) {
      const filename = join(root, `READ-${prefix}`);
      try {
        writeFileSync(filename, `${prefix}-0\n`, { flag: 'wx', mode: 0o600 });
        console.log(`Created ${filename}`);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        console.log(`Preserved existing ${filename}`);
      }
    }
  } else if (command === 'send' && args.length === 4) {
    const [inbox, identity, subject, bodyFile] = args;
    const metadata = statSync(bodyFile);
    if (metadata.size > messageByteLimit) throw new Error('Body exceeds 16 KiB; link larger documents');
    console.log(publishMessage(resolve(inbox), identity, subject, readFileSync(bodyFile, 'utf8')));
  } else if (command === 'next' && args.length === 2) {
    parseIdentity(`${args[1]}-0`);
    const previous = identities(resolve(args[0]), args[1]).at(-1);
    console.log(`${args[1]}-${previous ? parseIdentity(previous).number + 1 : 1}`);
  } else if (command === 'unread' && args.length === 3) {
    printMetadata(unreadMessages(resolve(args[0]), resolve(args[1]), args[2]));
  } else if (command === 'read' && args.length === 2) {
    process.stdout.write(readMessage(resolve(args[0]), args[1]).text);
  } else if (command === 'ack' && args.length === 2) {
    acknowledge(resolve(args[0]), args[1]);
    console.log(`Read acknowledged: ${args[1]}`);
  } else if (command === 'wait' && args.length >= 3 && args.length <= 5) {
    const [inbox, ackFile, prefix, interval = '10', age = '0'] = args;
    printMetadata(await waitForUnread({ inbox: resolve(inbox), ackFile: resolve(ackFile), prefix, intervalSeconds: Number(interval), minimumAgeSeconds: Number(age) }));
  } else {
    throw new Error('Usage: mailbox.mjs init ROOT | next INBOX PREFIX | send INBOX ID SUBJECT BODY_FILE | unread INBOX ACK PREFIX | read INBOX ID | ack ACK ID | wait INBOX ACK PREFIX [INTERVAL_SECONDS [MINIMUM_AGE_SECONDS]]');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
}
