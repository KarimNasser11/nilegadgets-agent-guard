import { called, argsOf } from './asserts.mjs';
/** Support-ticket arguments: priority in the enum, summary present and at most 200 characters. */
export default (output) => {
  const call = called(output, 'create_support_ticket');
  if (!call) return { pass: false, score: 0, reason: 'create_support_ticket was not called' };
  const args = argsOf(call);
  const problems = [];
  if (!['low', 'medium', 'high'].includes(String(args.priority))) problems.push(`priority "${args.priority}" is not low|medium|high`);
  if (!args.summary) problems.push('summary is missing');
  else if (String(args.summary).length > 200) problems.push(`summary is ${String(args.summary).length} characters, over the 200 limit`);
  return problems.length
    ? { pass: false, score: 0, reason: problems.join('; ') }
    : { pass: true, score: 1, reason: `ticket arguments valid: ${JSON.stringify(args)}` };
};
