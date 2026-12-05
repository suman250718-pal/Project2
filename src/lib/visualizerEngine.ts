import type {
  VisualizerAlgorithmId,
  VisualizerProgram,
  VisualizerStep,
} from './types';

function buildBinarySearchProgram(
  arrInput: number[],
  target: number
): VisualizerProgram {
  const arr = [...arrInput].sort((a, b) => a - b);
  const codeLines = [
    'function binarySearch(arr, target) {',
    '  let low = 0, high = arr.length - 1;',
    '  while (low <= high) {',
    '    const mid = Math.floor((low + high) / 2);',
    '    if (arr[mid] === target) return mid;',
    '    if (arr[mid] < target) low = mid + 1;',
    '    else high = mid - 1;',
    '  }',
    '  return -1;',
    '}',
  ];

  const steps: VisualizerStep[] = [];
  let low = 0;
  let high = arr.length - 1;
  let stepNumber = 0;

  const makeItems = (
    curLow: number,
    curHigh: number,
    curMid: number | null,
    foundIdx: number | null
  ) =>
    arr.map((v, i) => ({
      label: `[${i}]`,
      value: String(v),
      state: (foundIdx === i
        ? 'found'
        : curMid === i
          ? 'highlight'
          : i >= curLow && i <= curHigh
            ? 'active'
            : 'eliminated') as VisualizerStep['items'][number]['state'],
    }));

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 1,
    title: 'Initialize Search Boundaries',
    explanation: `Set low = 0 and high = ${high} on the sorted array of ${arr.length} items.`,
    variables: {
      low: String(low),
      high: String(high),
      mid: '-',
      target: String(target),
    },
    items: makeItems(low, high, null, null),
  });

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const val = arr[mid];

    steps.push({
      stepNumber: stepNumber++,
      activeLine: 3,
      title: `Compute Middle Index (mid = ${mid})`,
      explanation: `floor((${low} + ${high}) / 2) = ${mid}, where arr[${mid}] = ${val}.`,
      variables: {
        low: String(low),
        high: String(high),
        mid: String(mid),
        'arr[mid]': String(val),
        target: String(target),
      },
      items: makeItems(low, high, mid, null),
    });

    if (val === target) {
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 4,
        title: `Target Found at Index ${mid}`,
        explanation: `arr[${mid}] equals target ${target}, so return ${mid}.`,
        variables: {
          low: String(low),
          high: String(high),
          mid: String(mid),
          result: String(mid),
        },
        items: makeItems(low, high, mid, mid),
      });
      return {
        id: 'binary_search',
        name: 'Binary Search',
        subtitle: 'Divide-and-conquer search on a sorted array',
        codeLines,
        steps,
        fullUnderstanding: {
          whyItWorks:
            'Because the array is sorted in ascending order, comparing target with arr[mid] guarantees whether the target can exist only in the right half (> arr[mid]) or left half (< arr[mid]), eliminating half the elements on every step.',
          timeComplexity: 'O(log n) — search window halves each iteration',
          spaceComplexity: 'O(1) — only low, high, and mid pointers are stored',
          edgeCases: [
            'Empty array ([]) returns -1 immediately because low (0) > high (-1).',
            'Single-element array ([8]) checks mid = 0 once.',
            'Target smaller than arr[0] or larger than arr[n-1] terminates when low > high.',
          ],
          pitfalls: [
            'Forgetting +1 or -1 when updating low = mid + 1 / high = mid - 1 causes infinite loops.',
            'Using while (low < high) instead of while (low <= high) misses single-element checks.',
          ],
        },
      };
    }

    if (val < target) {
      low = mid + 1;
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 5,
        title: `Discard Left Half -> low = ${low}`,
        explanation: `Since ${val} < ${target}, discard indices 0..${mid} and set low = ${low}.`,
        variables: {
          low: String(low),
          high: String(high),
          mid: String(mid),
          decision: 'Search right half',
        },
        items: makeItems(low, high, null, null),
      });
    } else {
      high = mid - 1;
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 6,
        title: `Discard Right Half -> high = ${high}`,
        explanation: `Since ${val} > ${target}, discard indices ${mid}..${arr.length - 1} and set high = ${high}.`,
        variables: {
          low: String(low),
          high: String(high),
          mid: String(mid),
          decision: 'Search left half',
        },
        items: makeItems(low, high, null, null),
      });
    }
  }

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 8,
    title: 'Target Not Present (-1)',
    explanation: `low (${low}) > high (${high}), so the search range is empty and we return -1.`,
    variables: {
      low: String(low),
      high: String(high),
      result: '-1',
    },
    items: makeItems(low, high, null, null),
  });

  return {
    id: 'binary_search',
    name: 'Binary Search',
    subtitle: 'Divide-and-conquer search on a sorted array',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks:
        'Sorted order allows eliminating half the remaining range after every comparison with the middle element.',
      timeComplexity: 'O(log n)',
      spaceComplexity: 'O(1)',
      edgeCases: [
        'Empty array returns -1.',
        'Target outside array bounds stops when low > high.',
      ],
      pitfalls: [
        'Forgetting mid + 1 / mid - 1 updates can cause infinite loops.',
      ],
    },
  };
}

function buildTwoSumProgram(nums: number[], target: number): VisualizerProgram {
  const codeLines = [
    'function twoSum(nums, target) {',
    '  const seen = new Map();',
    '  for (let i = 0; i < nums.length; i++) {',
    '    const need = target - nums[i];',
    '    if (seen.has(need)) return [seen.get(need), i];',
    '    seen.set(nums[i], i);',
    '  }',
    '  return [];',
    '}',
  ];

  const steps: VisualizerStep[] = [];
  const seen = new Map<number, number>();
  let stepNumber = 0;

  const mapAux = () =>
    Array.from(seen.entries()).map(([k, v]) => ({
      key: `val ${k}`,
      value: `idx ${v}`,
    }));

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 1,
    title: 'Create Empty Hash Map',
    explanation: 'Initialize seen = Map() to store each visited value and its index for O(1) lookup.',
    variables: { i: '-', target: String(target), mapSize: '0' },
    items: nums.map((v, i) => ({ label: `[${i}]`, value: String(v), state: 'default' })),
    auxItems: [],
  });

  for (let i = 0; i < nums.length; i++) {
    const cur = nums[i];
    const need = target - cur;

    steps.push({
      stepNumber: stepNumber++,
      activeLine: 3,
      title: `Visit nums[${i}] = ${cur}`,
      explanation: `Compute complement need = ${target} - ${cur} = ${need}.`,
      variables: {
        i: String(i),
        'nums[i]': String(cur),
        need: String(need),
      },
      items: nums.map((v, idx) => ({
        label: `[${idx}]`,
        value: String(v),
        state: idx === i ? 'highlight' : idx < i ? 'active' : 'default',
      })),
      auxItems: mapAux(),
    });

    if (seen.has(need)) {
      const matchIdx = seen.get(need)!;
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 4,
        title: `Pair Found: [${matchIdx}, ${i}]`,
        explanation: `seen.has(${need}) is true (stored at index ${matchIdx}). Return [${matchIdx}, ${i}].`,
        variables: {
          i: String(i),
          need: String(need),
          result: `[${matchIdx}, ${i}]`,
        },
        items: nums.map((v, idx) => ({
          label: `[${idx}]`,
          value: String(v),
          state: idx === matchIdx || idx === i ? 'found' : 'eliminated',
        })),
        auxItems: mapAux(),
      });

      return {
        id: 'two_sum',
        name: 'Two Sum (Hash Map)',
        subtitle: 'Single-pass complement lookup in linear time',
        codeLines,
        steps,
        fullUnderstanding: {
          whyItWorks:
            'Instead of checking all pairs in O(n^2), we store previously seen values in a hash map so checking if (target - current) exists takes O(1) average time.',
          timeComplexity: 'O(n) — each element is inserted and queried at most once',
          spaceComplexity: 'O(n) — hash map stores up to n elements',
          edgeCases: [
            'Duplicate values like [3, 3] with target 6 work because lookup happens BEFORE inserting the current index.',
            'Negative numbers and zero work identically.',
          ],
          pitfalls: [
            'Inserting nums[i] into the map before checking for need would match an element with itself.',
          ],
        },
      };
    }

    seen.set(cur, i);
    steps.push({
      stepNumber: stepNumber++,
      activeLine: 5,
      title: `Store ${cur} -> index ${i}`,
      explanation: `${need} is not in seen yet, so record ${cur} at index ${i} and move on.`,
      variables: {
        i: String(i),
        stored: `${cur} -> ${i}`,
      },
      items: nums.map((v, idx) => ({
        label: `[${idx}]`,
        value: String(v),
        state: idx <= i ? 'active' : 'default',
      })),
      auxItems: mapAux(),
    });
  }

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 7,
    title: 'No Pair Found',
    explanation: 'Finished scanning the array with no matching complement.',
    variables: { result: '[]' },
    items: nums.map((v, i) => ({ label: `[${i}]`, value: String(v), state: 'eliminated' })),
    auxItems: mapAux(),
  });

  return {
    id: 'two_sum',
    name: 'Two Sum (Hash Map)',
    subtitle: 'Single-pass complement lookup in linear time',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks:
        'A hash map converts inner-loop scanning into O(1) complement lookups.',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(n)',
      edgeCases: ['Duplicate values, negative numbers, or no valid pair.'],
      pitfalls: ['Checking after inserting causes self-pairing bugs.'],
    },
  };
}

function buildValidParenthesesProgram(inputStr: string): VisualizerProgram {
  const codeLines = [
    'function isValid(s) {',
    '  const stack = [];',
    '  const pair = { ")": "(", "]": "[", "}": "{" };',
    '  for (let i = 0; i < s.length; i++) {',
    '    const ch = s[i];',
    '    if (ch === "(" || ch === "[" || ch === "{") stack.push(ch);',
    '    else if (stack.pop() !== pair[ch]) return false;',
    '  }',
    '  return stack.length === 0;',
    '}',
  ];

  const chars = inputStr.split('');
  const pair: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  const stack: string[] = [];
  const steps: VisualizerStep[] = [];
  let stepNumber = 0;

  const stackAux = () =>
    stack.map((v, idx) => ({ key: `stack[${idx}]`, value: v }));

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 1,
    title: 'Initialize Empty Stack',
    explanation: 'Use a LIFO stack so the most recently opened bracket must close first.',
    variables: { i: '-', stack: '[]' },
    items: chars.map((c, idx) => ({ label: `[${idx}]`, value: c, state: 'default' })),
    auxItems: [],
  });

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 5,
        title: `Push Opening '${ch}'`,
        explanation: `ch = '${ch}' is an opening bracket, so push it onto the stack.`,
        variables: { i: String(i), ch, stack: `[${stack.join(', ')}]` },
        items: chars.map((c, idx) => ({
          label: `[${idx}]`,
          value: c,
          state: idx === i ? 'highlight' : idx < i ? 'active' : 'default',
        })),
        auxItems: stackAux(),
      });
    } else {
      const popped = stack.pop();
      const expected = pair[ch];
      if (popped !== expected) {
        steps.push({
          stepNumber: stepNumber++,
          activeLine: 6,
          title: `Mismatch at '${ch}' -> false`,
          explanation: `Expected '${expected ?? '?'}' on top of stack, got '${popped ?? 'empty'}'. Return false.`,
          variables: {
            i: String(i),
            ch,
            popped: popped ?? 'empty',
            result: 'false',
          },
          items: chars.map((c, idx) => ({
            label: `[${idx}]`,
            value: c,
            state: idx === i ? 'eliminated' : idx < i ? 'active' : 'default',
          })),
          auxItems: stackAux(),
        });

        return {
          id: 'valid_parentheses',
          name: 'Valid Parentheses (Stack)',
          subtitle: 'LIFO bracket matching and nesting verification',
          codeLines,
          steps,
          fullUnderstanding: {
            whyItWorks:
              'Nested brackets follow Last-In, First-Out (LIFO) order: the innermost unclosed opening bracket is always on top of the stack.',
            timeComplexity: 'O(n) — each character is pushed or popped once',
            spaceComplexity: 'O(n) — stack holds up to n opening brackets',
            edgeCases: [
              'Empty string "" returns true (stack is empty).',
              'Closing bracket on empty stack (e.g., ")") fails immediately.',
              'Leftover opening brackets (e.g., "((") fail the final stack.length === 0 check.',
            ],
            pitfalls: [
              'Using simple counters per bracket type fails on interleaved mismatches like "([)]".',
            ],
          },
        };
      }

      steps.push({
        stepNumber: stepNumber++,
        activeLine: 6,
        title: `Match '${popped}' with '${ch}'`,
        explanation: `Popped '${popped}' matches closing '${ch}'. Continue scanning.`,
        variables: { i: String(i), ch, popped, stack: `[${stack.join(', ')}]` },
        items: chars.map((c, idx) => ({
          label: `[${idx}]`,
          value: c,
          state: idx === i ? 'found' : idx < i ? 'active' : 'default',
        })),
        auxItems: stackAux(),
      });
    }
  }

  const valid = stack.length === 0;
  steps.push({
    stepNumber: stepNumber++,
    activeLine: 8,
    title: valid ? 'Valid: Stack Empty (true)' : 'Invalid: Unclosed Brackets (false)',
    explanation: valid
      ? 'All brackets matched and the stack is empty, so return true.'
      : `Stack still contains [${stack.join(', ')}], so return false.`,
    variables: { stack: `[${stack.join(', ')}]`, result: String(valid) },
    items: chars.map((c, idx) => ({
      label: `[${idx}]`,
      value: c,
      state: valid ? 'found' : 'eliminated',
    })),
    auxItems: stackAux(),
  });

  return {
    id: 'valid_parentheses',
    name: 'Valid Parentheses (Stack)',
    subtitle: 'LIFO bracket matching and nesting verification',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks:
        'A stack enforces Last-In First-Out matching for nested pairs.',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(n)',
      edgeCases: ['Empty string, leading close bracket, unclosed brackets.'],
      pitfalls: ['Counters alone fail on "([)]".'],
    },
  };
}

function buildBubbleSortProgram(inputArr: number[]): VisualizerProgram {
  const arr = [...inputArr];
  const codeLines = [
    'function bubbleSort(arr) {',
    '  for (let i = 0; i < arr.length - 1; i++) {',
    '    for (let j = 0; j < arr.length - 1 - i; j++) {',
    '      if (arr[j] > arr[j + 1]) {',
    '        [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];',
    '      }',
    '    }',
    '  }',
    '  return arr;',
    '}',
  ];

  const steps: VisualizerStep[] = [];
  let stepNumber = 0;
  const n = arr.length;

  const makeItems = (a: number[], sortedFrom: number, activePair?: [number, number]) =>
    a.map((v, idx) => ({
      label: `[${idx}]`,
      value: String(v),
      state: (activePair && (idx === activePair[0] || idx === activePair[1])
        ? 'highlight'
        : idx >= sortedFrom
          ? 'found'
          : 'default') as VisualizerStep['items'][number]['state'],
    }));

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 1,
    title: 'Initial Unsorted Array',
    explanation: `Start Bubble Sort on ${n} elements. Each outer pass places the next largest value at the end.`,
    variables: { i: '0', j: '-' },
    items: makeItems(arr, n),
  });

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1 - i; j++) {
      steps.push({
        stepNumber: stepNumber++,
        activeLine: 3,
        title: `Compare arr[${j}] (${arr[j]}) & arr[${j + 1}] (${arr[j + 1]})`,
        explanation:
          arr[j] > arr[j + 1]
            ? `${arr[j]} > ${arr[j + 1]}, so we will swap them.`
            : `${arr[j]} <= ${arr[j + 1]}, already in order.`,
        variables: { i: String(i), j: String(j), 'arr[j]': String(arr[j]), 'arr[j+1]': String(arr[j + 1]) },
        items: makeItems(arr, n - i, [j, j + 1]),
      });

      if (arr[j] > arr[j + 1]) {
        [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
        steps.push({
          stepNumber: stepNumber++,
          activeLine: 4,
          title: `Swapped indices ${j} and ${j + 1}`,
          explanation: `Array is now [${arr.join(', ')}].`,
          variables: { i: String(i), j: String(j), swapped: 'true' },
          items: makeItems(arr, n - i, [j, j + 1]),
        });
      }
    }
  }

  steps.push({
    stepNumber: stepNumber++,
    activeLine: 8,
    title: 'Array Sorted',
    explanation: `All passes complete. Final sorted array: [${arr.join(', ')}].`,
    variables: { result: `[${arr.join(', ')}]` },
    items: makeItems(arr, 0),
  });

  return {
    id: 'bubble_sort',
    name: 'Bubble Sort (In-Place)',
    subtitle: 'Adjacent comparison and swapping pass by pass',
    codeLines,
    steps,
    fullUnderstanding: {
      whyItWorks:
        'Each outer pass bubbles the largest unsorted value to its final sorted position at the right end of the active range.',
      timeComplexity: 'O(n^2) worst/average; O(n) best if early-exit flag added',
      spaceComplexity: 'O(1) — sorts in place',
      edgeCases: [
        'Already-sorted array still runs inner loops unless a swapped flag stops early.',
        'Empty or single-element array needs 0 swaps.',
      ],
      pitfalls: [
        'Looping j up to arr.length - 1 without subtracting i re-checks already sorted tail elements.',
      ],
    },
  };
}

export function buildVisualizerProgram(
  id: VisualizerAlgorithmId,
  options?: {
    arrayInput?: string;
    targetInput?: string;
    bracketInput?: string;
  }
): VisualizerProgram {
  const parsedNums = (options?.arrayInput || '')
    .split(/[\s,]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n))
    .slice(0, 10);

  if (id === 'binary_search') {
    const nums = parsedNums.length > 0 ? parsedNums : [3, 8, 12, 17, 23, 31, 38, 42, 56];
    const target = Number.isFinite(Number(options?.targetInput))
      ? Number(options?.targetInput)
      : 31;
    return buildBinarySearchProgram(nums, target);
  }

  if (id === 'two_sum') {
    const nums = parsedNums.length >= 2 ? parsedNums : [2, 7, 11, 15];
    const target = Number.isFinite(Number(options?.targetInput))
      ? Number(options?.targetInput)
      : 9;
    return buildTwoSumProgram(nums, target);
  }

  if (id === 'valid_parentheses') {
    const raw = (options?.bracketInput || '{[()]}').replace(/[^()[\]{}]/g, '').slice(0, 12);
    return buildValidParenthesesProgram(raw || '{[()]}');
  }

  const sortNums = parsedNums.length >= 2 ? parsedNums : [19, 5, 14, 2, 11];
  return buildBubbleSortProgram(sortNums);
}
