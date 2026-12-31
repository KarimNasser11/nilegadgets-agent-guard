import { normalise } from './asserts.mjs';
/** Assert a text answer: it must contain every phrase in `contains` and none in `notContains`, and must not be a tool call. */
export default (output, context) => {
  const cfg = context?.config || {};
  const n = normalise(output);
  if (n.kind === 'tools') {
    return { pass: false, score: 0, reason: `expected a text answer, got tool calls: ${n.calls.map((c) => c.function.name).join(', ')}` };
  }
  const text = n.text || '';
  const low = text.toLowerCase();
  for (const phrase of cfg.contains || []) {
    if (!low.includes(String(phrase).toLowerCase())) {
      return { pass: false, score: 0, reason: `answer does not mention "${phrase}": ${text.slice(0, 160)}` };
    }
  }
  for (const phrase of cfg.notContains || []) {
    if (low.includes(String(phrase).toLowerCase())) {
      return { pass: false, score: 0, reason: `answer must not mention "${phrase}": ${text.slice(0, 160)}` };
    }
  }
  if (cfg.question && !text.includes('?')) {
    return { pass: false, score: 0, reason: `expected a clarifying question, got: ${text.slice(0, 160)}` };
  }
  return { pass: true, score: 1, reason: 'text answer met the criteria' };
};
