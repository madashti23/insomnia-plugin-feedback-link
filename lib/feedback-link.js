'use strict';

const crypto = require('node:crypto');
const http = require('node:http');
const https = require('node:https');

const DEFAULT_BASE_URL = 'https://rewuu.com/api/rest/v1';

function buildPayload({ formId, eventType, details, customerReference }) {
  const payload = {
    form_id: formId,
    type: eventType || 'request.sent'
  };
  if (details) {
    payload.details = details;
  }
  if (customerReference) {
    payload.customer = { reference: customerReference };
  }
  return payload;
}

function idempotencyKey(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function postJson(urlString, body, headers) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const transport = url.protocol === 'http:' ? http : https;
    const data = Buffer.from(JSON.stringify(body), 'utf8');
    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || undefined,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': data.length,
          ...headers
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') });
        });
      }
    );
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error('Request timed out')));
    req.end(data);
  });
}

async function requestFeedbackLink(options, deps = {}) {
  const baseUrl = (deps.baseUrl || options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const apiKey = (options.apiKey || '').trim();
  const formId = (options.formId || '').trim();
  const eventType = (options.eventType || 'request.sent').trim();

  if (!apiKey) {
    throw new Error('API key is required');
  }
  if (!formId) {
    throw new Error('Form ID is required');
  }

  const payload = buildPayload({
    formId,
    eventType,
    details: (options.details || '').trim(),
    customerReference: (options.customerReference || '').trim()
  });

  const response = await postJson(baseUrl + '/events', payload, {
    Authorization: 'Bearer ' + apiKey,
    'Idempotency-Key': idempotencyKey(payload)
  });

  let body = null;
  try {
    body = JSON.parse(response.text);
  } catch {
    body = null;
  }

  if (response.status < 200 || response.status >= 300) {
    let detail = response.text.slice(0, 300);
    if (body) {
      const err = body.error;
      if (typeof err === 'string') detail = err;
      else if (err && typeof err.message === 'string') detail = err.message;
      else if (typeof body.message === 'string') detail = body.message;
    }
    throw new Error('Rewuu API error (' + response.status + '): ' + (detail || 'no response body'));
  }

  if (!body) {
    throw new Error('Rewuu API returned an unreadable response');
  }
  if (!body.conversation || !body.conversation.link) {
    const reason = body.started === false
      ? (body.repeat ? 'repeat protection' : 'the form rules did not start a conversation')
      : 'no conversation link in the response';
    throw new Error('Rewuu API did not return a feedback link: ' + reason);
  }

  return body.conversation.link;
}

module.exports = { DEFAULT_BASE_URL, buildPayload, idempotencyKey, requestFeedbackLink };
