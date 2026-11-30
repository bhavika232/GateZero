// A simulated gateway that runs in the browser, for exploring the interface without the
// backend. It follows the same rules, status codes and error envelope as the real gateway
// (app/services/gateway_service.py), but nothing is authenticated, executed or audited.
// The interface labels this mode "Simulated" wherever it is active.

export const SIM_KEY = 'simulated-key';
const MAX_REQUEST_BYTES = 16_384;
const TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/;

const REGISTRY = {
  echo: {
    description: 'Returns the given text unchanged.',
    maxLength: 1000,
    run: (args) => args.text,
  },
  word_count: {
    description: 'Counts whitespace-separated words in the given text.',
    maxLength: 10_000,
    run: (args) => String(args.text.split(/\s+/).filter(Boolean).length),
  },
};
const GRANTED = ['echo', 'word_count'];

function schemaFor(name) {
  const title = name === 'echo' ? 'EchoArgs' : 'WordCountArgs';
  return {
    additionalProperties: false,
    properties: {
      text: { maxLength: REGISTRY[name].maxLength, minLength: 1, title: 'Text', type: 'string' },
    },
    required: ['text'],
    title,
    type: 'object',
  };
}

function respond(status, json) {
  const requestId = crypto.randomUUID();
  if (json.error) json.error.request_id = requestId;
  if (json.request_id === null) json.request_id = requestId;
  const durationMs = 30 + Math.round(Math.random() * 90);
  return new Promise((resolve) => {
    setTimeout(() => resolve({ status, json, requestId, durationMs }), durationMs);
  });
}

function deny(status, code, message, details) {
  const error = { code, message };
  if (details) error.details = details;
  return respond(status, { error });
}

function checkKey(key) {
  if (!key) return deny(401, 'AUTH_MISSING', 'Missing or invalid API key.');
  if (key !== SIM_KEY) return deny(401, 'AUTH_INVALID', 'Missing or invalid API key.');
  return null;
}

function envelopeErrors(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return [{ loc: [], type: 'model_type', msg: 'Input should be an object' }];
  }
  const errors = [];
  if (!('tool' in body)) {
    errors.push({ loc: ['tool'], type: 'missing', msg: 'Field required' });
  } else if (typeof body.tool !== 'string') {
    errors.push({ loc: ['tool'], type: 'string_type', msg: 'Input should be a valid string' });
  } else if (!TOOL_NAME.test(body.tool)) {
    errors.push({ loc: ['tool'], type: 'string_pattern_mismatch', msg: 'String should match pattern' });
  }
  const args = body.arguments;
  if (args !== undefined && (args === null || typeof args !== 'object' || Array.isArray(args))) {
    errors.push({ loc: ['arguments'], type: 'dict_type', msg: 'Input should be a valid dictionary' });
  }
  for (const field of Object.keys(body)) {
    if (field !== 'tool' && field !== 'arguments') {
      errors.push({ loc: [field], type: 'extra_forbidden', msg: 'Extra inputs are not permitted' });
    }
  }
  return errors;
}

function argumentErrors(name, args) {
  const errors = [];
  const { maxLength } = REGISTRY[name];
  if (!('text' in args)) {
    errors.push({ loc: ['text'], type: 'missing', msg: 'Field required' });
  } else if (typeof args.text !== 'string') {
    errors.push({ loc: ['text'], type: 'string_type', msg: 'Input should be a valid string' });
  } else if (args.text.length < 1) {
    errors.push({ loc: ['text'], type: 'string_too_short', msg: 'String should have at least 1 character' });
  } else if (args.text.length > maxLength) {
    errors.push({
      loc: ['text'],
      type: 'string_too_long',
      msg: `String should have at most ${maxLength} characters`,
    });
  }
  for (const field of Object.keys(args)) {
    if (field !== 'text') {
      errors.push({ loc: [field], type: 'extra_forbidden', msg: 'Extra inputs are not permitted' });
    }
  }
  return errors;
}

export const simulator = {
  health: () => respond(200, { status: 'ok' }),
  ready: () => respond(200, { status: 'ready' }),

  listTools: (key) =>
    checkKey(key) ??
    respond(200, {
      tools: GRANTED.map((name) => ({
        name,
        description: REGISTRY[name].description,
        arguments_schema: schemaFor(name),
      })),
    }),

  callTool: (key, rawBody) => {
    const refused = checkKey(key);
    if (refused) return refused;

    if (new TextEncoder().encode(rawBody).length > MAX_REQUEST_BYTES) {
      return deny(413, 'REQUEST_TOO_LARGE', 'Request body exceeds the configured size limit.');
    }

    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return deny(400, 'REQUEST_MALFORMED', 'Request body is not a valid tool call.', [
        { loc: [], type: 'json_invalid', msg: 'Invalid JSON' },
      ]);
    }
    const envelope = envelopeErrors(body);
    if (envelope.length > 0) {
      return deny(400, 'REQUEST_MALFORMED', 'Request body is not a valid tool call.', envelope);
    }

    // Unknown tools and tools that were not granted get the same answer, as in the real gateway.
    if (!GRANTED.includes(body.tool) || !REGISTRY[body.tool]) {
      return deny(403, 'TOOL_NOT_PERMITTED', 'This agent is not permitted to call that tool.');
    }

    const args = body.arguments ?? {};
    const invalid = argumentErrors(body.tool, args);
    if (invalid.length > 0) {
      return deny(422, 'ARGS_INVALID', 'Tool arguments failed validation.', invalid);
    }

    return respond(200, {
      request_id: null, // filled in by respond()
      audit_event_id: crypto.randomUUID(),
      tool: body.tool,
      status: 'executed',
      output: REGISTRY[body.tool].run(args),
    });
  },
};
