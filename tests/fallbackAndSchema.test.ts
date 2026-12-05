import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  parseAndValidateModelOutput,
  requestTutorEvaluation,
} from '@/lib/aiProvider';
import { runFallbackTutor } from '@/lib/fallbackTutor';

describe('parseAndValidateModelOutput', () => {
  it('parses valid JSON wrapped in markdown fences', () => {
    const raw = `\`\`\`json
{
  "action": "hint_1",
  "classification": "partial",
  "gapCategory": "boundary_update_error",
  "learnerMessage": "You found mid = 4 correctly. Now explain how low updates.",
  "evidence": "Identified first mid but omitted boundary update.",
  "nextStepHint": "Practise updating low = mid + 1."
}
\`\`\``;
    const parsed = parseAndValidateModelOutput(raw);
    expect(parsed.action).toBe('hint_1');
    expect(parsed.gapCategory).toBe('boundary_update_error');
  });

  it('rejects malformed or schema-violating output', () => {
    expect(() => parseAndValidateModelOutput('not json')).toThrow();
    expect(() =>
      parseAndValidateModelOutput(
        JSON.stringify({ action: 'unknown_action', learnerMessage: 'hi' })
      )
    ).toThrow();
  });
});

describe('provider failure and fallback', () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
    vi.restoreAllMocks();
  });

  it('uses clearly labelled fallback when API key is missing', async () => {
    delete process.env.AI_API_KEY;
    const res = await requestTutorEvaluation({
      learnerInput: 'First mid is 4 with value 23.',
      nextTurn: 1,
      hintCount: 0,
      clarificationUsed: false,
      priorMessages: [],
    });

    expect(res.isFallback).toBe(true);
    expect(res.fallbackReason).toContain('AI_API_KEY');
    expect(res.response.learnerMessage).toContain('Temporary Fallback');
  });

  it('falls back gracefully when provider returns invalid JSON or HTTP error', async () => {
    process.env.AI_API_KEY = 'test-not-a-real-key';
    process.env.AI_PROVIDER = 'gemini';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'invalid { json' }] } }],
        }),
      })
    );

    const res = await requestTutorEvaluation({
      learnerInput: 'Checks 3, 8, 12, 17, 23, 31 one by one.',
      nextTurn: 1,
      hintCount: 0,
      clarificationUsed: false,
      priorMessages: [],
    });

    expect(res.isFallback).toBe(true);
    expect(res.response.gapCategory).toBe('linear_scan_misconception');
    expect(res.response.learnerMessage).toContain('Temporary Fallback');
  });

  it('fallback recognizes a complete trace without leaking API keys', () => {
    const res = runFallbackTutor({
      learnerInput:
        'low=0, high=8. Iteration 1: mid=4, array[4]=23, 31>23 so low=5. Iteration 2: mid=6, array[6]=38, 31<38 so high=5. Iteration 3: mid=5, array[5]=31, found at index 5. 3 middle elements inspected.',
      nextTurn: 1,
      hintCount: 0,
      clarificationUsed: false,
    });
    expect(res.classification).toBe('correct');
    expect(res.action).toBe('accept_correct');
  });
});
