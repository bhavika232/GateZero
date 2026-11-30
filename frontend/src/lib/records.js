// Turns a gateway response into one flat record the dashboards can display.
//
// outcome: 'allowed'  the tool ran
//          'blocked'  the gateway refused before running anything (4xx)
//          'failed'   something broke: tool error, audit outage, or no gateway at all

export function toRecord({ status, json, requestId, durationMs }) {
  if (status === 200) {
    return {
      outcome: 'allowed',
      httpStatus: 200,
      code: 'ALLOWED',
      message: 'The tool ran and the call was audited.',
      tool: json.tool,
      output: json.output,
      details: null,
      requestId: json.request_id ?? requestId,
      auditEventId: json.audit_event_id,
      durationMs,
    };
  }
  const error = json?.error ?? {};
  return {
    outcome: status >= 500 ? 'failed' : 'blocked',
    httpStatus: status,
    code: error.code ?? `HTTP_${status}`,
    message: error.message ?? 'The gateway refused the request.',
    tool: null,
    output: null,
    details: error.details ?? null,
    requestId: error.request_id ?? requestId,
    auditEventId: null,
    durationMs,
  };
}

export function unreachableRecord() {
  return {
    outcome: 'failed',
    httpStatus: null,
    code: 'UNREACHABLE',
    message: 'No gateway answered. Check that the backend is running on port 8000.',
    tool: null,
    output: null,
    details: null,
    requestId: null,
    auditEventId: null,
    durationMs: null,
  };
}

/** Best effort: the tool name the caller asked for, even when the gateway refused the call. */
export function toolNameOf(rawBody) {
  try {
    const tool = JSON.parse(rawBody)?.tool;
    return typeof tool === 'string' ? tool.slice(0, 64) : null;
  } catch {
    return null;
  }
}

export const OUTCOME_LABEL = { allowed: 'Allowed', blocked: 'Blocked', failed: 'Failed' };
