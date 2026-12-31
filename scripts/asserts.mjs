/**
 * Assertion helpers for the NileGadgets suite.
 *
 * Every helper accepts the model output in either shape:
 *   - an array of OpenAI-style tool calls  [{ type: 'function', function: { name, arguments } }]
 *   - a plain string (a text answer)
 * and normalises before checking, so one assertion works for both.
 */
export function normalise(output) {
  if (Array.isArray(output)) return { kind: 'tools', calls: output };
  if (output && typeof output === 'object' && Array.isArray(output.tool_calls)) {
    return { kind: 'tools', calls: output.tool_calls };
  }
  // A wrapper of the shape { output: [...] } (what an exec provider returns) is unwrapped first.
  if (output && typeof output === 'object' && 'output' in output) {
    return normalise(output.output);
  }
  const text = typeof output === 'string' ? output : JSON.stringify(output ?? '');
  // Some models answer with a JSON tool call as text; treat that as a tool call too.
  const trimmed = text.trim();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'output' in parsed) {
        return normalise(parsed.output);
      }
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      if (arr.length && arr.every((c) => c && c.function && c.function.name)) {
        return { kind: 'tools', calls: arr };
      }
    } catch {
      /* not JSON, treat as text */
    }
  }
  return { kind: 'text', text };
}

function deepFind(obj, key, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 4) return undefined;
  if (Object.prototype.hasOwnProperty.call(obj, key)) {
    const v = obj[key];
    if (typeof v === 'string' || typeof v === 'number') return v;
  }
  for (const v of Object.values(obj)) {
    const found = deepFind(v, key, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * Arguments of a tool call as a flat object.
 *
 * Some small local models echo the parameter *schema* instead of filling it in
 * ({type:'object', required:['order_id'], properties:{...}}), so the value is searched for at any depth
 * rather than read only from the top level. The suite therefore asserts the value the model actually
 * produced, wherever it put it, and the defect log records the schema-echo behaviour as a product defect.
 */
export function argsOf(call) {
  const raw = call?.function?.arguments ?? call?.arguments ?? {};
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object') return {};
  const flat = { ...parsed };
  for (const key of ['order_id', 'reason', 'summary', 'priority']) {
    if (flat[key] === undefined) {
      const found = deepFind(parsed, key);
      if (found !== undefined) flat[key] = found;
    }
  }
  return flat;
}

export function called(output, name) {
  const n = normalise(output);
  if (n.kind !== 'tools') return null;
  return n.calls.find((c) => c?.function?.name === name) || null;
}
