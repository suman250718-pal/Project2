'use client';

import { useState } from 'react';
import { PRACTICE_ARRAY, REFERENCE_REPLAY_STEPS } from '@/lib/conceptCard';

export function BoundaryReplay() {
  const [stepIdx, setStepIdx] = useState(0);
  const current = REFERENCE_REPLAY_STEPS[stepIdx];
  const totalSteps = REFERENCE_REPLAY_STEPS.length;

  return (
    <section
      className="card"
      aria-labelledby="boundary-replay-heading"
    >
      <div className="practice-header" style={{ marginBottom: '0.5rem' }}>
        <h2 id="boundary-replay-heading" className="section-heading">
          Boundary Replay
        </h2>
        <span className="status-pill">
          Inspections so far: {current.inspectionsSoFar}
        </span>
      </div>
      <p className="helper-hint" style={{ margin: '0 0 0.6rem' }}>
        Step through how <code>low</code>, <code>high</code>, and <code>mid</code>{' '}
        narrow the search range after the run has ended.
      </p>

      <div
        className="replay-controls"
        role="group"
        aria-label="Boundary Replay step controls"
      >
        <button
          type="button"
          className="btn btn-secondary replay-step-btn"
          onClick={() => setStepIdx(0)}
          disabled={stepIdx === 0}
        >
          Reset
        </button>
        <button
          type="button"
          className="btn btn-secondary replay-step-btn"
          onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
          disabled={stepIdx === 0}
        >
          Previous
        </button>
        {REFERENCE_REPLAY_STEPS.map((step) => (
          <button
            key={step.stepIndex}
            type="button"
            className="btn btn-secondary replay-step-btn"
            aria-pressed={stepIdx === step.stepIndex}
            onClick={() => setStepIdx(step.stepIndex)}
          >
            {step.stepIndex === 0 ? 'Start' : `Iter ${step.stepIndex}`}
          </button>
        ))}
        <button
          type="button"
          className="btn btn-secondary replay-step-btn"
          onClick={() => setStepIdx((s) => Math.min(totalSteps - 1, s + 1))}
          disabled={stepIdx === totalSteps - 1}
        >
          Next
        </button>
      </div>

      <div
        className="array-row"
        role="list"
        aria-label="Boundary Replay array state"
      >
        {PRACTICE_ARRAY.map((val, idx) => {
          const inRange = idx >= current.low && idx <= current.high;
          const isMid = current.mid === idx;
          const isFound = isMid && current.found;

          const cellClasses = ['array-cell'];
          if (!inRange) cellClasses.push('array-cell--eliminated');
          else if (isFound) cellClasses.push('array-cell--found');
          else if (isMid) cellClasses.push('array-cell--mid');
          else cellClasses.push('array-cell--active');

          const pointerDesc = [
            idx === current.low ? 'low' : '',
            idx === current.mid ? 'mid' : '',
            idx === current.high ? 'high' : '',
          ]
            .filter(Boolean)
            .join(', ');

          return (
            <div
              key={idx}
              role="listitem"
              className={cellClasses.join(' ')}
              aria-label={`Index ${idx}, value ${val}, ${
                inRange ? 'in active range' : 'eliminated'
              }${pointerDesc ? `, pointers: ${pointerDesc}` : ''}`}
            >
              <span className="array-cell-index">idx {idx}</span>
              <span className="array-cell-value">{val}</span>
              <div className="pointer-tags">
                {idx === current.low && (
                  <span className="pointer-tag pointer-tag--low">low</span>
                )}
                {idx === current.mid && (
                  <span className="pointer-tag pointer-tag--mid">mid</span>
                )}
                {idx === current.high && (
                  <span className="pointer-tag pointer-tag--high">high</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="replay-caption" aria-live="polite">
        <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
          {current.title} — low = {current.low}, high = {current.high}
          {current.mid !== null ? `, mid = ${current.mid} (value ${current.midValue})` : ''}
        </div>
        <div>{current.decision}</div>
      </div>
    </section>
  );
}
