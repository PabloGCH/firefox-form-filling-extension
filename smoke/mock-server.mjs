import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const FIXTURE_PATH = fileURLToPath(new URL('./fixture.html', import.meta.url));

const FIELD_VALUES = new Map([
  ['full name', 'Alex Morgan'],
  ['fullname', 'Alex Morgan'],
  ['email address', 'alex@example.com'],
  ['email', 'alex@example.com'],
  ['short bio', 'Smoke test bio from mock model.'],
  ['bio', 'Smoke test bio from mock model.'],
  ['country', 'ca'],
  ['subscribe to updates', true],
  ['subscribe', true],
  ['plan', 'pro'],
  ['age', '37'],
  ['offscreen field', 'Offscreen value from mock model.'],
  ['offscreenfield', 'Offscreen value from mock model.'],
]);

function normalize(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function extractDescriptors(messages) {
  if (!Array.isArray(messages)) {
    return null;
  }
  const userMessage = messages.find(
    (message) =>
      message &&
      message.role === 'user' &&
      typeof message.content === 'string',
  );
  if (!userMessage) {
    return null;
  }
  const marker =
    'Eligible form fields (JSON-encoded untrusted descriptors; no existing values are included):';
  const markerIndex = userMessage.content.indexOf(marker);
  if (markerIndex < 0) {
    return null;
  }
  const afterMarker = userMessage.content.slice(markerIndex + marker.length).trimStart();
  const firstLine = afterMarker.split(/\r?\n/, 1)[0].trim();
  try {
    const parsed = JSON.parse(firstLine);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function buildFills(descriptors) {
  const fills = [];
  for (const descriptor of descriptors) {
    if (!descriptor || typeof descriptor.fieldId !== 'string') {
      continue;
    }
    const value =
      FIELD_VALUES.get(normalize(descriptor.label)) ??
      FIELD_VALUES.get(normalize(descriptor.name));
    if (value === undefined) {
      continue;
    }
    if (
      Array.isArray(descriptor.options) &&
      typeof value === 'string' &&
      !descriptor.options.some((option) => option && option.value === value)
    ) {
      continue;
    }
    fills.push({ fieldId: descriptor.fieldId, value });
  }
  return fills;
}

export function buildCompletionPayload(descriptors) {
  const fills = buildFills(descriptors);
  return {
    id: 'chatcmpl-smoke',
    object: 'chat.completion',
    model: 'smoke-model',
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: JSON.stringify({ fills }),
        },
        finish_reason: 'stop',
      },
    ],
    usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
  };
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  response.end(body);
}

function sendHtml(response, status, html) {
  response.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'Access-Control-Allow-Origin': '*',
  });
  response.end(html);
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4 * 1024 * 1024) {
      throw new Error('Request body is too large.');
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return JSON.parse(text);
}

async function handleRequest(request, response, fixtureHtml) {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');

  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    response.end();
    return;
  }

  if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/fixture.html')) {
    sendHtml(response, 200, fixtureHtml);
    return;
  }

  if (request.method === 'GET' && url.pathname === '/source.md') {
    const source = await readFile(new URL('./source.md', import.meta.url), 'utf8');
    response.writeHead(200, {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Length': Buffer.byteLength(source),
    });
    response.end(source);
    return;
  }

  if (request.method === 'POST' && url.pathname === '/v1/chat/completions') {
    let payload;
    try {
      payload = await readJsonBody(request);
    } catch {
      sendJson(response, 400, { error: { message: 'Invalid JSON request body.' } });
      return;
    }
    const descriptors = extractDescriptors(payload?.messages);
    if (!descriptors) {
      sendJson(response, 400, {
        error: { message: 'Expected OpenAI-compatible messages with field descriptors.' },
      });
      return;
    }
    const completion = buildCompletionPayload(descriptors);
    const fillCount = buildFills(descriptors).length;
    console.log(`POST /v1/chat/completions -> ${fillCount} fill suggestion(s)`);
    sendJson(response, 200, completion);
    return;
  }

  if (request.method === 'GET' && url.pathname === '/submitted') {
    sendHtml(
      response,
      200,
      '<!doctype html><html><body><h1>SUBMISSION DETECTED — smoke failed</h1></body></html>',
    );
    return;
  }

  if (request.method === 'POST' && url.pathname === '/submitted') {
    console.log('POST /submitted -> form submission detected (smoke failed)');
    sendHtml(
      response,
      200,
      '<!doctype html><html><body><h1>SUBMISSION DETECTED — smoke failed</h1></body></html>',
    );
    return;
  }

  sendJson(response, 404, { error: { message: 'Not found.' } });
}

export function createMockServer({ fixtureHtml } = {}) {
  let fixturePromise = fixtureHtml === undefined ? null : Promise.resolve(fixtureHtml);
  const loadFixture = () => {
    if (!fixturePromise) {
      fixturePromise = readFile(FIXTURE_PATH, 'utf8');
    }
    return fixturePromise;
  };
  return http.createServer((request, response) => {
    loadFixture()
      .then((html) => handleRequest(request, response, html))
      .catch((error) => {
        console.error('Mock server error:', error.message);
        if (!response.headersSent) {
          sendJson(response, 500, { error: { message: 'Mock server error.' } });
        } else {
          response.end();
        }
      });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 8787);
  const server = createMockServer();
  server.listen(port, host, () => {
    const address = server.address();
    const actualPort = typeof address === 'object' && address ? address.port : port;
    console.log(`Mock model server listening on http://${host}:${actualPort}`);
    console.log(`Open http://${host}:${actualPort}/fixture.html in Firefox.`);
    console.log(`Configure base URL http://${host}:${actualPort}/v1`);
  });
}
