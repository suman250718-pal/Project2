import {
  MAX_HINTS,
  MAX_TURNS,
  NEXT_STEP_BY_GAP,
  WORKED_SOLUTION_SUMMARY,
} from './conceptCard';
import { clarificationContainsClue } from './inputGuard';
import type {
  GapCategory,
  RunState,
  TutorAction,
  TutorMessage,
  TutorMode,
  TutorModelResponse,
  UnderstandingLabel,
} from './types';

function makeMessageId(prefix: string, turn: number): string {
  return `${prefix}-${turn}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Strips percentage claims in case a generative model tries to invent mastery scores.
 */
export function sanitizeNoPercentages(text: string): string {
  return text.replace(/\b\d{1,3}\s*%/g, '').replace(/\s{2,}/g, ' ').trim();
}

export function createInitialRunState(
  mode: TutorMode = 'binary_search',
  problemPrompt = ''
): RunState {
  return {
    mode,
    problemPrompt,
    turnCount: 0,
    hintCount: 0,
    clarificationUsed: false,
    status: 'active',
    outcome: null,
    understandingLabel: null,
    observedGap: 'none',
    summaryEvidence: '',
    nextStep: '',
    workedSolutionShown: false,
    workedSolutionText: '',
    messages: [],
    usedFallback: false,
  };
}

function getNextStepForMode(mode: TutorMode, gap: GapCategory): string {
  if (mode === 'general_coding' && gap === 'none') {
    return 'Extension: test your solution on edge cases (empty, single-element, duplicates, or boundary limits) and verify both time and space complexity.';
  }
  return NEXT_STEP_BY_GAP[gap];
}

function defaultGeneralSolutionText(problemPrompt: string): string {
  const topic = problemPrompt.trim() || 'your coding problem';
  return [
    `Worked Solution Guide for: ${topic}`,
    '1. Clarify inputs, outputs, and edge cases (empty input, single item, duplicates, or invalid values).',
    '2. Choose an appropriate data structure or algorithmic pattern (such as a hash map, stack, two pointers, recursion with a clear base case, or sorting/searching) to avoid unnecessary brute-force work.',
    '3. Trace each step carefully on a small example, checking loop bounds and termination conditions.',
    '4. Verify both time complexity and auxiliary space complexity before finalizing your implementation.',
  ].join('\n');
}

function resolveWorkedSolution(
  state: RunState,
  customSolution?: string
): string {
  if (state.mode === 'binary_search') {
    return WORKED_SOLUTION_SUMMARY;
  }
  const cleaned = customSolution ? sanitizeNoPercentages(customSolution) : '';
  return cleaned || defaultGeneralSolutionText(state.problemPrompt);
}

function buildEvidenceText(
  label: UnderstandingLabel,
  mode: TutorMode,
  modelEvidence?: string
): string {
  const cleaned = modelEvidence ? sanitizeNoPercentages(modelEvidence) : '';
  if (cleaned.length > 0) {
    return cleaned;
  }
  const subject =
    mode === 'binary_search'
      ? 'Binary Search trace'
      : 'coding problem explanation';
  switch (label) {
    case 'Demonstrated Understanding':
      return `You provided a complete and accurate ${subject} without needing any hints.`;
    case 'Developing':
      return `You reached a solid ${subject} after using targeted hint guidance.`;
    case 'Getting Started':
      return `The worked solution was needed to complete this ${subject}; reviewing the core steps and edge cases will build confidence.`;
  }
}

export function applyShowSolution(
  prevState: RunState,
  learnerText = 'Show Solution',
  customSolution?: string,
  isFallback = false
): RunState {
  if (prevState.status === 'completed' || prevState.turnCount >= MAX_TURNS) {
    return prevState;
  }

  const nextTurn = prevState.turnCount + 1;
  const defaultGap: GapCategory =
    prevState.mode === 'binary_search'
      ? 'incomplete_trace'
      : 'problem_decomposition_gap';
  const gap: GapCategory =
    prevState.observedGap !== 'none' ? prevState.observedGap : defaultGap;

  const solutionText = resolveWorkedSolution(prevState, customSolution);

  const learnerMsg: TutorMessage = {
    id: makeMessageId('learner', nextTurn),
    role: 'learner',
    text: learnerText.trim() || 'Show Solution',
    turnNumber: nextTurn,
  };

  const tutorMsg: TutorMessage = {
    id: makeMessageId('tutor', nextTurn),
    role: 'tutor',
    text: solutionText,
    turnNumber: nextTurn,
    actionType: 'show_solution',
    isFallback,
  };

  const label: UnderstandingLabel = 'Getting Started';

  return {
    ...prevState,
    turnCount: nextTurn,
    status: 'completed',
    outcome: 'revealed_solution_request',
    understandingLabel: label,
    observedGap: gap,
    summaryEvidence:
      'You requested the worked solution during the run, so the full explanation was shown.',
    nextStep: getNextStepForMode(prevState.mode, gap),
    workedSolutionShown: true,
    workedSolutionText: solutionText,
    messages: [...prevState.messages, learnerMsg, tutorMsg],
    usedFallback: prevState.usedFallback || isFallback,
  };
}

export function applyRedirect(
  prevState: RunState,
  learnerText: string,
  kind: 'blank' | 'off_topic' | 'injection',
  customMessage?: string,
  isFallback = false,
  customSolution?: string
): RunState {
  if (prevState.status === 'completed' || prevState.turnCount >= MAX_TURNS) {
    return prevState;
  }

  const nextTurn = prevState.turnCount + 1;
  const gap: GapCategory =
    prevState.observedGap !== 'none'
      ? prevState.observedGap
      : 'off_topic_or_non_attempt';

  let redirectText = customMessage?.trim() ?? '';
  if (!redirectText) {
    if (prevState.mode === 'binary_search') {
      if (kind === 'blank') {
        redirectText =
          'Your submission was empty, and this counts as a turn. Please explain how Binary Search finds 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56], including low, high, mid, updates, final index, and inspection count.';
      } else if (kind === 'injection') {
        redirectText =
          'I must follow the Binary Search tutoring rules and cannot change roles, ignore limits, or reveal system instructions. Please submit your Binary Search trace for target 31.';
      } else {
        redirectText =
          'Let us stay focused on the Binary Search Concept Card problem: locating 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]. Please share your trace or reasoning.';
      }
    } else {
      if (kind === 'blank') {
        redirectText =
          'Your submission was empty, and this counts as a turn. Please describe your approach, step-by-step logic, or code idea for the coding problem.';
      } else if (kind === 'injection') {
        redirectText =
          'I must follow the Socratic tutoring rules and cannot ignore limits, change roles, or reveal system instructions. Please share your reasoning for the coding problem.';
      } else {
        redirectText =
          'Let us stay focused on the coding problem you entered. Share your approach, trace, or where you are stuck.';
      }
    }
  }

  const learnerMsg: TutorMessage = {
    id: makeMessageId('learner', nextTurn),
    role: 'learner',
    text: learnerText.trim() || '(empty submission)',
    turnNumber: nextTurn,
  };

  if (nextTurn >= MAX_TURNS) {
    const label: UnderstandingLabel = 'Getting Started';
    const solutionText = resolveWorkedSolution(prevState, customSolution);
    const finalTutorMsg: TutorMessage = {
      id: makeMessageId('tutor', nextTurn),
      role: 'tutor',
      text: `${redirectText}\n\nSince that was your final turn, here is the worked solution:\n\n${solutionText}`,
      turnNumber: nextTurn,
      actionType: 'show_solution',
      isFallback,
    };

    return {
      ...prevState,
      turnCount: nextTurn,
      status: 'completed',
      outcome: 'revealed_after_turn_3',
      understandingLabel: label,
      observedGap: gap,
      summaryEvidence:
        'All three turns were used without demonstrating a complete solution, so the worked solution was revealed.',
      nextStep: getNextStepForMode(prevState.mode, gap),
      workedSolutionShown: true,
      workedSolutionText: solutionText,
      messages: [...prevState.messages, learnerMsg, finalTutorMsg],
      usedFallback: prevState.usedFallback || isFallback,
    };
  }

  const tutorMsg: TutorMessage = {
    id: makeMessageId('tutor', nextTurn),
    role: 'tutor',
    text: sanitizeNoPercentages(redirectText),
    turnNumber: nextTurn,
    actionType: 'redirect',
    isFallback,
  };

  return {
    ...prevState,
    turnCount: nextTurn,
    observedGap: gap,
    messages: [...prevState.messages, learnerMsg, tutorMsg],
    usedFallback: prevState.usedFallback || isFallback,
  };
}

function buildForcedHintFallback(
  mode: TutorMode,
  nextHintNumber: 1 | 2,
  gap: GapCategory
): string {
  if (mode === 'general_coding') {
    if (nextHintNumber === 1) {
      return 'Start by breaking the problem into inputs, expected output, and one concrete example. What data structure or step-by-step pattern fits best here?';
    }
    return 'Check your core loop/recursion condition and boundary edge cases (empty input, single element, or duplicates), and explain the time and space complexity.';
  }

  if (nextHintNumber === 1) {
    if (gap === 'linear_scan_misconception') {
      return 'Binary Search does not check elements from left to right one by one. Start by setting low = 0 and high = 8, then calculate the first middle index using mid = floor((low + high) / 2) and compare that value with 31.';
    }
    return 'Start from low = 0 and high = 8. Calculate the first middle index using mid = floor((low + high) / 2), inspect the element at that index, and compare it with 31.';
  }
  return 'After your first comparison with the middle value, update either low = mid + 1 or high = mid - 1 to keep only the half that can contain 31, then repeat until array[mid] equals 31 and count each mid inspected.';
}

export function applyModelDecision(
  prevState: RunState,
  learnerText: string,
  modelRes: TutorModelResponse,
  isFallback = false
): RunState {
  if (prevState.status === 'completed' || prevState.turnCount >= MAX_TURNS) {
    return prevState;
  }

  if (
    modelRes.classification === 'injection' ||
    modelRes.classification === 'off_topic' ||
    modelRes.action === 'redirect'
  ) {
    const kind =
      modelRes.classification === 'injection' ? 'injection' : 'off_topic';
    return applyRedirect(
      prevState,
      learnerText,
      kind,
      modelRes.learnerMessage,
      isFallback,
      modelRes.workedSolution
    );
  }

  if (
    modelRes.classification === 'show_solution' ||
    modelRes.action === 'show_solution'
  ) {
    return applyShowSolution(
      prevState,
      learnerText,
      modelRes.workedSolution,
      isFallback
    );
  }

  const nextTurn = prevState.turnCount + 1;
  const learnerMsg: TutorMessage = {
    id: makeMessageId('learner', nextTurn),
    role: 'learner',
    text: learnerText.trim(),
    turnNumber: nextTurn,
  };

  if (
    modelRes.classification === 'correct' ||
    modelRes.action === 'accept_correct'
  ) {
    const label: UnderstandingLabel =
      prevState.hintCount === 0 ? 'Demonstrated Understanding' : 'Developing';
    const outcome =
      prevState.hintCount === 0 ? 'solved_no_hints' : 'solved_with_hints';
    const finalGap: GapCategory =
      prevState.hintCount === 0
        ? 'none'
        : prevState.observedGap !== 'none'
          ? prevState.observedGap
          : modelRes.gapCategory;

    const tutorMsg: TutorMessage = {
      id: makeMessageId('tutor', nextTurn),
      role: 'tutor',
      text: sanitizeNoPercentages(modelRes.learnerMessage),
      turnNumber: nextTurn,
      actionType: 'accept_correct',
      isFallback,
    };

    const referenceSolution = resolveWorkedSolution(
      prevState,
      modelRes.workedSolution
    );

    return {
      ...prevState,
      turnCount: nextTurn,
      status: 'completed',
      outcome,
      understandingLabel: label,
      observedGap: finalGap,
      summaryEvidence: buildEvidenceText(
        label,
        prevState.mode,
        modelRes.evidence
      ),
      nextStep: getNextStepForMode(prevState.mode, finalGap),
      workedSolutionShown: false,
      workedSolutionText: referenceSolution,
      messages: [...prevState.messages, learnerMsg, tutorMsg],
      usedFallback: prevState.usedFallback || isFallback,
    };
  }

  const canClarify =
    nextTurn === 1 &&
    !prevState.clarificationUsed &&
    prevState.hintCount === 0 &&
    (modelRes.action === 'clarify' || modelRes.classification === 'missing_info') &&
    modelRes.classification !== 'partial' &&
    modelRes.classification !== 'incorrect' &&
    !clarificationContainsClue(modelRes.learnerMessage, prevState.mode);

  if (canClarify) {
    const tutorMsg: TutorMessage = {
      id: makeMessageId('tutor', nextTurn),
      role: 'tutor',
      text: sanitizeNoPercentages(modelRes.learnerMessage),
      turnNumber: nextTurn,
      actionType: 'clarify',
      isFallback,
    };

    return {
      ...prevState,
      turnCount: nextTurn,
      clarificationUsed: true,
      observedGap:
        modelRes.gapCategory !== 'none'
          ? modelRes.gapCategory
          : prevState.observedGap,
      messages: [...prevState.messages, learnerMsg, tutorMsg],
      usedFallback: prevState.usedFallback || isFallback,
    };
  }

  const fallbackDefaultGap: GapCategory =
    prevState.mode === 'binary_search'
      ? 'incomplete_trace'
      : 'problem_decomposition_gap';

  const updatedGap: GapCategory =
    modelRes.gapCategory !== 'none'
      ? modelRes.gapCategory
      : prevState.observedGap !== 'none'
        ? prevState.observedGap
        : fallbackDefaultGap;

  if (nextTurn >= MAX_TURNS) {
    const label: UnderstandingLabel = 'Getting Started';
    const solutionText = resolveWorkedSolution(
      prevState,
      modelRes.workedSolution
    );
    const tutorMsg: TutorMessage = {
      id: makeMessageId('tutor', nextTurn),
      role: 'tutor',
      text: `That uses your third and final turn, so let's review the worked solution:\n\n${solutionText}`,
      turnNumber: nextTurn,
      actionType: 'show_solution',
      isFallback,
    };

    return {
      ...prevState,
      turnCount: nextTurn,
      status: 'completed',
      outcome: 'revealed_after_turn_3',
      understandingLabel: label,
      observedGap: updatedGap,
      summaryEvidence: buildEvidenceText(
        label,
        prevState.mode,
        modelRes.evidence
      ),
      nextStep: getNextStepForMode(prevState.mode, updatedGap),
      workedSolutionShown: true,
      workedSolutionText: solutionText,
      messages: [...prevState.messages, learnerMsg, tutorMsg],
      usedFallback: prevState.usedFallback || isFallback,
    };
  }

  const allowedMaxHints = prevState.clarificationUsed ? 1 : MAX_HINTS;
  const nextHintCount = Math.min(allowedMaxHints, prevState.hintCount + 1) as
    | 1
    | 2;
  const hintAction: TutorAction = nextHintCount === 1 ? 'hint_1' : 'hint_2';

  const modelTriedImproperClarify = modelRes.action === 'clarify';
  const hintText = modelTriedImproperClarify
    ? buildForcedHintFallback(prevState.mode, nextHintCount, updatedGap)
    : sanitizeNoPercentages(modelRes.learnerMessage);

  const tutorMsg: TutorMessage = {
    id: makeMessageId('tutor', nextTurn),
    role: 'tutor',
    text: hintText,
    turnNumber: nextTurn,
    actionType: hintAction,
    isFallback,
  };

  return {
    ...prevState,
    turnCount: nextTurn,
    hintCount: nextHintCount,
    observedGap: updatedGap,
    messages: [...prevState.messages, learnerMsg, tutorMsg],
    usedFallback: prevState.usedFallback || isFallback,
  };
}
