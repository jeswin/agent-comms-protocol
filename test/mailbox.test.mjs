import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { acknowledge, messageByteLimit, publishMessage, readMark, readMessage, unreadMessages, waitForUnread } from '../scripts/mailbox.mjs';

const cli = fileURLToPath(new URL('../scripts/mailbox.mjs', import.meta.url));

function fixture(testContext) {
  const root = mkdtempSync(join(import.meta.dirname, '.fixture-'));
  const inbox = join(root, 'inbox');
  const ackFile = join(root, 'READ-A');
  mkdirSync(inbox);
  writeFileSync(ackFile, 'A-0\n');
  testContext.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, inbox, ackFile, prefix: 'A' };
}

test('both directions use ordered files and independent monotonic read marks', testContext => {
  for (const prefix of ['A', 'B']) {
    const channel = fixture(testContext);
    writeFileSync(channel.ackFile, `${prefix}-0\n`);
    for (const number of [1, 2]) publishMessage(channel.inbox, `${prefix}-${number}`, 'Subject', 'body');
    assert.deepEqual(unreadMessages(channel.inbox, channel.ackFile, prefix).map(message => message.id), [`${prefix}-1`, `${prefix}-2`]);
    acknowledge(channel.ackFile, `${prefix}-1`);
    assert.deepEqual(unreadMessages(channel.inbox, channel.ackFile, prefix).map(message => message.id), [`${prefix}-2`]);
    assert.throws(() => acknowledge(channel.ackFile, `${prefix}-0`), /backwards/u);
  }
});

test('publication refuses overwritten, backwards, zero and oversized messages', testContext => {
  const channel = fixture(testContext);
  assert.throws(() => publishMessage(channel.inbox, 'A-0', 'Zero', 'body'), /starts at 1/u);
  assert.throws(() => publishMessage(channel.inbox, 'A-1', 'Large', 'x'.repeat(messageByteLimit)), /16 KiB/u);
  publishMessage(channel.inbox, 'A-1', 'Original', 'unchanged');
  assert.throws(() => publishMessage(channel.inbox, 'A-1', 'Overwrite', 'wrong'), /never overwrite/u);
  assert.equal(readMessage(channel.inbox, 'A-1').text.includes('unchanged'), true);
  assert.throws(() => readMessage(channel.inbox, '../A-1'), /Invalid/u);
});

test('drafts are ignored and an invalid file does not hide a later valid message', testContext => {
  const channel = fixture(testContext);
  writeFileSync(join(channel.inbox, '.A-1.tmp'), 'draft');
  writeFileSync(join(channel.inbox, 'A-1.md'), '### A-1 incomplete\n');
  publishMessage(channel.inbox, 'A-2', 'Valid', 'body');
  const unread = unreadMessages(channel.inbox, channel.ackFile, 'A');
  assert.equal(unread.length, 2);
  assert.match(unread[0].error, /Incomplete/u);
  assert.equal(unread[1].id, 'A-2');
  assert.throws(() => readMessage(channel.inbox, 'A-1'), /Incomplete/u);
});

test('wait catches mail from before startup and mail arriving during a poll', async testContext => {
  const channel = fixture(testContext);
  const waiting = waitForUnread({ ...channel, intervalSeconds: 1 });
  publishMessage(channel.inbox, 'A-1', 'Arrived', 'body');
  assert.equal((await waiting)[0].id, 'A-1');
  assert.equal((await waitForUnread(channel))[0].id, 'A-1');
  assert.equal(readMark(channel.ackFile, 'A'), 'A-0');
});

test('stale guard checks an older unread file even when newer mail is fresh', async testContext => {
  const channel = fixture(testContext);
  const old = publishMessage(channel.inbox, 'A-1', 'Old', 'body');
  const timestamp = new Date(Date.now() - 240000);
  utimesSync(old, timestamp, timestamp);
  publishMessage(channel.inbox, 'A-2', 'Fresh', 'body');
  assert.deepEqual((await waitForUnread({ ...channel, minimumAgeSeconds: 180 })).map(message => message.id), ['A-1']);
});

test('quiet wait can be cancelled without a notification heartbeat', async testContext => {
  const channel = fixture(testContext);
  const controller = new AbortController();
  const waiting = waitForUnread({ ...channel, signal: controller.signal });
  controller.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
});

test('CLI lists bounded metadata, computes the next ID and preserves marks on init', testContext => {
  const channel = fixture(testContext);
  for (let number = 1; number <= 21; number += 1) publishMessage(channel.inbox, `A-${number}`, 'Subject', 'PRIVATE BODY');
  const listed = spawnSync(process.execPath, [cli, 'unread', channel.inbox, channel.ackFile, 'A'], { encoding: 'utf8' });
  assert.equal(listed.status, 0);
  assert.equal(JSON.parse(listed.stdout).unread.length, 20);
  assert.equal(JSON.parse(listed.stdout).remaining, 1);
  assert.equal(listed.stdout.includes('PRIVATE BODY'), false);
  assert.equal(spawnSync(process.execPath, [cli, 'next', channel.inbox, 'A'], { encoding: 'utf8' }).stdout.trim(), 'A-22');
  acknowledge(channel.ackFile, 'A-9');
  assert.equal(spawnSync(process.execPath, [cli, 'init', channel.root]).status, 0);
  assert.equal(readFileSync(channel.ackFile, 'utf8'), 'A-9\n');
});
