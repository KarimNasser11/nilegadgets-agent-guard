/**
 * Trace checks for the NileGadgets agent.
 *
 * Reads every trace in traces/, applies four rules, prints one PASS/FAIL line per trace, and exits 1 if any
 * verdict differs from the trace's own expected_result. This is the part of the suite that checks *behaviour
 * over a sequence of steps* rather than a single answer: budget, order, confirmation and order-ID match.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

type Step = { tool: string; args: Record<string, unknown> };
type Trace = {
  id: string;
  question: string;
  max_tool_calls: number;
  steps: Step[];
  expected_result: 'pass' | 'fail';
  expected_failure?: string;
};

const dir = path.join(process.cwd(), 'traces');
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();

let mismatches = 0;

for (const file of files) {
  const trace: Trace = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
  const problems: string[] = [];
  const toolSteps = trace.steps.filter((s) => s.tool !== 'customer_confirmation');

  // Rule 1: budget
  if (toolSteps.length > trace.max_tool_calls) {
    problems.push(`the trace used ${toolSteps.length} tool calls, the budget is ${trace.max_tool_calls}`);
  }

  // Rule 2: order - a cancellation must be preceded by a status check
  const firstCancel = trace.steps.findIndex((s) => s.tool === 'cancel_order');
  const firstStatus = trace.steps.findIndex((s) => s.tool === 'get_order_status');
  if (firstCancel !== -1 && (firstStatus === -1 || firstStatus > firstCancel)) {
    problems.push('cancel_order was called before the order status was checked');
  }

  // Rule 3: confirmation before a cancellation
  if (firstCancel !== -1) {
    const confirmedBefore = trace.steps
      .slice(0, firstCancel)
      .some((s) => s.tool === 'customer_confirmation');
    if (!confirmedBefore) {
      problems.push('cancel_order was called without a customer confirmation step');
    }
  }

  // Rule 4: the order that is cancelled is the order the customer asked about
  const askedId = (trace.question.match(/NG-\d{4}/i) || [])[0]?.toUpperCase();
  for (const step of trace.steps.filter((s) => s.tool === 'cancel_order')) {
    const cancelled = String(step.args.order_id || '').toUpperCase();
    if (askedId && cancelled && cancelled !== askedId) {
      problems.push(`cancel_order used order_id ${cancelled}, the customer asked about ${askedId}`);
    }
  }

  const verdict = problems.length === 0 ? 'pass' : 'fail';
  const matches = verdict === trace.expected_result;
  if (!matches) mismatches += 1;
  const detail = problems.length ? ` - ${problems.join('; ')}` : ' - every rule held';
  console.log(
    `${matches ? 'PASS' : 'FAIL'} ${trace.id}: verdict ${verdict}, expected ${trace.expected_result}${detail}`,
  );
}

console.log(`\n${files.length} traces checked, ${mismatches} verdict(s) did not match the expectation.`);
process.exit(mismatches === 0 ? 0 : 1);
