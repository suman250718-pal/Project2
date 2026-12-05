import type { GapCategory, ReplayStep } from './types';

export const PRACTICE_ARRAY = [3, 8, 12, 17, 23, 31, 38, 42, 56] as const;
export const PRACTICE_TARGET = 31;
export const MAX_TURNS = 3;
export const MAX_HINTS = 2;

export const CONCEPT_CARD = {
  title: 'Concept Card — Binary Search',
  learningObjective:
    'By the end of the learning interaction, you should be able to explain how Binary Search works on a sorted array, trace the changes to its search boundaries, and identify the position of a target element.',
  whatIsBinarySearch: [
    'Binary Search is an efficient searching algorithm used to find an element in a sorted collection.',
    'Instead of checking every element one by one, it repeatedly divides the search range into two halves.',
  ],
  howItWorks: [
    'Initialise low to the first index (0) and high to the last index (length - 1).',
    'Calculate the middle index: mid = floor((low + high) / 2).',
    'Compare array[mid] with the target: if equal, the element is found; if smaller than target, search the right half with low = mid + 1; if greater than target, search the left half with high = mid - 1.',
    'Repeat while low <= high.',
    'If low > high, the target is not present.',
  ],
  importantPoints: [
    'The input must be sorted in ascending order.',
    'Array indexing starts from zero.',
    'Each iteration eliminates approximately half of the remaining search range.',
    'Time complexity: O(log n).',
    'Auxiliary space for the iterative approach: O(1).',
    'All array elements are assumed distinct.',
  ],
  taskChecklist: [
    'The initial values of low and high.',
    'The mid index and corresponding array element in every iteration.',
    'How low or high changes after each comparison.',
    'The final index at which the target is found.',
    'The number of middle elements inspected.',
  ],
} as const;

export const GENERAL_CODING_EXAMPLES = [
  {
    label: 'Two Sum (Arrays & Hash Map)',
    prompt:
      'Given an integer array nums and an integer target, explain how to find indices of two numbers that add up to target in better than O(n^2) time, including edge cases.',
  },
  {
    label: 'Valid Parentheses (Stack)',
    prompt:
      'Explain how to check whether a string containing (), {}, and [] brackets is valid and balanced, and trace an example with mismatched brackets.',
  },
  {
    label: 'Debug Recursion / Base Case',
    prompt:
      'Why does a recursive function to compute factorial(n) or tree depth cause a stack overflow if the base case or recursive step is wrong? Explain how to fix it.',
  },
  {
    label: 'SQL Top Scores Query',
    prompt:
      'Write and explain a SQL query to find the top 3 highest-scoring students per department, handling ties and empty departments cleanly.',
  },
] as const;

export const REFERENCE_REPLAY_STEPS: readonly ReplayStep[] = [
  {
    stepIndex: 0,
    title: 'Initial Search Range',
    low: 0,
    high: 8,
    mid: null,
    midValue: null,
    decision:
      'Start with low = 0 and high = 8 so the active search range covers all 9 elements (indices 0 through 8).',
    inspectionsSoFar: 0,
    found: false,
  },
  {
    stepIndex: 1,
    title: 'Iteration 1',
    low: 0,
    high: 8,
    mid: 4,
    midValue: 23,
    decision:
      'mid = floor((0 + 8) / 2) = 4, array[4] = 23. Since 31 is greater than 23, discard the left half (indices 0–4) and set low = 5 (high stays 8).',
    inspectionsSoFar: 1,
    found: false,
  },
  {
    stepIndex: 2,
    title: 'Iteration 2',
    low: 5,
    high: 8,
    mid: 6,
    midValue: 38,
    decision:
      'mid = floor((5 + 8) / 2) = 6, array[6] = 38. Since 31 is smaller than 38, discard the right half (indices 6–8) and set high = 5 (low stays 5).',
    inspectionsSoFar: 2,
    found: false,
  },
  {
    stepIndex: 3,
    title: 'Iteration 3 (Found)',
    low: 5,
    high: 5,
    mid: 5,
    midValue: 31,
    decision:
      'mid = floor((5 + 5) / 2) = 5, array[5] = 31. Target 31 matches array[5], so it is found at index 5 after 3 middle elements inspected.',
    inspectionsSoFar: 3,
    found: true,
  },
];

export const WORKED_SOLUTION_SUMMARY = [
  'Worked Solution for [3, 8, 12, 17, 23, 31, 38, 42, 56] with target 31:',
  '• Start: low = 0, high = 8',
  '• Iteration 1: mid = floor((0 + 8) / 2) = 4, array[4] = 23. Because 31 > 23, discard the left half and set low = 5.',
  '• Iteration 2: mid = floor((5 + 8) / 2) = 6, array[6] = 38. Because 31 < 38, discard the right half and set high = 5.',
  '• Iteration 3: mid = floor((5 + 5) / 2) = 5, array[5] = 31. Target found at index 5.',
  '• Result: Found at index 5 after inspecting 3 middle elements.',
].join('\n');

export const GAP_LABELS: Record<GapCategory, string> = {
  none: 'No concept gap observed',
  linear_scan_misconception: 'Checking elements sequentially instead of halving the range',
  missing_initial_bounds: 'Missing or unclear initial low/high boundaries',
  mid_calculation_error: 'Middle index calculation (floor((low + high) / 2))',
  boundary_update_error: 'Updating low = mid + 1 or high = mid - 1 after comparisons',
  incomplete_trace: 'Tracing all iterations through termination',
  termination_or_index_error: 'Final zero-based index or inspection count',
  problem_decomposition_gap: 'Breaking the problem into clear subproblems or steps',
  edge_case_or_constraint_gap: 'Handling edge cases, empty inputs, or boundary constraints',
  complexity_or_efficiency_gap: 'Reasoning about time or space complexity trade-offs',
  syntax_or_logic_bug: 'Core algorithm logic, loop invariant, or state update',
  off_topic_or_non_attempt: 'Engaging directly with the coding problem',
};

export const NEXT_STEP_BY_GAP: Record<GapCategory, string> = {
  none: 'Extension from the Concept Card: trace how Binary Search behaves when the target is absent from [3, 8, 12, 17, 23, 31, 38, 42, 56] (for example, stopping when low > high).',
  linear_scan_misconception:
    'Practise comparing only the middle element mid = floor((low + high) / 2) with the target so each step eliminates half the remaining range rather than scanning one by one.',
  missing_initial_bounds:
    'Start every Binary Search trace by explicitly writing low = 0 and high = length - 1 using zero-based indexing before computing mid.',
  mid_calculation_error:
    'Revisit mid = floor((low + high) / 2) on narrow ranges like low = 5, high = 8 (mid = 6) and low = 5, high = 5 (mid = 5).',
  boundary_update_error:
    'Review why mid itself can be excluded after a mismatch: set low = mid + 1 when target > array[mid] and high = mid - 1 when target < array[mid].',
  incomplete_trace:
    'Write out every iteration in a table (low, high, mid, array[mid], decision) until array[mid] equals the target or low > high.',
  termination_or_index_error:
    'Double-check zero-based array indices and count only the middle elements inspected at each iteration before reporting the final index.',
  problem_decomposition_gap:
    'Before writing code, write out inputs, outputs, and the step-by-step invariant or data flow on a small concrete example.',
  edge_case_or_constraint_gap:
    'Test your reasoning against boundary cases—empty input, single element, duplicates, and worst-case constraints.',
  complexity_or_efficiency_gap:
    'Compare your current approach against a faster data structure or algorithm and state both time and space complexity.',
  syntax_or_logic_bug:
    'Dry-run your loop conditions, pointer updates, or base cases line by line on a 3-element test case to spot off-by-one or state bugs.',
  off_topic_or_non_attempt:
    'State your proposed approach, step-by-step reasoning, or code attempt directly for the chosen problem.',
};
