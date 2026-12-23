import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Redis } from '@upstash/redis';
import handler from '../api/requests.js';

// Never contact Resend, including on a machine with deployment variables set.
test('request validation, private delivery and safe retries', async t => {
  const posted = [];
  let reply = () => Response.json({ id: 'accepted' });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    posted.push({ url, ...options });
    return reply();
  });
  process.env.RESEND_API_KEY = ' test-only\n';
  process.env.RESEND_FROM = 'sender@example.com';
  delete process.env.RESEND_TO;
  process.env.UPSTASH_REDIS_REST_URL = 'https://example.com';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-only';
  let count = 0;
  const counter = {
    multi() { return this; },
    incr(key) { assert.match(key, /^flomaster:requests:[a-f0-9]{64}$/); return this; },
    expire(key, seconds, option) { assert.equal(seconds, 600); assert.equal(option, 'NX'); return this; },
    async exec() { return [++count, 1]; },
  };
  t.mock.method(Redis, 'fromEnv', () => counter);
  const key = randomUUID();
  async function send(data, status, id = key) {
    const result = await handler.fetch(new Request('https://example.com/api/requests', {
      method: 'POST', body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': id, 'x-real-ip': '192.0.2.1' },
    }));
    assert.equal(result.status, status);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await result.json(), { ok: status === 200 });
  }
  const phone = '+1 (757) 555-0100';
  const callback = { type: 'callback', name: 'Jo <b>', phone, what: 'Sink\nleaks' };
  await send(callback, 503);
  process.env.RESEND_TO = 'inbox@example.com';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const date = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  const visit = { type: 'booking', name: 'Jo <b>', phone, job: 'drains', street: '123\tExample', unit: 'Apt <2>', zip: '23517', date, start: 12 };
  for (const bad of [{ zip: '00000' }, { date: today }, { start: 13 }, { job: 'unknown' }, { phone: '123' }, { unit: 'x'.repeat(51) }, { name: 'x'.repeat(101) }, { name: 'Jo\nBcc: x' }, { to: 'other@example.com' }]) {
    await send({ ...visit, ...bad }, 400);
  }
  await send(callback, 400, '');
  for (const name of ['Jo\nBcc: x', 'x'.repeat(101)]) await send({ ...callback, name }, 400);
  await send({ ...callback, what: 'x'.repeat(17000) }, 413);
  assert.equal(posted.length, 0);
  await send(visit, 200);
  assert.equal(posted[0].url, 'https://api.resend.com/emails');
  assert.equal(posted[0].headers.Authorization, 'Bearer test-only');
  const mail = JSON.parse(posted[0].body);
  assert.equal(mail.from, 'sender@example.com');
  assert.deepEqual(mail.to, ['inbox@example.com']);
  assert.match(mail.text, /Name: Jo <b>\nPhone: 7575550100.*not confirmed.*123 Example, Apt <2>, Norfolk VA 23517/s);
  // The HTML work order: customer text escaped, and links to call and to text.
  assert.match(mail.html, /123 Example, Apt &lt;2&gt;/);
  assert.doesNotMatch(mail.html, /Apt <2>|Jo <b>/);
  assert.match(mail.html, /Jo &lt;b&gt;/);
  assert.match(mail.html, /href="tel:\+17575550100"/);
  assert.match(mail.html, /href="sms:\+17575550100\?&amp;body=/);
  await send({ type: 'commercial', biz: 'Shop', addr: '123 Example', need: 'Sink\r\n' + 'x'.repeat(1995), phone }, 200);
  reply = () => Response.json({ error: phone }, { status: 429 });
  await send(callback, 502);
  reply = () => Response.json({});
  await send(callback, 502);
  reply = () => { throw Error('timeout'); };
  await send(callback, 502);
  reply = () => Response.json({ id: 'accepted' });
  await send(callback, 200);
  const keys = posted.map(p => p.headers['Idempotency-Key']);
  assert.match(keys[2], /^[a-f0-9]{64}$/);
  assert.equal(new Set(keys.slice(2)).size, 1);
  assert.equal(new Set(keys).size, 3);
  await send(callback, 200, randomUUID());
  assert.notEqual(posted.at(-1).headers['Idempotency-Key'], keys[2]);
  const named = JSON.parse(posted.at(-1).body);
  assert.equal(named.text, 'Name: Jo <b>\nPhone: 7575550100\nMessage: Sink\nleaks');
  assert.match(named.html, /Jo &lt;b&gt;/);
  // A form opened before the name was asked for still sends.
  await send({ type: 'callback', phone, what: '' }, 200);
  assert.equal(JSON.parse(posted.at(-1).body).text, 'Phone: 7575550100\nMessage: None');
  reply = () => Response.json({}, { status: 409 });
  await send(callback, 409);
  count = 10;
  await send(callback, 429);
  counter.exec = async () => { throw Error('unavailable'); };
  await send(callback, 503);
  assert.equal(posted.length, 9);
});
