'use client';

import { useEffect, useState } from 'react';
import { PRACTICE_ARRAY, REFERENCE_REPLAY_STEPS } from '@/lib/conceptCard';

export function BoundaryReplay() {
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const current = REFERENCE_REPLAY_STEPS[stepIdx];
  const totalSteps = REFERENCE_REPLAY_STEPS.length;
  const activeCount = current.high - current.low + 1;

  useEffect(() => {
    if (!isPlaying) return;
    if (stepIdx >= totalSteps - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setStepIdx((s) => Math.min(totalSteps - 1, s + 1));
    }, 1400);
    return () => clearTimeout(timer);
  }, [isPlaying, stepIdx, totalSteps]);

  return (
    <section
      className="card card-accent-top"
      aria-labelledby="boundary-replay-heading"
    >
      <div className="practice-header" style={{ marginBottom: '0.5rem' }}>
        <h2 id="boundary-replay-heading" className="section-heading">
          Boundary Replay
        </h2>
        <div className="status-pills">
          <span className="status-pill">
            Active range: {activeCount} {activeCount === 1 ? 'element' : 'elements'}
          </span>
          <span className="status-pill">
            Inspections so far: {current.inspectionsSoFar}
          </span>
        </div>
      </div>
      <p className="helper-hint" style={{ margin: '0 0 0.6rem' }}>
        Step manually or auto-play how <code>low</code>, <code>high</code>, and{' '}
        <code>mid</code> narrow the search range after the run has ended.
      </p>

      <div
        className="replay-controls"
        role="group"
        aria-label="Boundary Replay step controls"
      >
        <button
          type="button"
          className="btn btn-primary replay-step-btn"
          onClick={() => {
            if (!isPlaying && stepIdx >= totalSteps - 1) {
              setStepIdx(0);
            }
            setIsPlaying((p) => !p);
          }}
        >
          {isPlaying ? 'Pause' : 'Auto-Play'}
        </button>
        <button
          type="button"
          className="btn btn-secondary replay-step-btn"
          onClick={() => {
            setIsPlaying(false);
            setStepIdx(0);
          }}
          disabled={stepIdx === 0 && !isPlaying}
        >
          Reset
        </button>
        <button
          type="button"
          className="btn btn-secondary replay-step-btn"
          onClick={() => {
            setIsPlaying(false);
            setStepIdx((s) => Math.max(0, s - 1));
          }}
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
            onClick={() => {
              setIsPlaying(false);
              setStepIdx(step.stepIndex);
            }}
          >
            {step.stepIndex === 0 ? 'Start' : `Iter ${step.stepIndex}`}
          </button>
        ))}
        <button
          type="button"
          className="btn btn-secondary replay-step-btn"
          onClick={() => {
            setIsPlaying(false);
            setStepIdx((s) => Math.min(totalSteps - 1, s + 1));
          }}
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
