'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { buildPayload, idempotencyKey, requestFeedbackLink } = require('../lib/feedback-link');

function withServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: 'http://127.0.0.1:' + server.address().port });
    });
  });
}

test('buildPayload includes only the fields that are set', () => {
  assert.deepEqual(buildPayload({ formId: 'form-1', eventType: 'request.sent' }), {
    form_id: 'form-1',
    type: 'request.sent'
  });
  assert.deepEqual(
    buildPayload({ formId: 'form-1', eventType: 'order.delivered', details: 'Lunch order', customerReference: 'cust-9' }),
    {
      form_id: 'form-1',
      type: 'order.delivered',
      details: 'Lunch order',
      customer: { reference: 'cust-9' }
    }
  );
});

test('idempotencyKey is stable and API-safe', () => {
  const key = idempotencyKey({ form_id: 'f', type: 'request.sent' });
  assert.equal(key, idempotencyKey({ form_id: 'f', type: 'request.sent' }));
  assert.match(key, /^[0-9a-f]{64}$/);
});

test('requestFeedbackLink posts the event and returns the conversation link', async () => {
  let seen = null;
  const { server, baseUrl } = await withServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      seen = { method: req.method, url: req.url, headers: req.headers, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ event: { id: 'e1' }, started: true, conversation: { link: 'https://example.test/e/token' } }));
    });
  });

  try {
    const link = await requestFeedbackLink(
      { apiKey: 'rwu_test', formId: 'form-1', eventType: 'request.sent', details: 'A test event', customerReference: 'cust-1' },
      { baseUrl }
    );
    assert.equal(link, 'https://example.test/e/token');
    assert.equal(seen.method, 'POST');
    assert.equal(seen.url, '/events');
    assert.equal(seen.headers.authorization, 'Bearer rwu_test');
    assert.equal(seen.headers['idempotency-key'], idempotencyKey(seen.body));
    assert.deepEqual(seen.body, {
      form_id: 'form-1',
      type: 'request.sent',
      details: 'A test event',
      customer: { reference: 'cust-1' }
    });
  } finally {
    server.close();
  }
});

test('requestFeedbackLink reports API errors with the status and message', async () => {
  const { server, baseUrl } = await withServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(409, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: 'form_closed' } }));
    });
  });
  try {
    await assert.rejects(
      requestFeedbackLink({ apiKey: 'rwu_test', formId: 'form-1' }, { baseUrl }),
      /Rewuu API error \(409\): form_closed/
    );
  } finally {
    server.close();
  }
});

test('requestFeedbackLink reports when no conversation starts', async () => {
  const { server, baseUrl } = await withServer((req, res) => {
    req.resume();
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ started: false, repeat: true }));
    });
  });
  try {
    await assert.rejects(
      requestFeedbackLink({ apiKey: 'rwu_test', formId: 'form-1' }, { baseUrl }),
      /repeat protection/
    );
  } finally {
    server.close();
  }
});

test('requestFeedbackLink requires an API key and a form ID', async () => {
  await assert.rejects(requestFeedbackLink({ apiKey: '', formId: 'form-1' }), /API key is required/);
  await assert.rejects(requestFeedbackLink({ apiKey: 'rwu_test', formId: '' }), /Form ID is required/);
});

test('plugin exports one template tag', () => {
  const plugin = require('../index.js');
  assert.equal(plugin.templateTags.length, 1);
  const tag = plugin.templateTags[0];
  assert.equal(tag.name, 'feedbacklink');
  assert.equal(tag.displayName, 'Feedback link');
  assert.equal(typeof tag.run, 'function');
  assert.deepEqual(tag.args.map((a) => a.displayName), ['API key', 'Form ID', 'Event type', 'Details', 'Customer reference']);
});
