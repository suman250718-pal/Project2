'use client';

import { useState } from 'react';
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
  onInsertSnippet?: (snippet: string) => void;
}

const LANGUAGE_FOCUS = [
  'Any / Pseudocode',
  'Python',
  'JavaScript / TS',
  'Java / C++',
  'SQL',
] as const;

export function GeneralProblemPanel({
  runState,
  problemPrompt,
  onChangeProblem,
  onInsertSnippet,
}: GeneralProblemPanelProps) {
  const [selectedLang, setSelectedLang] = useState<string>('Any / Pseudocode');
  const [scratchpad, setScratchpad] = useState('');
  const maxAllowedHints = runState.clarificationUsed ? 1 : MAX_HINTS;
  const locked = runState.turnCount > 0 || runState.status === 'completed';
  const isCompleted = runState.status === 'completed';

  function handleLanguageSelect(lang: string) {
    setSelectedLang(lang);
    if (lang === 'Any / Pseudocode' || locked) return;
    const stripped = problemPrompt.replace(/^\[Language:\s*[^\]]+\]\s*/i, '');
    onChangeProblem(`[Language: ${lang}] ${stripped}`);
  }

  return (
    <section
      className="card card-accent-top panel-practice practice-strip"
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
            onClick={() => {
              const prefix =
                selectedLang !== 'Any / Pseudocode'
                  ? `[Language: ${selectedLang}] `
                  : '';
              onChangeProblem(`${prefix}${ex.prompt}`);
            }}
          >
            {ex.label}
          </button>
        ))}
      </div>

      <div
        className="example-chips"
        role="group"
        aria-label="Language focus"
      >
        {LANGUAGE_FOCUS.map((lang) => (
          <button
            key={lang}
            type="button"
            className={`example-chip ${
              selectedLang === lang ? 'example-chip--selected' : ''
            }`}
            aria-pressed={selectedLang === lang}
            disabled={locked}
            onClick={() => handleLanguageSelect(lang)}
          >
            {lang}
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

      {onInsertSnippet && !isCompleted && (
        <div
          className="example-chips"
          style={{ marginTop: '0.65rem', marginBottom: 0 }}
          role="group"
          aria-label="Reasoning structure helpers"
        >
          <button
            type="button"
            className="example-chip"
            onClick={() => onInsertSnippet('Approach & Data Structure:\n')}
          >
            + Approach
          </button>
          <button
            type="button"
            className="example-chip"
            onClick={() => onInsertSnippet('\nEdge Cases:\n')}
          >
            + Edge Cases
          </button>
          <button
            type="button"
            className="example-chip"
            onClick={() => onInsertSnippet('\nTime & Space Complexity:\n')}
          >
            + Complexity
          </button>
        </div>
      )}

      <p className="helper-hint" style={{ margin: '0.45rem 0 0' }}>
        {locked
          ? 'Problem statement is locked for this run. Click Start New Run to switch problems.'
          : 'Pick a sample or type any coding problem, then submit your reasoning or code idea below.'}
      </p>

      <details className="concept-details">
        <summary>Open Local Pseudocode Scratchpad</summary>
        <div className="scratchpad-box">
          <label htmlFor="general-scratchpad" className="composer-label">
            Personal notes or pseudocode draft (local to this page)
          </label>
          <textarea
            id="general-scratchpad"
            className="composer-textarea composer-textarea--compact"
            style={{ marginTop: '0.45rem' }}
            placeholder="Sketch your pseudocode, dry-run variables, or test cases here..."
            value={scratchpad}
            onChange={(e) => setScratchpad(e.target.value)}
          />
          <div className="btn-group" style={{ marginTop: '0.5rem' }}>
            {onInsertSnippet && !isCompleted && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!scratchpad.trim()}
                onClick={() => onInsertSnippet(scratchpad)}
              >
                Copy Draft to Answer
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!scratchpad}
              onClick={() => setScratchpad('')}
            >
              Clear Scratchpad
            </button>
          </div>
        </div>
      </details>
    </section>
  );
}
