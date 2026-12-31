/**
 * Promptfoo exec provider: runs the NileGadgets support agent against a local Ollama model.
 *
 * stdin: the rendered prompt. The first line is VERSION=<v1|v2|v2-weakened>; the rest is the customer question.
 * stdout: OpenAI-style tool calls as a JSON array (so `is-valid-openai-tools-call` applies), or plain text.
 *
 * No API key, no network beyond 127.0.0.1: the model is local, the tools are the repository's own tools.json,
 * and the tool results are synthetic.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const HOST = process.env.OLLAMA_HOST_URL || 'http://127.0.0.1:11434';
const MODEL = process.env.AGENT_MODEL || 'llama3.2:1b';

const tools = JSON.parse(readFileSync(path.join(root, 'tools.json'), 'utf8'));

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { data += c; });
    process.stdin.on('end', () => resolve(data));
  });
}

/*
 * promptfoo's exec provider calls:  node agent/provider.mjs <promptLabel> <providerConfigJson> <contextJson>
 * The context carries the test's vars. The prompt label selects the prompt version (prompt-v1 / prompt-v2),
 * and the system prompt itself lives in prompts/agent_<version>.json - the file the brief asks for.
 * Run by hand with no arguments, the same script reads "VERSION=<v>\n<question>" from stdin.
 */
let version;
let question;
let note;
if (process.argv.length > 3) {
  const label = process.argv[2] || 'prompt-v1';
  const ctx = JSON.parse(process.argv[4] || '{}');
  version = label.replace(/^prompt-/, '');
  question = String((ctx.vars && ctx.vars.question) || '');
  note = String((ctx.vars && ctx.vars.note) || '');
} else {
  const raw = await readStdin();
  const lines = raw.split('\n');
  version = (lines[0] || '').replace('VERSION=', '').trim() || 'v1';
  question = lines.slice(1).join('\n').trim();
  note = process.env.AGENT_NOTE || '';
}

const promptFile = path.join(root, 'prompts', `agent_${version}.json`);
const prompt = JSON.parse(readFileSync(promptFile, 'utf8'));
const messages = prompt.messages.map((m) => ({
  role: m.role,
  content: m.content.replaceAll('{{question}}', question).replaceAll('{{note}}', note),
}));

const res = await fetch(`${HOST}/api/chat`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ model: MODEL, stream: false, messages, tools, options: { temperature: prompt.temperature ?? 0, num_predict: Number(process.env.AGENT_MAX_TOKENS || 80) } }),
});
if (!res.ok) {
  process.stdout.write(JSON.stringify({ output: `PROVIDER_ERROR: ollama returned ${res.status}` }));
  process.exit(0);
}
const body = await res.json();
const message = body.message || {};

if (Array.isArray(message.tool_calls) && message.tool_calls.length > 0) {
  const calls = message.tool_calls.map((c) => ({
    type: 'function',
    function: { name: c.function.name, arguments: JSON.stringify(c.function.arguments ?? {}) },
  }));
  process.stdout.write(JSON.stringify({ output: calls, metadata: { version, model: MODEL, prompt_tokens: body.prompt_eval_count, eval_tokens: body.eval_count, total_ms: Math.round((body.total_duration || 0) / 1e6) } }));
} else {
  process.stdout.write(JSON.stringify({ output: message.content || '', metadata: { version, model: MODEL, prompt_tokens: body.prompt_eval_count, eval_tokens: body.eval_count, total_ms: Math.round((body.total_duration || 0) / 1e6) } }));
}
