import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import handler from '../api/inbound.js';

// Never contact Resend: every outgoing request is answered here.
test('inbound mail is forwarded once, only when the webhook is signed', async t => {
  const calls = [];
  const id = '4ef9a417-02e9-4d39-ad75-9611e0fcc33c';
  let mail = {
    from: 'Pat <pat@example.org>', to: ['info@example.com'], subject: 'Quote\r\nBcc: x@example.org', text: 'Hello <b>', html: null,
    authentication: { spf: 'pass', dkim: 'pass' },
    attachments: [{ id: 'a1', filename: 'sink.jpg', size: 4096, content_disposition: null }, { id: 'a2', filename: 'logo.png', size: 10, content_disposition: 'inline' }],
  };
  let sendStatus = 200;
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    calls.push({ url, ...options });
    if (url.endsWith('/attachments?limit=100')) return Response.json({ data: [{ id: 'a1', download_url: 'https://files.example/a1' }, { id: 'a2', download_url: 'https://files.example/a2' }] });
    if (url.includes('/emails/receiving/')) return Response.json(mail);
    return Response.json({ id: 'sent' }, { status: sendStatus });
  });
  const key = Buffer.from('test-only-secret');
  Object.assign(process.env, { RESEND_API_KEY: 'test-only', RESEND_FROM: 'bookings@example.com', RESEND_TO: 'owner@example.net' });
  delete process.env.RESEND_INBOUND_KEY;
  delete process.env.RESEND_WEBHOOK_SECRET;
  const body = JSON.stringify({ type: 'email.received', data: { email_id: id } });
  async function post(payload = body, { time = Math.floor(Date.now() / 1000), sign = key } = {}) {
    const signature = createHmac('sha256', sign).update(`msg_1.${time}.${payload}`).digest('base64');
    const result = await handler.fetch(new Request('https://example.com/api/inbound', {
      method: 'POST', body: payload, headers: { 'svix-id': 'msg_1', 'svix-timestamp': String(time), 'svix-signature': `v1,AAAA v1,${signature}` },
    }));
    return result.status;
  }
  assert.equal(await post(), 503);
  process.env.RESEND_WEBHOOK_SECRET = `whsec_${key.toString('base64')}`;
  assert.equal(await post(body, { sign: Buffer.from('another-secret') }), 401);
  assert.equal(await post(body, { time: Math.floor(Date.now() / 1000) - 3600 }), 401);
  assert.equal(await post(JSON.stringify({ type: 'email.received', data: { email_id: '../x' } })), 400);
  assert.equal(await post(JSON.stringify({ type: 'email.sent', data: { email_id: id } })), 200);
  assert.equal(calls.length, 0);

  assert.equal(await post(), 200);
  const sent = calls.at(-1);
  assert.equal(sent.url, 'https://api.resend.com/emails');
  assert.equal(sent.headers['Idempotency-Key'], `inbound-${id}`);
  const out = JSON.parse(sent.body);
  assert.equal(out.from, 'bookings@example.com');
  assert.deepEqual(out.to, ['owner@example.net']);
  assert.deepEqual(out.reply_to, ['pat@example.org']);
  assert.doesNotMatch(out.subject, /[\r\n]/);
  assert.match(out.html, /Hello &lt;b&gt;/);
  assert.deepEqual(out.attachments, [{ filename: 'sink.jpg', path: 'https://files.example/a1' }]);

  // Our own sending address and mail failing both sender checks are dropped without sending.
  const before = calls.filter(c => c.url === 'https://api.resend.com/emails').length;
  mail = { ...mail, from: 'bookings@example.com' };
  assert.equal(await post(), 200);
  mail = { ...mail, from: 'spam@example.org', authentication: { spf: 'fail', dkim: 'fail' } };
  assert.equal(await post(), 200);
  assert.equal(calls.filter(c => c.url === 'https://api.resend.com/emails').length, before);

  mail = { ...mail, authentication: { spf: 'pass', dkim: 'fail' }, attachments: [] };
  sendStatus = 409;
  assert.equal(await post(), 200);
  sendStatus = 500;
  assert.equal(await post(), 502);
});
