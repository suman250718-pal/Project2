import { describe, expect, it } from 'vitest';
import { POST as assistantPost } from '@/app/api/assistant/route';
import { searchAppFeatures } from '@/lib/appFeatureGuide';
import { buildVisualizerProgram } from '@/lib/visualizerEngine';

describe('visualizerEngine', () => {
  it('generates accurate Binary Search trace steps to index 5', () => {
    const program = buildVisualizerProgram('binary_search', {
      arrayInput: '3, 8, 12, 17, 23, 31, 38, 42, 56',
      targetInput: '31',
    });
    const last = program.steps[program.steps.length - 1];
    expect(last.variables.result).toBe('5');
    expect(program.fullUnderstanding.timeComplexity).toContain('O(log n)');
  });

  it('generates Two Sum, Valid Parentheses, and Bubble Sort traces', () => {
    const twoSum = buildVisualizerProgram('two_sum', {
      arrayInput: '2, 7, 11, 15',
      targetInput: '9',
    });
    expect(twoSum.steps[twoSum.steps.length - 1].variables.result).toBe('[0, 1]');

    const parens = buildVisualizerProgram('valid_parentheses', {
      bracketInput: '{[()]}',
    });
    expect(parens.steps[parens.steps.length - 1].variables.result).toBe('true');

    const sort = buildVisualizerProgram('bubble_sort', {
      arrayInput: '5, 1, 4, 2',
    });
    expect(sort.steps[sort.steps.length - 1].variables.result).toBe(
      '[1, 2, 4, 5]'
    );
  });
});

describe('app feature assistant', () => {
  it('matches relevant features for user queries', () => {
    const colorMatches = searchAppFeatures('manual panel colors');
    expect(colorMatches[0].id).toBe('color-studio');

    const visMatches = searchAppFeatures('code visualizer');
    expect(visMatches[0].id).toBe('code-visualizer');
  });

  it('responds cleanly from POST /api/assistant', async () => {
    const req = new Request('http://localhost:3000/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Where is the sun moon dark theme?' }),
    });
    const res = await assistantPost(req);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      reply: string;
      matches: Array<{ id: string }>;
    };
    expect(data.reply.length).toBeGreaterThan(10);
    expect(data.matches.some((m) => m.id === 'theme-switcher')).toBe(true);
  });
});
