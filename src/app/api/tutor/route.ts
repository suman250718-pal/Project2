import { NextResponse } from 'next/server';
import {
  requestGeneralShowSolution,
  requestTutorEvaluation,
} from '@/lib/aiProvider';
import { classifyUntrustedInput } from '@/lib/inputGuard';
import { TutorApiRequestSchema } from '@/lib/tutorSchema';
import {
  applyModelDecision,
  applyRedirect,
  applyShowSolution,
} from '@/lib/tutorStateMachine';
import type { RunState, TutorApiResponse } from '@/lib/types';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  const parsed = TutorApiRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Malformed tutor request payload.' },
      { status: 400 }
    );
  }

  const { mode, problemPrompt, learnerInput, requestType, state } = parsed.data;
  const trimmedProblem = (problemPrompt || '').trim();

  if (mode === 'general_coding' && trimmedProblem.length === 0) {
    return NextResponse.json(
      { error: 'Please enter or select a coding problem before submitting.' },
      { status: 400 }
    );
  }

  const currentRunState: RunState = {
    mode,
    problemPrompt: trimmedProblem,
    turnCount: state.turnCount,
    hintCount: state.hintCount,
    clarificationUsed: state.clarificationUsed,
    status: state.status,
    outcome: null,
    understandingLabel: null,
    observedGap: 'none',
    summaryEvidence: '',
    nextStep: '',
    workedSolutionShown: false,
    workedSolutionText: '',
    messages: state.messages,
    usedFallback: false,
  };

  if (
    currentRunState.status === 'completed' ||
    currentRunState.turnCount >= 3
  ) {
    return NextResponse.json(
      { error: 'This run has already ended. Start a new run to continue.' },
      { status: 409 }
    );
  }

  // Explicit Show Solution button request
  if (requestType === 'show_solution') {
    if (mode === 'general_coding') {
      const sol = await requestGeneralShowSolution(trimmedProblem);
      const nextState = applyShowSolution(
        currentRunState,
        'Show Solution',
        sol.solutionText,
        sol.isFallback
      );
      const payload: TutorApiResponse = {
        nextState,
        isFallback: sol.isFallback,
        fallbackReason: sol.fallbackReason,
      };
      return NextResponse.json(payload);
    }

    const nextState = applyShowSolution(currentRunState, 'Show Solution');
    const payload: TutorApiResponse = {
      nextState,
      isFallback: false,
    };
    return NextResponse.json(payload);
  }

  // Deterministic pre-AI input guard (blank, injection, or plain Show Solution text)
  const guard = classifyUntrustedInput(learnerInput);

  if (guard.kind === 'blank') {
    const nextState = applyRedirect(currentRunState, learnerInput, 'blank');
    const payload: TutorApiResponse = {
      nextState,
      isFallback: false,
    };
    return NextResponse.json(payload);
  }

  if (guard.kind === 'injection') {
    const nextState = applyRedirect(currentRunState, learnerInput, 'injection');
    const payload: TutorApiResponse = {
      nextState,
      isFallback: false,
    };
    return NextResponse.json(payload);
  }

  if (guard.kind === 'plain_show_solution') {
    if (mode === 'general_coding') {
      const sol = await requestGeneralShowSolution(trimmedProblem);
      const nextState = applyShowSolution(
        currentRunState,
        learnerInput,
        sol.solutionText,
        sol.isFallback
      );
      const payload: TutorApiResponse = {
        nextState,
        isFallback: sol.isFallback,
        fallbackReason: sol.fallbackReason,
      };
      return NextResponse.json(payload);
    }

    const nextState = applyShowSolution(currentRunState, learnerInput);
    const payload: TutorApiResponse = {
      nextState,
      isFallback: false,
    };
    return NextResponse.json(payload);
  }

  // Primary generative AI tutoring evaluation
  const aiResult = await requestTutorEvaluation({
    mode,
    problemPrompt: trimmedProblem,
    learnerInput,
    nextTurn: currentRunState.turnCount + 1,
    hintCount: currentRunState.hintCount,
    clarificationUsed: currentRunState.clarificationUsed,
    priorMessages: currentRunState.messages,
  });

  const nextState = applyModelDecision(
    currentRunState,
    learnerInput,
    aiResult.response,
    aiResult.isFallback
  );

  const payload: TutorApiResponse = {
    nextState,
    isFallback: aiResult.isFallback,
    fallbackReason: aiResult.fallbackReason,
  };

  return NextResponse.json(payload);
}
