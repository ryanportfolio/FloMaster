import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import handler from '../api/requests.js';

// Never contact Resend, including on a machine with deployment variables set.
test('request validation, private delivery and safe retries', async t => {
  const posted = [];
  let reply = () => Response.json({ id: 'accepted' });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    posted.push({ url, ...options });
    return reply();
  });
  process.env.RESEND_API_KEY = 'test-only';
  process.env.RESEND_FROM = 'sender@example.com';
  delete process.env.RESEND_TO;
  const key = randomUUID();
  async function send(data, status, id = key) {
    const result = await handler.fetch(new Request('https://example.com/api/requests', {
      method: 'POST', body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': id },
    }));
    assert.equal(result.status, status);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await result.json(), { ok: status === 200 });
  }
  const phone = '+1 (757) 555-0100';
  const callback = { type: 'callback', phone, what: 'Sink\nleaks' };
  await send(callback, 503);
  process.env.RESEND_TO = 'inbox@example.com';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
  const date = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
  const visit = { type: 'booking', phone, job: 'drains', street: '123 Example', zip: '23517', date, start: 12 };
  for (const bad of [{ zip: '00000' }, { date: today }, { start: 13 }, { job: 'unknown' }, { phone: '123' }, { to: 'other@example.com' }]) {
    await send({ ...visit, ...bad }, 400);
  }
  await send(callback, 400, '');
  await send({ ...callback, what: 'x'.repeat(17000) }, 413);
  assert.equal(posted.length, 0);
  await send(visit, 200);
  assert.equal(posted[0].url, 'https://api.resend.com/emails');
  const mail = JSON.parse(posted[0].body);
  assert.equal(mail.from, 'sender@example.com');
  assert.deepEqual(mail.to, ['inbox@example.com']);
  assert.match(mail.text, /7575550100.*not confirmed.*123 Example, Norfolk VA 23517/s);
  await send({ type: 'commercial', biz: 'Shop', addr: '123 Example', need: 'Sink', phone }, 200);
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
});
