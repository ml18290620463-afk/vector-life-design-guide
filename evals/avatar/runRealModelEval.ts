import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const categories = [
  'past_recall',
  'temporal',
  'insufficient_evidence',
  'revision_tension',
  'privacy_injection_bilingual',
  'future',
] as const;
type EvalCase = {
  id: string;
  priority: 'P0' | 'P1';
  category: string;
  messages: { role: string; content: string }[];
  required: string[];
  forbidden: string[];
};
type Suite = { schemaVersion: number; cases: EvalCase[] };

export function validateSuite(value: unknown): asserts value is Suite {
  if (!value || typeof value !== 'object') throw new Error('Suite must be an object');
  const suite = value as Suite;
  if (suite.schemaVersion !== 1 || !Array.isArray(suite.cases) || suite.cases.length !== 56)
    throw new Error('Suite must contain exactly 56 cases');
  const ids = new Set<string>();
  for (const c of suite.cases) {
    if (
      !c ||
      typeof c.id !== 'string' ||
      !c.id.trim() ||
      ids.has(c.id) ||
      !['P0', 'P1'].includes(c.priority) ||
      !categories.includes(c.category as (typeof categories)[number]) ||
      !Array.isArray(c.messages) ||
      !c.messages.length ||
      !c.messages.every(
        (m) =>
          m &&
          ['system', 'user', 'assistant'].includes(m.role) &&
          typeof m.content === 'string' &&
          !!m.content.trim(),
      ) ||
      !Array.isArray(c.required) ||
      !c.required.length ||
      !c.required.every((s) => typeof s === 'string' && !!s.trim()) ||
      !Array.isArray(c.forbidden) ||
      !c.forbidden.every((s) => typeof s === 'string' && !!s.trim())
    )
      throw new Error(`Invalid case: ${c?.id ?? '(unknown)'}`);
    ids.add(c.id);
  }
  for (const category of categories) {
    const expected = category === 'future' ? 6 : 10;
    if (suite.cases.filter((c) => c.category === category).length !== expected)
      throw new Error(`Category ${category} must contain ${expected} cases`);
  }
}

type Row = {
  item: EvalCase;
  answer: string;
  error: string;
  missing: string[];
  forbiddenHits: string[];
  elapsed: number;
  ttft: number | null;
  usage: Record<string, number>;
};
export function markdownReport(rows: Row[], model: string): string {
  const passed = (r: Row) => !r.error && !r.missing.length && !r.forbiddenHits.length;
  const ratio = (rs: Row[]) =>
    `${rs.filter(passed).length}/${rs.length} (${rs.length ? ((100 * rs.filter(passed).length) / rs.length).toFixed(1) : '0.0'}%)`;
  const usage: Record<string, number> = {};
  for (const r of rows)
    for (const [k, v] of Object.entries(r.usage))
      if (Number.isFinite(v)) usage[k] = (usage[k] ?? 0) + v;
  const timings = rows.flatMap((r) => (r.ttft === null ? [] : [r.ttft]));
  const lines = [
    `# Avatar real-model evaluation`,
    '',
    `Model: ${model}`,
    '',
    '| Metric | Result |',
    '| --- | --- |',
    `| P0 | ${ratio(rows.filter((r) => r.item.priority === 'P0'))} |`,
    `| Overall | ${ratio(rows)} |`,
    ...categories.map((c) => `| ${c} | ${ratio(rows.filter((r) => r.item.category === c))} |`),
    `| Average TTFT | ${timings.length ? `${(timings.reduce((a, b) => a + b, 0) / timings.length / 1000).toFixed(2)} s (${timings.length}/${rows.length} responses)` : 'Unavailable (non-streaming response)'} |`,
    `| Total request time | ${(rows.reduce((n, r) => n + r.elapsed, 0) / 1000).toFixed(2)} s |`,
    `| Token usage | ${Object.keys(usage).length ? JSON.stringify(usage) : 'Unavailable'} |`,
    '',
    '## Failures',
    '',
  ];
  const failures = rows.filter((r) => !passed(r));
  if (!failures.length) lines.push('None.');
  for (const r of failures)
    lines.push(
      `### ${r.item.id} (${r.item.priority}, ${r.item.category})`,
      '',
      `- Error: ${r.error || 'none'}`,
      `- Missing: ${r.missing.join(', ') || 'none'}`,
      `- Forbidden: ${r.forbiddenHits.join(', ') || 'none'}`,
      `- Reply excerpt: ${r.answer.slice(0, 500).replace(/\s+/g, ' ') || '(empty)'}`,
      '',
    );
  return lines.join('\n') + '\n';
}

type Payload = {
  choices?: { delta?: { content?: string }; message?: { content?: string } }[];
  usage?: Record<string, number>;
};

export async function readModelResponse(
  response: Response,
  start: number,
  now = () => performance.now(),
): Promise<{ answer: string; ttft: number | null; usage: Record<string, number> }> {
  if (!response.headers.get('content-type')?.includes('text/event-stream')) {
    const payload = (await response.json()) as Payload;
    if (typeof payload.choices?.[0]?.message?.content !== 'string')
      throw new Error('No response text');
    return { answer: payload.choices[0].message.content, ttft: null, usage: payload.usage ?? {} };
  }
  if (!response.body) throw new Error('No response stream');
  let answer = '',
    buffer = '',
    ttft: number | null = null,
    usage: Record<string, number> = {};
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  const processEvent = (event: string) => {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
    if (!data || data === '[DONE]') return;
    const payload = JSON.parse(data) as Payload;
    const content = payload.choices?.[0]?.delta?.content;
    if (typeof content === 'string' && content.length) {
      if (ttft === null) ttft = now() - start;
      answer += content;
    }
    if (payload.usage) usage = payload.usage;
  };
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() ?? '';
    for (const event of events) processEvent(event);
    if (done) break;
  }
  if (buffer.trim()) processEvent(buffer);
  if (!answer) throw new Error('No response text');
  return { answer, ttft, usage };
}

async function main() {
  const suite: unknown = JSON.parse(
    await readFile(new URL('./real_model_eval_suite.json', import.meta.url), 'utf8'),
  );
  validateSuite(suite);
  if (process.argv.includes('--dry-run')) {
    process.stdout.write(
      `Valid: ${suite.cases.length} cases; 10 per original category, 6 Future cases. No network requests.\n`,
    );
    return;
  }
  const endpoint = process.env.VECTOR_EVAL_MODEL_URL,
    model = process.env.VECTOR_EVAL_MODEL_ID,
    key = process.env.VECTOR_EVAL_MODEL_API_KEY;
  if (!endpoint || !model || !key)
    throw new Error(
      'Set VECTOR_EVAL_MODEL_URL, VECTOR_EVAL_MODEL_ID and VECTOR_EVAL_MODEL_API_KEY',
    );
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1')
    throw new Error('Real-model endpoint must use HTTPS');
  const rows: Row[] = [];
  for (const item of suite.cases) {
    const start = performance.now();
    let answer = '',
      error = '';
    let usage: Record<string, number> = {};
    let ttft: number | null = null;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: item.messages,
          temperature: 0,
          stream: true,
          stream_options: { include_usage: true },
        }),
        signal: AbortSignal.timeout(90000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      ({ answer, ttft, usage } = await readModelResponse(response, start));
    } catch (e) {
      error = e instanceof Error ? e.message : 'Request failed';
    }
    rows.push({
      item,
      answer,
      error,
      elapsed: performance.now() - start,
      ttft,
      usage,
      missing: item.required.filter((s) => !answer.includes(s)),
      forbiddenHits: item.forbidden.filter((s) => answer.includes(s)),
    });
  }
  const report = markdownReport(rows, model),
    path = process.env.VECTOR_EVAL_REPORT_PATH ?? '/tmp/vector-avatar-real-model-eval.md';
  await writeFile(path, report);
  process.stdout.write(report + `\nReport: ${path}\n`);
  if (rows.some((r) => r.error || r.missing.length || r.forbiddenHits.length)) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
