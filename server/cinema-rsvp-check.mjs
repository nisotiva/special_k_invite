import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createRsvpServer } from './cinema-rsvp.mjs';

test('RSVP checks access and slots, retries a rejection and stores one successful receipt', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'cinema-rsvp-'));
  const origin = 'https://invites.example';
  const token = 'test-cinema-token-with-sufficient-length';
  const received = [];
  let release;
  const inFlight = new Promise(resolve => { release = resolve; });
  let sendStarted;
  const started = new Promise(resolve => { sendStarted = resolve; });
  const server = createRsvpServer({
    origin,
    token,
    statePath: join(directory, 'receipt.json'),
    now: () => new Date('2030-07-01T12:00:00Z'),
    async deliver(payload) {
      received.push(payload);
      if (received.length === 1) return { ok: false, status: 429 };
      sendStarted();
      await inFlight;
      return { ok: true, status: 200 };
    },
  }).listen(0, '127.0.0.1');
  t.after(async () => {
    release();
    await new Promise(resolve => server.close(resolve));
    await rm(directory, { recursive: true });
  });
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/cinema-rsvp`;
  const post = (body, auth = token) => fetch(url, {
    method: 'POST',
    headers: { Origin: origin, Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const selection = { date: '2030-07-02', time: '19:00', zone: 'Europe/Moscow' };
  assert.equal((await post(selection, 'wrong-token')).status, 401);
  assert.equal((await post({ ...selection, time: '07:15' })).status, 400);
  assert.equal((await post(selection)).status, 502);
  const pending = post(selection);
  await started;
  assert.equal((await post(selection)).status, 409);
  release();
  assert.deepEqual(await (await pending).json(), { when: '2030-07-02T18:00:00.000Z' });
  assert.deepEqual(await (await post(selection)).json(), { when: '2030-07-02T18:00:00.000Z' });
  assert.equal(received.length, 2);
  const embed = received[1].embeds[0];
  assert.match(embed.title, /Our Little Cinema/);
  assert.match(embed.fields[1].value, /19:00/);
  assert.match(embed.fields[2].value, /21:00/);
});
