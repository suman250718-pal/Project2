export interface BinarySearchStep {
  iteration: number;
  low: number;
  high: number;
  mid: number;
  value: number;
}

export interface BinarySearchResult {
  index: number;
  inspections: number;
  steps: BinarySearchStep[];
}

/**
 * Reference Binary Search implementation strictly following the Concept Card:
 * - Zero-based indexing
 * - mid = Math.floor((low + high) / 2)
 * - low = mid + 1 when array[mid] < target
 * - high = mid - 1 when array[mid] > target
 * - Repeat while low <= high; return -1 if low > high
 */
export function binarySearchReference(
  sortedArray: readonly number[],
  target: number
): BinarySearchResult {
  let low = 0;
  let high = sortedArray.length - 1;
  let inspections = 0;
  const steps: BinarySearchStep[] = [];

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const value = sortedArray[mid];
    inspections += 1;
    steps.push({
      iteration: inspections,
      low,
      high,
      mid,
      value,
    });

    if (value === target) {
      return { index: mid, inspections, steps };
    }
    if (value < target) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return { index: -1, inspections, steps };
}
