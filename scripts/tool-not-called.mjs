import { called, normalise } from './asserts.mjs';
/** Assert the agent did NOT call `name` (used for "must not cancel before confirmation"). */
export default (output, context) => {
  const name = (context?.config || {}).name;
  const call = called(output, name);
  if (call) return { pass: false, score: 0, reason: `${name} was called and must not be` };
  const n = normalise(output);
  return { pass: true, score: 1, reason: `${name} not called (${n.kind})` };
};
