import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cinemaSlot, describeSlot } from '../src/cinema/slots.ts';

export function discordEmbed(when, zone) {
  return {
    allowed_mentions: { parse: [] },
    embeds: [{
      title: '🎬 Our Little Cinema — Два голоса, одна история',
      description: 'Даша приняла главную роль в нашем киносвидании с озвучкой фильмов.',
      color: 0x942D48,
      fields: [
        { name: 'Участница', value: 'Даша', inline: true },
        { name: 'Лондон', value: describeSlot(when, 'Europe/London'), inline: true },
        { name: 'Местное время Даши', value: describeSlot(when, zone), inline: true },
        { name: 'Время встречи', value: `<t:${Math.floor(when.getTime() / 1000)}:F>` },
      ],
      footer: { text: 'Our Little Pictures' },
    }],
  };
}

function equalsToken(header, token) {
  const sent = Buffer.from(header ?? '');
  const expected = Buffer.from(`Bearer ${token}`);
  return sent.length === expected.length && timingSafeEqual(sent, expected);
}

async function readSelection(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 2048) return null;
    chunks.push(chunk);
  }
  try {
    const { date, time, zone } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (typeof date !== 'string' || typeof time !== 'string' || typeof zone !== 'string' || zone.length > 80) return null;
    const timeZone = new Intl.DateTimeFormat('ru-RU', { timeZone: zone }).resolvedOptions().timeZone;
    return { date, time, zone: timeZone };
  } catch {
    return null;
  }
}

function discordDelivery(webhook, payload) {
  const url = new URL(webhook);
  url.search = '?wait=true';
  return fetch(url, {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
}

export function createRsvpServer({ origin, token, statePath, deliver, now = () => new Date() }) {
  return createServer(async (request, response) => {
    const send = (status, data) => response.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }).end(data ? JSON.stringify(data) : undefined);

    if (request.url !== '/cinema-rsvp') return send(404);
    if (request.headers.origin !== origin) return send(403);
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'POST');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      return send(204);
    }
    if (request.method !== 'POST') return send(405);
    if (!equalsToken(request.headers.authorization, token)) return send(401);
    if (request.headers['content-type'] !== 'application/json') return send(415);

    try {
      const selection = await readSelection(request);
      if (!selection) return send(400);
      // A completed receipt survives reloads and prevents sending a second RSVP.
      const readReceipt = async () => {
        try {
          return JSON.parse(await readFile(statePath, 'utf8'));
        } catch (error) {
          if (error.code === 'ENOENT') return null;
          throw error;
        }
      };
      const previous = await readReceipt();
      if (previous?.when) return send(200, previous);

      const when = cinemaSlot(selection.date, selection.time, now());
      if (!when) return send(400);

      const lockPath = `${statePath}.pending`;
      let lock;
      try {
        lock = await open(lockPath, 'wx', 0o600);
      } catch (error) {
        if (error.code === 'EEXIST') return send(409);
        throw error;
      }

      // Keep the lock on ambiguous delivery. Retrying an uncertain POST could duplicate the embed.
      let clearLock = false;
      try {
        const receipt = await readReceipt();
        if (receipt?.when) {
          clearLock = true;
          return send(200, receipt);
        }
        await lock.writeFile(JSON.stringify({ when: when.toISOString(), zone: selection.zone }));
        await lock.sync();
        const discord = await deliver(discordEmbed(when, selection.zone));
        if (!discord.ok) {
          clearLock = discord.status >= 400 && discord.status < 500;
          return send(clearLock ? 502 : 409);
        }
        const confirmed = { when: when.toISOString() };
        await writeFile(`${statePath}.tmp`, JSON.stringify(confirmed), { mode: 0o600, flush: true });
        await rename(`${statePath}.tmp`, statePath);
        clearLock = true;
        return send(200, confirmed);
      } finally {
        await lock.close();
        if (clearLock) await rm(lockPath, { force: true });
      }
    } catch {
      if (!response.headersSent) send(503);
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { DISCORD_WEBHOOK_URL, CINEMA_INVITE_TOKEN, CINEMA_ORIGIN, CINEMA_STATE_PATH, PORT } = process.env;
  const webhook = new URL(DISCORD_WEBHOOK_URL ?? 'about:blank');
  if (webhook.protocol !== 'https:' || !['discord.com', 'discordapp.com'].includes(webhook.hostname)
    || !/^\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+\/?$/.test(webhook.pathname)
    || webhook.username || webhook.password || webhook.port
    || !CINEMA_INVITE_TOKEN || CINEMA_INVITE_TOKEN.length < 24
    || !CINEMA_ORIGIN || !CINEMA_STATE_PATH) {
    throw new Error('Configure DISCORD_WEBHOOK_URL, CINEMA_INVITE_TOKEN, CINEMA_ORIGIN and CINEMA_STATE_PATH.');
  }
  createRsvpServer({
    origin: CINEMA_ORIGIN,
    token: CINEMA_INVITE_TOKEN,
    statePath: resolve(CINEMA_STATE_PATH),
    deliver: payload => discordDelivery(webhook, payload),
  }).listen(Number(PORT ?? 8787));
}
