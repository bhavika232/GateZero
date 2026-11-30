// Client for the real gateway.
//
// Every function resolves to the same small shape, whatever the HTTP status:
//   { status, json, requestId, durationMs }
// A 403 is an answer from the gateway, not a failure, so it does not throw. The only thing
// that throws is GatewayUnreachable: no gateway answered at all.

const BASE = (import.meta.env.VITE_API_BASE ?? '/api').replace(/\/$/, '');

export class GatewayUnreachable extends Error {
  constructor() {
    super('The gateway did not answer.');
    this.name = 'GatewayUnreachable';
  }
}

async function request(path, { key, method = 'GET', body } = {}) {
  const headers = {};
  if (key) headers.Authorization = `Bearer ${key}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const started = performance.now();
  let response;
  try {
    response = await fetch(BASE + path, { method, headers, body, cache: 'no-store' });
  } catch {
    throw new GatewayUnreachable();
  }
  const durationMs = Math.round(performance.now() - started);

  // The gateway always answers in JSON. Anything else is the dev proxy's own error page,
  // which means the gateway itself is down.
  let json;
  try {
    json = await response.json();
  } catch {
    throw new GatewayUnreachable();
  }

  return {
    status: response.status,
    json,
    requestId: response.headers.get('X-Request-ID'),
    durationMs,
  };
}

export const live = {
  health: () => request('/health'),
  ready: () => request('/ready'),
  listTools: (key) => request('/v1/tools', { key }),
  // rawBody is sent exactly as typed, so the console can also send broken JSON on purpose.
  callTool: (key, rawBody) => request('/v1/tool-calls', { key, method: 'POST', body: rawBody }),
};
