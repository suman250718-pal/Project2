'use client';

import { useState } from 'react';
import {
  CONCEPT_CARD,
  MAX_HINTS,
  MAX_TURNS,
  PRACTICE_ARRAY,
  PRACTICE_TARGET,
} from '@/lib/conceptCard';
import type { RunState } from '@/lib/types';

interface PracticeStripProps {
  runState: RunState;
  onInsertSnippet?: (snippet: string) => void;
}

export function PracticeStrip({ runState, onInsertSnippet }: PracticeStripProps) {
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [scratchpad, setScratchpad] = useState('');
  const maxAllowedHints = runState.clarificationUsed ? 1 : MAX_HINTS;
  const isCompleted = runState.status === 'completed';

  return (
    <section
      className="card card-accent-top panel-practice practice-strip"
      aria-labelledby="practice-problem-heading"
    >
      <div className="practice-header">
        <div className="practice-title-group">
          <h2 id="practice-problem-heading" className="section-heading">
            Practice Problem — Binary Search
          </h2>
          <span className="target-pill">Target: {PRACTICE_TARGET}</span>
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

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <p className="helper-hint" style={{ margin: 0 }}>
          Sorted ascending array (tap any cell to inspect its zero-based index and value):
        </p>
        {selectedCell !== null && (
          <span className="status-pill" aria-live="polite">
            Inspected cell: idx {selectedCell} → value{' '}
            {PRACTICE_ARRAY[selectedCell]}
          </span>
        )}
      </div>

      <div
        className="array-row"
        role="list"
        aria-label="Sorted practice array elements"
      >
        {PRACTICE_ARRAY.map((val, idx) => (
          <button
            key={idx}
            type="button"
            role="listitem"
            className={`array-cell array-cell--interactive ${
              selectedCell === idx ? 'array-cell--selected' : ''
            }`}
            aria-pressed={selectedCell === idx}
            aria-label={`Index ${idx}, value ${val}`}
            onClick={() =>
              setSelectedCell((prev) => (prev === idx ? null : idx))
            }
          >
            <span className="array-cell-index">idx {idx}</span>
            <span className="array-cell-value">{val}</span>
          </button>
        ))}
      </div>

      {onInsertSnippet && !isCompleted && (
        <div
          className="example-chips"
          role="group"
          aria-label="Formatting helper templates"
        >
          <button
            type="button"
            className="example-chip"
            onClick={() =>
              onInsertSnippet('low = , high = \nIteration 1: mid = , array[mid] = ')
            }
          >
            + Trace Template
          </button>
          <button
            type="button"
            className="example-chip"
            onClick={() =>
              onInsertSnippet('\nFinal index: \nMiddle elements inspected: ')
            }
          >
            + Final Result Lines
          </button>
        </div>
      )}

      <p style={{ margin: '0.5rem 0 0.25rem', fontWeight: 600, fontSize: '0.93rem' }}>
        Explain how Binary Search locates target {PRACTICE_TARGET}. Include:
      </p>
      <ol className="checklist">
        {CONCEPT_CARD.taskChecklist.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>

      <details className="concept-details">
        <summary>Open Concept Card Notes (Binary Search Reference)</summary>
        <div className="concept-grid">
          <div>
            <h4>Learning Objective</h4>
            <p style={{ margin: '0 0 0.5rem' }}>{CONCEPT_CARD.learningObjective}</p>
            <h4>What is Binary Search?</h4>
            <ul>
              {CONCEPT_CARD.whatIsBinarySearch.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div>
            <h4>How Does It Work?</h4>
            <ol>
              {CONCEPT_CARD.howItWorks.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
          <div>
            <h4>Important Points</h4>
            <ul>
              {CONCEPT_CARD.importantPoints.map((pt) => (
                <li key={pt}>{pt}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>

      <details className="concept-details">
        <summary>Open Local Trace Scratchpad (Drafting Area)</summary>
        <div className="scratchpad-box">
          <label htmlFor="bs-scratchpad" className="composer-label">
            Personal notes (stays only on this page, not sent until you copy or submit)
          </label>
          <textarea
            id="bs-scratchpad"
            className="composer-textarea composer-textarea--compact"
            style={{ marginTop: '0.45rem' }}
            placeholder="Jot down low, high, mid = floor((low + high) / 2), and comparisons here..."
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
