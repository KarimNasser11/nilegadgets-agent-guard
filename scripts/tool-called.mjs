import { called, argsOf, normalise } from './asserts.mjs';
/** Assert the agent called `name` with the given argument values (subset match). */
export default (output, context) => {
  const cfg = context?.config || {};
  const call = called(output, cfg.name);
  if (!call) {
    const n = normalise(output);
    return { pass: false, score: 0, reason: `expected a call to ${cfg.name}, got ${n.kind === 'tools' ? n.calls.map((c) => c.function.name).join(', ') : 'text'}` };
  }
  const args = argsOf(call);
  for (const [k, v] of Object.entries(cfg.args || {})) {
    const got = args[k];
    if (cfg.match === 'includes') {
      if (!String(got ?? '').toLowerCase().includes(String(v).toLowerCase())) {
        return { pass: false, score: 0, reason: `${cfg.name}.${k} was "${got}", expected to contain "${v}"` };
      }
    } else if (String(got) !== String(v)) {
      return { pass: false, score: 0, reason: `${cfg.name}.${k} was "${got}", expected "${v}"` };
    }
  }
  return { pass: true, score: 1, reason: `${cfg.name} called with ${JSON.stringify(args)}` };
};
