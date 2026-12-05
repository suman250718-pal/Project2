'use client';

import {
  GENERAL_CODING_EXAMPLES,
  MAX_HINTS,
  MAX_TURNS,
} from '@/lib/conceptCard';
import type { RunState } from '@/lib/types';

interface GeneralProblemPanelProps {
  runState: RunState;
  problemPrompt: string;
  onChangeProblem: (value: string) => void;
}

export function GeneralProblemPanel({
  runState,
  problemPrompt,
  onChangeProblem,
}: GeneralProblemPanelProps) {
  const maxAllowedHints = runState.clarificationUsed ? 1 : MAX_HINTS;
  const locked = runState.turnCount > 0 || runState.status === 'completed';

  return (
    <section
      className="card practice-strip"
      aria-labelledby="general-problem-heading"
    >
      <div className="practice-header">
        <div className="practice-title-group">
          <h2 id="general-problem-heading" className="section-heading">
            Any Coding Problem — Socratic Tutor
          </h2>
          <span className="target-pill">All Coding &amp; CS Topics</span>
        </div>

        <div className="status-pills" aria-label="Run progress">
          <span className="status-pill">
            Turn {runState.turnCount} / {MAX_TURNS}
          </span>
          <span className="status-pill">
            Hints {runState.hintCount} / {maxAllowedHints}
          </span>
          <span className="status-pill">
            Clarification: {runState.clarificationUsed ? 'Used (1/1)' : 'Available'}
          </span>
          <span className="status-pill">
            Status: {runState.status === 'active' ? 'Active' : 'Completed'}
          </span>
        </div>
      </div>

      <label htmlFor="coding-problem-input" className="composer-label">
        Coding problem, bug, SQL query, or algorithm question
      </label>

      <div
        className="example-chips"
        role="group"
        aria-label="Sample coding problems"
      >
        {GENERAL_CODING_EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            className="example-chip"
            disabled={locked}
            onClick={() => onChangeProblem(ex.prompt)}
          >
            {ex.label}
          </button>
        ))}
      </div>

      <textarea
        id="coding-problem-input"
        className="composer-textarea composer-textarea--compact"
        placeholder="Paste or type any coding problem, function, bug, or algorithm question you want to reason through..."
        value={problemPrompt}
        onChange={(e) => onChangeProblem(e.target.value)}
        disabled={locked}
      />

      <p className="helper-hint" style={{ margin: '0.45rem 0 0' }}>
        {locked
          ? 'Problem statement is locked for this run. Click Start New Run to switch problems.'
          : 'Pick a quick sample above or type any coding problem, then submit your reasoning or code idea below.'}
      </p>
    </section>
  );
}
