import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createRsvpServer } from './cinema-rsvp.mjs';
import { cinemaCalendarToday, cinemaSlot } from '../src/cinema/slots.ts';
import { dateKey } from '../src/story/dateUtils.ts';

test('RSVP checks access and slots, retries a rejection and stores one successful receipt', { timeout: 15000 }, async t => {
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
    signal: AbortSignal.timeout(5000),
  });
  const selection = { date: '2030-12-02', time: '19:37' };
  assert.equal((await post(selection, 'wrong-token')).status, 401);
  assert.equal((await post({ ...selection, time: '07:15' })).status, 400);
  assert.equal((await post(selection)).status, 502);
  const pending = post(selection);
  const sendState = await Promise.race([started.then(() => 'started'), pending.then(response => response.status)]);
  assert.equal(sendState, 'started', 'Second delivery must reach the webhook mock');
  assert.equal((await post(selection)).status, 409);
  release();
  assert.deepEqual(await (await pending).json(), { when: '2030-12-02T16:37:00.000Z' });
  assert.deepEqual(await (await post(selection)).json(), { when: '2030-12-02T16:37:00.000Z' });
  assert.equal(received.length, 2);
  const embed = received[1].embeds[0];
  assert.match(embed.title, /Our Little Cinema/);
  assert.match(embed.fields[1].value, /19:37 МСК/);
});

test('Moscow booking accepts any future date and every minute between the inclusive endpoints', () => {
  const now = new Date('2030-12-01T22:01:00Z');
  assert.equal(dateKey(cinemaCalendarToday(now)), '2030-12-02');
  assert.equal(cinemaSlot('2030-12-01', '22:00', now), null);
  assert.equal(cinemaSlot('2030-12-02', '11:59', now), null);
  assert.equal(cinemaSlot('2030-12-02', '12:00', now).toISOString(), '2030-12-02T09:00:00.000Z');
  assert.equal(cinemaSlot('2032-02-29', '21:59', now).toISOString(), '2032-02-29T18:59:00.000Z');
  assert.equal(cinemaSlot('2032-02-29', '22:00', now).toISOString(), '2032-02-29T19:00:00.000Z');
  assert.equal(cinemaSlot('2032-02-29', '22:01', now), null);
});
