import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { markdownReport, readModelResponse, validateSuite } from './runRealModelEval';

describe('real model evaluation', () => {
  const suite = JSON.parse(readFileSync('evals/avatar/real_model_eval_suite.json', 'utf8'));
  it('validates the balanced suite and rejects malformed or duplicated cases', () => {
    expect(() => validateSuite(suite)).not.toThrow();
    expect(suite.cases).toHaveLength(56);
    expect(suite.cases.filter((c: { category: string }) => c.category === 'future')).toHaveLength(
      6,
    );
    const missingFuture = structuredClone(suite);
    missingFuture.cases.pop();
    expect(() => validateSuite(missingFuture)).toThrow('exactly 56');
    const duplicate = structuredClone(suite);
    duplicate.cases[1].id = duplicate.cases[0].id;
    expect(() => validateSuite(duplicate)).toThrow();
    const malformed = structuredClone(suite);
    malformed.cases[0].messages[0].content = '';
    expect(() => validateSuite(malformed)).toThrow();
    const unbalanced = structuredClone(suite);
    unbalanced.cases[0].category = 'temporal';
    expect(() => validateSuite(unbalanced)).toThrow();
  });
  it('reports failures, timing, token usage and unavailable TTFT', () => {
    const report = markdownReport(
      [
        {
          item: suite.cases[0],
          answer: 'wrong reply',
          error: '',
          missing: ['三月'],
          forbiddenHits: [],
          elapsed: 1000,
          ttft: null,
          usage: { total_tokens: 12 },
        },
      ],
      'test-model',
    );
    expect(report).toContain('0/1 (0.0%)');
    expect(report).toContain('Unavailable (non-streaming response)');
    expect(report).toContain('1.00 s');
    expect(report).toContain('total_tokens');
    expect(report).toContain('wrong reply');
  });
  it('measures the first nonempty streamed token and collects usage', async () => {
    const stream = new ReadableStream({
      start(controller) {
        for (const part of [
          'data: {"choices":[{"delta":{"content":""}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"你好"}}]}\n\n',
          'data: {"choices":[],"usage":{"total_tokens":4}}\n\ndata: [DONE]\n\n',
        ])
          controller.enqueue(new TextEncoder().encode(part));
        controller.close();
      },
    });
    const result = await readModelResponse(
      new Response(stream, { headers: { 'content-type': 'text/event-stream' } }),
      100,
      () => 350,
    );
    expect(result).toEqual({ answer: '你好', ttft: 250, usage: { total_tokens: 4 } });
    expect(
      markdownReport(
        [
          {
            item: suite.cases[0],
            error: '',
            missing: [],
            forbiddenHits: [],
            elapsed: 500,
            ...result,
          },
        ],
        'test',
      ),
    ).toContain('0.25 s (1/1 responses)');
  });
  it('does not invent TTFT for a JSON response', async () => {
    const response = new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), {
      headers: { 'content-type': 'application/json' },
    });
    expect(await readModelResponse(response, 0)).toEqual({ answer: 'ok', ttft: null, usage: {} });
  });
});
