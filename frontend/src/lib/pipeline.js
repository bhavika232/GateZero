// The gateway's checkpoints, in the order a call meets them. This mirrors the lifecycle in
// app/services/gateway_service.py. `built: false` means the backend does not run that check yet.

export const STAGES = [
  {
    id: 'auth',
    name: 'Authenticate',
    built: true,
    blurb:
      'The API key is the only source of identity. It is found by its prefix, then compared in constant time against a peppered HMAC. Nothing in the request body can change who the caller is.',
    codes: ['AUTH_MISSING', 'AUTH_INVALID', 'AUTH_WRONG_ROLE'],
  },
  {
    id: 'size',
    name: 'Size cap',
    built: true,
    blurb:
      'The body is read only after authentication, and reading stops the moment it passes the byte limit, even when the client hides the length.',
    codes: ['REQUEST_TOO_LARGE'],
  },
  {
    id: 'envelope',
    name: 'Envelope',
    built: true,
    blurb:
      'The body must be exactly a tool name and its arguments. Extra fields such as agent_id are refused, not ignored.',
    codes: ['REQUEST_MALFORMED'],
  },
  {
    id: 'allowlist',
    name: 'Allowlist',
    built: true,
    blurb:
      'Default deny. The tool must exist in the server registry and be granted to this agent. A tool that does not exist and a tool that was not granted look identical to the caller.',
    codes: ['TOOL_NOT_PERMITTED'],
  },
  {
    id: 'arguments',
    name: 'Arguments',
    built: true,
    blurb:
      "Arguments are validated against the tool's strict schema: no unknown fields, no type coercion, bounded lengths. Rejected values are never echoed back.",
    codes: ['ARGS_INVALID'],
  },
  {
    id: 'paths',
    name: 'Path containment',
    built: false,
    blurb:
      'File tools will resolve the real path and refuse anything outside the configured folders, including through symlinks.',
    codes: [],
  },
  {
    id: 'secrets',
    name: 'Secret scan',
    built: false,
    blurb:
      'Arguments will be scanned for recognisable API keys and tokens. A match blocks the call, and only the rule name is stored.',
    codes: [],
  },
  {
    id: 'rate',
    name: 'Rate limit',
    built: false,
    blurb:
      'A sliding-window limit per agent and per tool, counted against the authenticated identity.',
    codes: [],
  },
  {
    id: 'audit',
    name: 'Audit',
    built: true,
    blurb:
      'The decision to allow is written to PostgreSQL first. If that write fails, the tool does not run.',
    codes: ['AUDIT_UNAVAILABLE'],
  },
  {
    id: 'execute',
    name: 'Execute',
    built: true,
    blurb:
      'Only a handler registered in server code can run. Its outcome is written back to the same audit row.',
    codes: ['TOOL_EXECUTION_FAILED'],
  },
  {
    id: 'output',
    name: 'Output scan',
    built: false,
    blurb:
      'Tool output will be scanned for instruction-like text before it is returned to the agent.',
    codes: [],
  },
];

export const BUILT_COUNT = STAGES.filter((stage) => stage.built).length;
export const PLANNED_COUNT = STAGES.length - BUILT_COUNT;

const STAGE_BY_CODE = Object.fromEntries(
  STAGES.flatMap((stage) => stage.codes.map((code) => [code, stage.id])),
);

/** The checkpoint that produced this reason code, or null when no checkpoint did. */
export function stageForCode(code) {
  return STAGE_BY_CODE[code] ?? null;
}

/**
 * How far a call got. Returns { [stageId]: 'passed' | 'blocked' | 'failed' | 'unreached' | 'planned' }.
 */
export function traceFor(record) {
  const stoppedAt = record.outcome === 'allowed' ? null : stageForCode(record.code);
  const trace = {};
  let stopped = record.outcome !== 'allowed' && stoppedAt === null; // e.g. gateway unreachable
  for (const stage of STAGES) {
    if (!stage.built) {
      trace[stage.id] = 'planned';
    } else if (stopped) {
      trace[stage.id] = 'unreached';
    } else if (stage.id === stoppedAt) {
      trace[stage.id] = record.outcome === 'failed' ? 'failed' : 'blocked';
      stopped = true;
    } else {
      trace[stage.id] = 'passed';
    }
  }
  return trace;
}
