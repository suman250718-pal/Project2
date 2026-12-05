'use client';

import { useEffect, useMemo, useState } from 'react';
import type { VisualizerAlgorithmId } from '@/lib/types';
import { buildVisualizerProgram } from '@/lib/visualizerEngine';

const ALGORITHMS: ReadonlyArray<{ id: VisualizerAlgorithmId; label: string }> = [
  { id: 'binary_search', label: 'Binary Search' },
  { id: 'two_sum', label: 'Two Sum (Hash Map)' },
  { id: 'valid_parentheses', label: 'Valid Parentheses (Stack)' },
  { id: 'bubble_sort', label: 'Bubble Sort' },
];

export function CodeVisualizer() {
  const [algoId, setAlgoId] = useState<VisualizerAlgorithmId>('binary_search');
  const [arrayInput, setArrayInput] = useState('3, 8, 12, 17, 23, 31, 38, 42, 56');
  const [targetInput, setTargetInput] = useState('31');
  const [bracketInput, setBracketInput] = useState('{[()]}');
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(1100);

  const program = useMemo(
    () =>
      buildVisualizerProgram(algoId, {
        arrayInput,
        targetInput,
        bracketInput,
      }),
    [algoId, arrayInput, targetInput, bracketInput]
  );

  const clampedStep = Math.min(stepIdx, program.steps.length - 1);
  const currentStep = program.steps[clampedStep];

  useEffect(() => {
    setStepIdx(0);
    setIsPlaying(false);
  }, [algoId, arrayInput, targetInput, bracketInput]);

  useEffect(() => {
    if (!isPlaying) return;
    if (clampedStep >= program.steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setStepIdx((s) => Math.min(program.steps.length - 1, s + 1));
    }, speedMs);
    return () => clearTimeout(timer);
  }, [isPlaying, clampedStep, program.steps.length, speedMs]);

  function selectAlgorithm(nextId: VisualizerAlgorithmId) {
    setAlgoId(nextId);
    if (nextId === 'binary_search') {
      setArrayInput('3, 8, 12, 17, 23, 31, 38, 42, 56');
      setTargetInput('31');
    } else if (nextId === 'two_sum') {
      setArrayInput('2, 7, 11, 15');
      setTargetInput('9');
    } else if (nextId === 'bubble_sort') {
      setArrayInput('19, 5, 14, 2, 11');
    }
  }

  return (
    <div className="workspace-grid">
      <section
        className="card card-accent-top panel-visualizer"
        aria-labelledby="code-visualizer-heading"
      >
        <div className="practice-header">
          <div className="practice-title-group">
            <h2 id="code-visualizer-heading" className="section-heading">
              Interactive Code Visualizer
            </h2>
            <span className="target-pill">{program.name}</span>
          </div>
          <span className="status-pill">
            Step {clampedStep + 1} of {program.steps.length}
          </span>
        </div>

        <p className="brand-subtitle" style={{ marginBottom: '0.75rem' }}>
          {program.subtitle} — watch each line of code execute alongside live variables and data states.
        </p>

        <div
          className="example-chips"
          role="group"
          aria-label="Choose algorithm to visualize"
        >
          {ALGORITHMS.map((alg) => (
            <button
              key={alg.id}
              type="button"
              className={`example-chip ${
                algoId === alg.id ? 'example-chip--selected' : ''
              }`}
              aria-pressed={algoId === alg.id}
              onClick={() => selectAlgorithm(alg.id)}
            >
              {alg.label}
            </button>
          ))}
        </div>

        <div className="visualizer-inputs">
          {algoId === 'valid_parentheses' ? (
            <div>
              <label htmlFor="vis-brackets" className="composer-label">
                Brackets string (max 12 chars)
              </label>
              <input
                id="vis-brackets"
                type="text"
                className="composer-input"
                value={bracketInput}
                onChange={(e) => setBracketInput(e.target.value)}
                placeholder="{[()]}"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="vis-array" className="composer-label">
                Numbers (comma-separated, up to 10)
              </label>
              <input
                id="vis-array"
                type="text"
                className="composer-input"
                value={arrayInput}
                onChange={(e) => setArrayInput(e.target.value)}
                placeholder="3, 8, 12, 17, 23, 31"
              />
            </div>
          )}

          {(algoId === 'binary_search' || algoId === 'two_sum') && (
            <div>
              <label htmlFor="vis-target" className="composer-label">
                Target value
              </label>
              <input
                id="vis-target"
                type="number"
                className="composer-input"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
              />
            </div>
          )}

          <div>
            <label htmlFor="vis-speed" className="composer-label">
              Playback Speed
            </label>
            <div className="example-chips" style={{ margin: '0.25rem 0 0' }}>
              {[
                { label: '0.7x', ms: 1600 },
                { label: '1x', ms: 1100 },
                { label: '2x', ms: 550 },
              ].map((sp) => (
                <button
                  key={sp.label}
                  type="button"
                  className={`example-chip ${
                    speedMs === sp.ms ? 'example-chip--selected' : ''
                  }`}
                  onClick={() => setSpeedMs(sp.ms)}
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          className="replay-controls"
          role="group"
          aria-label="Code visualizer playback controls"
        >
          <button
            type="button"
            className="btn btn-primary replay-step-btn"
            onClick={() => {
              if (!isPlaying && clampedStep >= program.steps.length - 1) {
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
            disabled={clampedStep === 0 && !isPlaying}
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
            disabled={clampedStep === 0}
          >
            Step Back
          </button>
          <button
            type="button"
            className="btn btn-secondary replay-step-btn"
            onClick={() => {
              setIsPlaying(false);
              setStepIdx((s) => Math.min(program.steps.length - 1, s + 1));
            }}
            disabled={clampedStep >= program.steps.length - 1}
          >
            Step Next
          </button>
        </div>

        <div className="visualizer-split">
          <div className="code-panel" aria-label="Highlighted source code">
            {program.codeLines.map((line, lineIdx) => (
              <div
                key={lineIdx}
                className={`code-line ${
                  currentStep.activeLine === lineIdx ? 'code-line--active' : ''
                }`}
              >
                <span className="code-line-num">{lineIdx + 1}</span>
                <span>{line}</span>
              </div>
            ))}
          </div>

          <div>
            <div className="replay-caption" aria-live="polite">
              <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
                {currentStep.title}
              </div>
              <div>{currentStep.explanation}</div>
            </div>

            <div className="var-pills" aria-label="Live variables">
              {Object.entries(currentStep.variables).map(([k, v]) => (
                <span key={k} className="var-pill">
                  {k} = {v}
                </span>
              ))}
            </div>

            <div className="array-row--auto" role="list" aria-label="Visualized data elements">
              {currentStep.items.map((item, idx) => {
                const stateClass =
                  item.state === 'found'
                    ? 'array-cell--found'
                    : item.state === 'highlight'
                      ? 'array-cell--highlight'
                      : item.state === 'active'
                        ? 'array-cell--active'
                        : item.state === 'eliminated'
                          ? 'array-cell--eliminated'
                          : '';
                return (
                  <div
                    key={idx}
                    role="listitem"
                    className={`array-cell ${stateClass}`}
                  >
                    <span className="array-cell-index">{item.label}</span>
                    <span className="array-cell-value">{item.value}</span>
                  </div>
                );
              })}
            </div>

            {currentStep.auxItems && (
              <div style={{ marginTop: '0.5rem' }}>
                <div className="helper-hint" style={{ marginBottom: '0.3rem' }}>
                  Auxiliary Structure ({algoId === 'two_sum' ? 'Hash Map' : 'Stack'}):
                </div>
                <div className="var-pills">
                  {currentStep.auxItems.length === 0 ? (
                    <span className="status-pill">(empty)</span>
                  ) : (
                    currentStep.auxItems.map((aux) => (
                      <span key={aux.key} className="status-pill">
                        {aux.key}: {aux.value}
                      </span>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section
        className="card card-accent-top panel-visualizer"
        aria-labelledby="full-understanding-heading"
      >
        <h2 id="full-understanding-heading" className="section-heading">
          Full Understanding Breakdown — {program.name}
        </h2>
        <div className="understanding-grid">
          <article className="understanding-tile">
            <h4>Why It Works</h4>
            <p>{program.fullUnderstanding.whyItWorks}</p>
          </article>
          <article className="understanding-tile">
            <h4>Time &amp; Space Complexity</h4>
            <p>
              <strong>Time:</strong> {program.fullUnderstanding.timeComplexity}
              <br />
              <strong>Space:</strong> {program.fullUnderstanding.spaceComplexity}
            </p>
          </article>
          <article className="understanding-tile">
            <h4>Edge Cases to Verify</h4>
            <ul>
              {program.fullUnderstanding.edgeCases.map((ec) => (
                <li key={ec}>{ec}</li>
              ))}
            </ul>
          </article>
          <article className="understanding-tile">
            <h4>Common Pitfalls</h4>
            <ul>
              {program.fullUnderstanding.pitfalls.map((pit) => (
                <li key={pit}>{pit}</li>
              ))}
            </ul>
          </article>
        </div>
      </section>
    </div>
  );
}
