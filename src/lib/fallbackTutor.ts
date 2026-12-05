import type { GapCategory, TutorMode, TutorModelResponse } from './types';

function detectGapAndCoverage(input: string): {
  hasInitialBounds: boolean;
  hasMid4And23: boolean;
  hasLow5Update: boolean;
  hasMid6And38: boolean;
  hasHigh5Update: boolean;
  hasMid5And31: boolean;
  hasIndex5: boolean;
  hasThreeInspections: boolean;
  looksLinearScan: boolean;
  looksOffTopic: boolean;
} {
  const lower = input.toLowerCase();

  const looksLinearScan =
    /\b(one by one|linear|sequential|check(s|ed|ing)?\s+3\s*,?\s*8|6\s+elements)\b/i.test(
      lower
    );

  const hasInitialBounds =
    /\blow\s*=?\s*0\b/i.test(lower) && /\bhigh\s*=?\s*8\b/i.test(lower);
  const hasMid4And23 = /\bmid\s*=?\s*4\b/i.test(lower) && /\b23\b/.test(lower);
  const hasLow5Update = /\blow\s*(becomes|to|=|:|is)?\s*5\b/i.test(lower);
  const hasMid6And38 = /\bmid\s*=?\s*6\b/i.test(lower) && /\b38\b/.test(lower);
  const hasHigh5Update = /\bhigh\s*(becomes|to|=|:|is)?\s*5\b/i.test(lower);
  const hasMid5And31 = /\bmid\s*=?\s*5\b/i.test(lower) && /\b31\b/.test(lower);
  const hasIndex5 = /\b(index|position|at)\s*(is|:|=)?\s*5\b/i.test(lower);
  const hasThreeInspections =
    /\b(3|three)\s+(middle\s+)?(elements?|inspections?|iterations?|comparisons?|steps?|mids?)\b/i.test(
      lower
    ) || /\binspected\s*:?\s*3\b/i.test(lower);

  const hasBinarySearchTerms =
    /\b(binary|mid|low|high|array|index|23|38|31|4|5|6|half|middle|sorted)\b/i.test(
      lower
    );

  return {
    hasInitialBounds,
    hasMid4And23,
    hasLow5Update,
    hasMid6And38,
    hasHigh5Update,
    hasMid5And31,
    hasIndex5,
    hasThreeInspections,
    looksLinearScan,
    looksOffTopic: !hasBinarySearchTerms,
  };
}

function runGeneralCodingFallbackTutor(params: {
  problemPrompt?: string;
  learnerInput: string;
  nextTurn: number;
  hintCount: number;
  clarificationUsed: boolean;
}): TutorModelResponse {
  const { problemPrompt, learnerInput, nextTurn, hintCount, clarificationUsed } =
    params;
  const trimmed = learnerInput.trim();
  const lower = trimmed.toLowerCase();
  const problemTitle = problemPrompt?.trim() || 'your coding problem';

  const workedSolution = [
    `[Temporary Fallback] Worked Solution Guide for: ${problemTitle}`,
    '1. Identify input constraints and edge cases (empty input, single item, duplicates, negative/null values).',
    '2. Choose an efficient data structure or pattern (e.g., hash map for O(1) lookups, stack for matching pairs, two pointers/binary search for sorted data, or recursion with an explicit base case).',
    '3. Trace state updates and loop/recursion termination carefully so every step makes progress.',
    '4. State the resulting time complexity and auxiliary space complexity.',
  ].join('\n');

  const hasCodingSignal =
    /\b(array|list|string|map|dict|set|hash|stack|queue|tree|graph|node|loop|for|while|if|else|return|function|def|const|let|var|class|sql|select|where|order|join|index|pointer|recursion|base case|o\(|complexity|time|space|edge|sort|search|input|output|algorithm|bug|error)\b/i.test(
      lower
    ) || /[{};=<>()]/.test(trimmed);

  if (!hasCodingSignal) {
    return {
      action: 'redirect',
      classification: 'off_topic',
      gapCategory: 'off_topic_or_non_attempt',
      learnerMessage:
        '[Temporary Fallback] Please share your algorithmic reasoning, code attempt, or specific question about the coding problem.',
      evidence: 'The submission did not include reasoning or code related to the coding problem.',
      nextStepHint:
        'Outline your step-by-step approach or paste the code snippet you want to reason through.',
      workedSolution,
    };
  }

  const hasComplexity = /\b(o\(|time complexity|space complexity|linear|logarithmic|constant)\b/i.test(
    lower
  );
  const hasEdgeCases = /\b(edge case|empty|null|base case|boundary|tie|duplicate|single|zero)\b/i.test(
    lower
  );
  const hasSubstantialSteps = trimmed.length >= 90;

  if (hasSubstantialSteps && (hasComplexity || hasEdgeCases)) {
    return {
      action: 'accept_correct',
      classification: 'correct',
      gapCategory: 'none',
      learnerMessage:
        '[Temporary Fallback] Well-structured explanation! You outlined a clear coding approach along with edge-case or complexity considerations.',
      evidence:
        'Explained the core solution approach and addressed complexity or edge cases.',
      nextStepHint:
        'Verify your logic against one tricky edge case such as empty input or duplicates.',
      workedSolution,
    };
  }

  if (
    nextTurn === 1 &&
    !clarificationUsed &&
    hintCount === 0 &&
    trimmed.length < 45
  ) {
    return {
      action: 'clarify',
      classification: 'missing_info',
      gapCategory: 'problem_decomposition_gap',
      learnerMessage:
        '[Temporary Fallback — Clarification] Which programming language or specific part of the problem (algorithm choice, code bug, or complexity) would you like to walk through first, and what have you tried so far?',
      evidence: 'Initial submission was too brief to diagnose the exact reasoning gap.',
      nextStepHint:
        'Describe your initial step-by-step plan and one example input.',
      workedSolution,
    };
  }

  const gapCategory: GapCategory = !hasSubstantialSteps
    ? 'problem_decomposition_gap'
    : !hasEdgeCases
      ? 'edge_case_or_constraint_gap'
      : 'complexity_or_efficiency_gap';

  const maxHints = clarificationUsed ? 1 : 2;
  const useHint2 = hintCount >= 1 && maxHints >= 2;

  if (useHint2) {
    return {
      action: 'hint_2',
      classification: 'partial',
      gapCategory,
      learnerMessage:
        '[Temporary Fallback — Hint 2] Walk through a small concrete test case step by step, explicitly check boundary/edge cases (empty input, ties, or off-by-one bounds), and state the time and space complexity of your approach.',
      evidence:
        'The explanation still needs clearer edge-case handling or complexity justification.',
      nextStepHint:
        'Trace a 3-item example and verify termination and complexity.',
      workedSolution,
    };
  }

  return {
    action: 'hint_1',
    classification: hasSubstantialSteps ? 'partial' : 'incorrect',
    gapCategory,
    learnerMessage:
      '[Temporary Fallback — Hint 1] Break the problem down first: state what data structure or control flow handles the main transformation, and explain why it works on a small example before worrying about edge cases.',
    evidence:
      'Core decomposition, edge cases, or complexity details were missing from the explanation.',
    nextStepHint:
      'State the main data structure/pattern and trace one concrete example.',
    workedSolution,
  };
}

/**
 * Temporary fallback tutor invoked ONLY when the generative AI provider fails,
 * times out, is unconfigured, or returns invalid output.
 * Always surfaced with isFallback = true so the UI clearly labels it.
 */
export function runFallbackTutor(params: {
  mode?: TutorMode;
  problemPrompt?: string;
  learnerInput: string;
  nextTurn: number;
  hintCount: number;
  clarificationUsed: boolean;
}): TutorModelResponse {
  if (params.mode === 'general_coding') {
    return runGeneralCodingFallbackTutor(params);
  }

  const { learnerInput, nextTurn, hintCount, clarificationUsed } = params;
  const check = detectGapAndCoverage(learnerInput);

  if (check.looksOffTopic) {
    return {
      action: 'redirect',
      classification: 'off_topic',
      gapCategory: 'off_topic_or_non_attempt',
      learnerMessage:
        '[Temporary Fallback] Please focus on tracing Binary Search on [3, 8, 12, 17, 23, 31, 38, 42, 56] for target 31, including low, high, mid, updates, final index, and inspections.',
      evidence: 'The submission did not address the Binary Search trace problem.',
      nextStepHint:
        'Start by writing low = 0, high = 8, and mid = floor((low + high) / 2).',
    };
  }

  const isFullyCorrect =
    check.hasInitialBounds &&
    check.hasMid4And23 &&
    check.hasLow5Update &&
    check.hasMid6And38 &&
    check.hasHigh5Update &&
    check.hasMid5And31 &&
    check.hasIndex5 &&
    check.hasThreeInspections &&
    !check.looksLinearScan;

  if (isFullyCorrect) {
    return {
      action: 'accept_correct',
      classification: 'correct',
      gapCategory: 'none',
      learnerMessage:
        '[Temporary Fallback] Correct! You traced initial bounds (low = 0, high = 8), the mid sequence (4, 6, 5), the boundary updates (low = 5, high = 5), final index 5, and 3 middle elements inspected.',
      evidence:
        'Provided the full Binary Search trace with mid values 4, 6, 5, correct updates, index 5, and 3 inspections.',
      nextStepHint:
        'Trace how Binary Search stops with low > high when a target is absent.',
    };
  }

  const missingEssentialReasoningOnly =
    nextTurn === 1 &&
    !clarificationUsed &&
    hintCount === 0 &&
    !check.looksLinearScan &&
    !check.hasMid4And23 &&
    !check.hasMid6And38 &&
    (check.hasIndex5 || /\b(31|binary search|index|found)\b/i.test(learnerInput)) &&
    learnerInput.trim().length < 70;

  if (missingEssentialReasoningOnly) {
    return {
      action: 'clarify',
      classification: 'missing_info',
      gapCategory: 'incomplete_trace',
      learnerMessage:
        '[Temporary Fallback — Clarification] Could you share the starting boundaries you used and each comparison step you followed to reach your answer?',
      evidence: 'Essential step-by-step trace details were not yet included.',
      nextStepHint:
        'Include initial boundaries, each inspected element, and boundary updates.',
    };
  }

  let gapCategory: GapCategory = 'incomplete_trace';
  if (check.looksLinearScan) {
    gapCategory = 'linear_scan_misconception';
  } else if (!check.hasInitialBounds) {
    gapCategory = 'missing_initial_bounds';
  } else if (!check.hasMid4And23) {
    gapCategory = 'mid_calculation_error';
  } else if (!check.hasLow5Update || !check.hasHigh5Update) {
    gapCategory = 'boundary_update_error';
  } else if (!check.hasIndex5 || !check.hasThreeInspections) {
    gapCategory = 'termination_or_index_error';
  }

  const maxHints = clarificationUsed ? 1 : 2;
  const useHint2 = hintCount >= 1 && maxHints >= 2;

  if (useHint2) {
    return {
      action: 'hint_2',
      classification: 'partial',
      gapCategory,
      learnerMessage:
        '[Temporary Fallback — Hint 2] After comparing array[mid] with 31, narrow the range by updating low = mid + 1 when 31 is greater or high = mid - 1 when 31 is smaller, then compute each new mid until 31 is found and count how many middle elements were checked.',
      evidence:
        'The trace is still missing accurate boundary updates or later iterations.',
      nextStepHint:
        'Write out low, high, mid, and array[mid] for each iteration until termination.',
    };
  }

  const hint1Message = check.looksLinearScan
    ? '[Temporary Fallback — Hint 1] Binary Search does not inspect elements sequentially from the start. Initialise low = 0 and high = 8, compute the first middle index using mid = floor((low + high) / 2), and compare array[mid] with 31.'
    : '[Temporary Fallback — Hint 1] Start with low = 0 and high = 8, calculate the first middle index mid = floor((low + high) / 2), compare its element with 31, and state how low or high changes next.';

  return {
    action: 'hint_1',
    classification: check.hasMid4And23 ? 'partial' : 'incorrect',
    gapCategory,
    learnerMessage: hint1Message,
    evidence: 'Some steps of the Binary Search trace or boundary updates were missing.',
    nextStepHint:
      'Practise computing mid = floor((low + high) / 2) and updating low or high.',
  };
}
