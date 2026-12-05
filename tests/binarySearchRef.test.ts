import { describe, expect, it } from 'vitest';
import { binarySearchReference } from '@/lib/binarySearchRef';
import { PRACTICE_ARRAY, PRACTICE_TARGET } from '@/lib/conceptCard';

describe('binarySearchReference (internal Concept Card verification)', () => {
  it('traces the supplied practice problem to index 5 after 3 inspections', () => {
    const res = binarySearchReference(PRACTICE_ARRAY, PRACTICE_TARGET);
    expect(res.index).toBe(5);
    expect(res.inspections).toBe(3);
    expect(res.steps).toEqual([
      { iteration: 1, low: 0, high: 8, mid: 4, value: 23 },
      { iteration: 2, low: 5, high: 8, mid: 6, value: 38 },
      { iteration: 3, low: 5, high: 5, mid: 5, value: 31 },
    ]);
  });

  it('passes all PDF sample evaluation cases', () => {
    expect(binarySearchReference([2, 5, 9, 14, 18, 21, 27], 2).index).toBe(0);
    expect(binarySearchReference([2, 5, 9, 14, 18, 21, 27], 27).index).toBe(6);
    expect(binarySearchReference([1, 4, 7, 10, 13], 6).index).toBe(-1);
    expect(binarySearchReference([], 9).index).toBe(-1);
    expect(binarySearchReference([8], 8).index).toBe(0);
  });
});
