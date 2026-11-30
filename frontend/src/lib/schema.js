// Helpers for the JSON Schema that GET /v1/tools returns for each tool's arguments.

/** Rows for the arguments table: [{ name, type, required, limits }] */
export function fieldsOf(schema) {
  const required = new Set(schema?.required ?? []);
  return Object.entries(schema?.properties ?? {}).map(([name, spec]) => {
    const limits = [];
    if (spec.minLength !== undefined) limits.push(`min ${spec.minLength.toLocaleString()}`);
    if (spec.maxLength !== undefined) limits.push(`max ${spec.maxLength.toLocaleString()}`);
    if (spec.minimum !== undefined) limits.push(`≥ ${spec.minimum}`);
    if (spec.maximum !== undefined) limits.push(`≤ ${spec.maximum}`);
    return {
      name,
      type: spec.type ?? 'any',
      required: required.has(name),
      limits: limits.join(', '),
    };
  });
}

function sampleValue(name, spec) {
  if (spec.type === 'string') return name === 'text' ? 'hello gateway' : '';
  if (spec.type === 'integer' || spec.type === 'number') return 0;
  if (spec.type === 'boolean') return false;
  if (spec.type === 'array') return [];
  return null;
}

/** A ready-to-send request body for a tool, as pretty-printed JSON. */
export function exampleBody(tool) {
  const args = {};
  for (const [name, spec] of Object.entries(tool.arguments_schema?.properties ?? {})) {
    args[name] = sampleValue(name, spec);
  }
  return JSON.stringify({ tool: tool.name, arguments: args }, null, 2);
}
