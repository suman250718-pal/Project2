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
}

export function PracticeStrip({ runState }: PracticeStripProps) {
  const maxAllowedHints = runState.clarificationUsed ? 1 : MAX_HINTS;

  return (
    <section
      className="card practice-strip"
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

      <p className="helper-hint" style={{ margin: '0 0 0.4rem' }}>
        Sorted ascending array (zero-indexed, indices 0 to {PRACTICE_ARRAY.length - 1}):
      </p>

      <div
        className="array-row"
        role="list"
        aria-label="Sorted practice array elements"
      >
        {PRACTICE_ARRAY.map((val, idx) => (
          <div
            key={idx}
            role="listitem"
            className="array-cell"
            aria-label={`Index ${idx}, value ${val}`}
          >
            <span className="array-cell-index">idx {idx}</span>
            <span className="array-cell-value">{val}</span>
          </div>
        ))}
      </div>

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
    </section>
  );
}
