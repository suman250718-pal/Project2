'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MemoryArchitectureView } from '@/components/MemoryArchitectureView';
import { traceCustomCode } from '@/lib/customCodeTracer';
import type { VisualizerAlgorithmId } from '@/lib/types';
import {
  buildVisualizerProgram,
  createInitialSandboxState,
  getSandboxMemorySnapshot,
  sandboxAllocHeapObject,
  sandboxAllocStringLiteral,
  sandboxNullifyRef,
  sandboxPopFrame,
  sandboxPushFrame,
  sandboxRunGc,
} from '@/lib/visualizerEngine';

const ALGORITHMS: ReadonlyArray<{ id: VisualizerAlgorithmId; label: string }> = [
  { id: 'memory_scp', label: 'Heap, Stack & SCP' },
  { id: 'recursion_stack', label: 'Recursion Stack Frames' },
  { id: 'binary_search', label: 'Binary Search' },
  { id: 'two_sum', label: 'Two Sum (HashMap)' },
  { id: 'valid_parentheses', label: 'Valid Parentheses' },
];

const CUSTOM_STARTERS: ReadonlyArray<{ label: string; code: string }> = [
  {
    label: 'Custom Java / SCP + GC',
    code: [
      'static int count = 0;',
      'void main() {',
      '  String a = "dev";',
      '  String b = "dev";',
      '  String c = new String("dev");',
      '  int[] nums = [10, 20, 30];',
      '  c = c.intern();',
      '  nums = null;',
      '  System.gc();',
      '}',
    ].join('\n'),
  },
  {
    label: 'Custom Python Loop + List',
    code: [
      'def sum_list():',
      '  nums = [4, 8, 15, 16]',
      '  total = 0',
      '  for i in range(4):',
      '    total += 5',
      '  label = "done"',
      '  print(total)',
      '  return total',
    ].join('\n'),
  },
  {
    label: 'Custom JS Variables',
    code: [
      'function traceDemo() {',
      '  let low = 0;',
      '  let high = 8;',
      '  let mid = Math.floor((low + high) / 2);',
      '  let arr = [3, 8, 12, 17, 23];',
      '  let msg = "hello";',
      '  console.log(mid);',
      '  return mid;',
      '}',
    ].join('\n'),
  },
];

export function CodeVisualizer() {
  const [visMode, setVisMode] = useState<'guided' | 'sandbox'>('guided');
  const [algoId, setAlgoId] = useState<VisualizerAlgorithmId>('memory_scp');
  const [isCustomEdited, setIsCustomEdited] = useState(false);
  const [editorTab, setEditorTab] = useState<'split' | 'edit' | 'trace'>('split');
  const [fontSize, setFontSize] = useState(14);
  const [wrapLines, setWrapLines] = useState(false);

  const [arrayInput, setArrayInput] = useState('3, 8, 12, 17, 23, 31, 38, 42, 56');
  const [targetInput, setTargetInput] = useState('31');
  const [bracketInput, setBracketInput] = useState('{[()]}');
  const [literalInput, setLiteralInput] = useState('algo');
  const [depthInput, setDepthInput] = useState('4');

  const presetProgram = useMemo(
    () =>
      buildVisualizerProgram(algoId, {
        arrayInput,
        targetInput,
        bracketInput,
        literalInput,
        depthInput,
      }),
    [algoId, arrayInput, targetInput, bracketInput, literalInput, depthInput]
  );

  const [codeText, setCodeText] = useState(() =>
    presetProgram.codeLines.join('\n')
  );
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(1150);
  const [breakpoints, setBreakpoints] = useState<number[]>([]);

  // Interactive Memory Sandbox state
  const [sandbox, setSandbox] = useState(() => createInitialSandboxState());
  const [sbVarName, setSbVarName] = useState('s1');
  const [sbValue, setSbValue] = useState('hello');
  const [sbFrameName, setSbFrameName] = useState('compute');

  // Keep preset code synchronized when user has NOT manually edited
  useEffect(() => {
    if (!isCustomEdited) {
      setCodeText(presetProgram.codeLines.join('\n'));
    }
  }, [presetProgram, isCustomEdited]);

  const program = useMemo(() => {
    if (isCustomEdited) {
      return traceCustomCode(codeText);
    }
    return presetProgram;
  }, [isCustomEdited, codeText, presetProgram]);

  const clampedStep = Math.min(stepIdx, Math.max(0, program.steps.length - 1));
  const currentStep = program.steps[clampedStep];
  const sandboxMemory = useMemo(
    () => getSandboxMemorySnapshot(sandbox),
    [sandbox]
  );

  useEffect(() => {
    setStepIdx(0);
    setIsPlaying(false);
    setBreakpoints([]);
  }, [algoId, arrayInput, targetInput, bracketInput, literalInput, depthInput]);

  useEffect(() => {
    if (!isPlaying) return;
    if (clampedStep >= program.steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      const nextIndex = Math.min(program.steps.length - 1, clampedStep + 1);
      setStepIdx(nextIndex);
      const nextActiveLine = program.steps[nextIndex].activeLine;
      if (breakpoints.includes(nextActiveLine)) {
        setIsPlaying(false);
      }
    }, speedMs);
    return () => clearTimeout(timer);
  }, [isPlaying, clampedStep, program.steps, speedMs, breakpoints]);

  function selectAlgorithm(nextId: VisualizerAlgorithmId) {
    setIsCustomEdited(false);
    setAlgoId(nextId);
    if (nextId === 'binary_search') {
      setArrayInput('3, 8, 12, 17, 23, 31, 38, 42, 56');
      setTargetInput('31');
    } else if (nextId === 'two_sum') {
      setArrayInput('2, 7, 11, 15');
      setTargetInput('9');
    }
  }

  function handleCodeChange(nextCode: string) {
    setIsCustomEdited(true);
    setCodeText(nextCode);
    setIsPlaying(false);
    setStepIdx(0);
  }

  function handleEditorKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${codeText.slice(0, start)}  ${codeText.slice(end)}`;
      handleCodeChange(updated);
      requestAnimationFrame(() => {
        if (editorRef.current) {
          editorRef.current.selectionStart = start + 2;
          editorRef.current.selectionEnd = start + 2;
        }
      });
    }
  }

  function toggleBreakpoint(lineIdx: number) {
    setBreakpoints((prev) =>
      prev.includes(lineIdx)
        ? prev.filter((l) => l !== lineIdx)
        : [...prev, lineIdx]
    );
  }

  const editorLineCount = Math.max(1, codeText.split('\n').length);

  return (
    <div className="workspace-grid">
      <section
        className="card card-accent-top panel-visualizer"
        aria-labelledby="code-visualizer-heading"
      >
        <div className="practice-header">
          <div className="practice-title-group">
            <h2 id="code-visualizer-heading" className="section-heading">
              Interactive Code &amp; Memory Visualizer
            </h2>
            <span className="target-pill">
              {visMode === 'guided' ? program.name : 'Live Memory Sandbox'}
            </span>
          </div>

          <div className="nav-tabs" role="tablist" aria-label="Visualizer mode">
            <button
              type="button"
              role="tab"
              className="nav-tab"
              aria-selected={visMode === 'guided'}
              onClick={() => setVisMode('guided')}
            >
              Editable Code &amp; Trace
            </button>
            <button
              type="button"
              role="tab"
              className="nav-tab"
              aria-selected={visMode === 'sandbox'}
              onClick={() => setVisMode('sandbox')}
            >
              Interactive Memory Sandbox
            </button>
          </div>
        </div>

        {visMode === 'guided' ? (
          <>
            <p className="brand-subtitle" style={{ marginBottom: '0.75rem' }}>
              Edit or paste <strong>any code</strong> (JavaScript, Python, Java, C++, or pseudocode) right in the editor below, or load a preset trace. Click any line in the trace view to toggle a breakpoint.
            </p>

            <div
              className="example-chips"
              role="group"
              aria-label="Preset traces"
            >
              {ALGORITHMS.map((alg) => (
                <button
                  key={alg.id}
                  type="button"
                  className={`example-chip ${
                    !isCustomEdited && algoId === alg.id
                      ? 'example-chip--selected'
                      : ''
                  }`}
                  aria-pressed={!isCustomEdited && algoId === alg.id}
                  onClick={() => selectAlgorithm(alg.id)}
                >
                  {alg.label}
                </button>
              ))}
              {CUSTOM_STARTERS.map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  className="example-chip"
                  onClick={() => {
                    handleCodeChange(starter.code);
                    setEditorTab('split');
                  }}
                >
                  {starter.label}
                </button>
              ))}
            </div>

            {!isCustomEdited && (
              <div className="visualizer-inputs">
                {algoId === 'memory_scp' && (
                  <div>
                    <label htmlFor="vis-literal" className="composer-label">
                      String literal in SCP
                    </label>
                    <input
                      id="vis-literal"
                      type="text"
                      className="composer-input"
                      value={literalInput}
                      onChange={(e) => setLiteralInput(e.target.value.slice(0, 16))}
                      placeholder="algo"
                    />
                  </div>
                )}

                {algoId === 'recursion_stack' && (
                  <div>
                    <label htmlFor="vis-depth" className="composer-label">
                      Recursion n (1 to 5)
                    </label>
                    <input
                      id="vis-depth"
                      type="number"
                      min={1}
                      max={5}
                      className="composer-input"
                      value={depthInput}
                      onChange={(e) => setDepthInput(e.target.value)}
                    />
                  </div>
                )}

                {algoId === 'valid_parentheses' && (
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
                )}

                {(algoId === 'binary_search' || algoId === 'two_sum') && (
                  <>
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
                      />
                    </div>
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
                  </>
                )}
              </div>
            )}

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

              <div className="example-chips" style={{ margin: 0 }}>
                {[
                  { label: '0.5x', ms: 1800 },
                  { label: '1x', ms: 1150 },
                  { label: '2x', ms: 550 },
                ].map((sp) => (
                  <button
                    key={sp.label}
                    type="button"
                    className={`example-chip ${
                      speedMs === sp.ms ? 'example-chip--selected' : ''
                    }`}
                    style={{ minHeight: '34px' }}
                    onClick={() => setSpeedMs(sp.ms)}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>

              <span className="status-pill">
                Step {clampedStep + 1} / {program.steps.length}
              </span>
            </div>

            <div className="scrubber-row">
              <label htmlFor="vis-scrubber" className="helper-hint">
                Timeline Scrubber:
              </label>
              <input
                id="vis-scrubber"
                type="range"
                min={0}
                max={Math.max(0, program.steps.length - 1)}
                value={clampedStep}
                className="scrubber-slider"
                aria-label="Scrub through execution steps"
                onChange={(e) => {
                  setIsPlaying(false);
                  setStepIdx(Number(e.target.value));
                }}
              />
            </div>

            {/* Code Area View Mode + Comfortable Editor */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '0.65rem',
              }}
            >
              <div className="nav-tabs" role="tablist" aria-label="Code panel view">
                <button
                  type="button"
                  role="tab"
                  className="nav-tab"
                  aria-selected={editorTab === 'split'}
                  onClick={() => setEditorTab('split')}
                >
                  Split (Edit + Trace)
                </button>
                <button
                  type="button"
                  role="tab"
                  className="nav-tab"
                  aria-selected={editorTab === 'edit'}
                  onClick={() => setEditorTab('edit')}
                >
                  Full Code Editor
                </button>
                <button
                  type="button"
                  role="tab"
                  className="nav-tab"
                  aria-selected={editorTab === 'trace'}
                  onClick={() => setEditorTab('trace')}
                >
                  Breakpoints &amp; Trace
                </button>
              </div>
              {isCustomEdited && (
                <span className="status-pill">
                  Custom Code Mode Active (auto-tracing {editorLineCount} lines)
                </span>
              )}
            </div>

            <div
              className="visualizer-split"
              style={{
                gridTemplateColumns:
                  editorTab === 'split' ? undefined : '1fr',
              }}
            >
              {(editorTab === 'split' || editorTab === 'edit') && (
                <div className="code-editor-wrapper">
                  <div className="code-editor-toolbar">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <strong>Code Editor</strong>
                      <span style={{ opacity: 0.75 }}>
                        ({editorLineCount} lines • Tab = 2 spaces)
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      <button
                        type="button"
                        className="code-toolbar-btn"
                        aria-label="Decrease editor font size"
                        onClick={() => setFontSize((f) => Math.max(12, f - 1))}
                      >
                        A-
                      </button>
                      <button
                        type="button"
                        className="code-toolbar-btn"
                        aria-label="Increase editor font size"
                        onClick={() => setFontSize((f) => Math.min(18, f + 1))}
                      >
                        A+
                      </button>
                      <button
                        type="button"
                        className="code-toolbar-btn"
                        onClick={() => setWrapLines((w) => !w)}
                      >
                        {wrapLines ? 'No Wrap' : 'Wrap'}
                      </button>
                      <button
                        type="button"
                        className="code-toolbar-btn"
                        onClick={() =>
                          handleCodeChange(
                            '// Type or paste any JS, Python, Java, or C++ code here\nlet x = 10;\nlet msg = "hello";\nlet arr = [1, 2, 3];'
                          )
                        }
                      >
                        Blank Template
                      </button>
                    </div>
                  </div>
                  <div className="code-editor-body">
                    <div
                      className="code-editor-gutter"
                      style={{ fontSize: `${fontSize}px` }}
                      aria-hidden="true"
                    >
                      {Array.from({ length: editorLineCount }, (_, idx) => (
                        <div key={idx}>{idx + 1}</div>
                      ))}
                    </div>
                    <textarea
                      ref={editorRef}
                      className={`code-editor-textarea ${
                        wrapLines
                          ? 'code-editor-textarea--wrap'
                          : 'code-editor-textarea--nowrap'
                      }`}
                      style={{ fontSize: `${fontSize}px` }}
                      aria-label="Editable code area"
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                      value={codeText}
                      onChange={(e) => handleCodeChange(e.target.value)}
                      onKeyDown={handleEditorKeyDown}
                    />
                  </div>
                </div>
              )}

              {(editorTab === 'split' || editorTab === 'trace') && (
                <div>
                  <div
                    className="code-panel"
                    aria-label="Interactive code trace lines (click to toggle breakpoints)"
                    style={{ fontSize: `${Math.max(12, fontSize - 1)}px` }}
                  >
                    <div
                      style={{
                        fontSize: '0.72rem',
                        opacity: 0.75,
                        padding: '0 0.6rem 0.35rem',
                      }}
                    >
                      Execution View — tap any line to set breakpoint ({breakpoints.length} active)
                    </div>
                    {program.codeLines.map((line, lineIdx) => {
                      const hasBp = breakpoints.includes(lineIdx);
                      return (
                        <div
                          key={lineIdx}
                          role="button"
                          tabIndex={0}
                          className={`code-line code-line--clickable ${
                            currentStep.activeLine === lineIdx
                              ? 'code-line--active'
                              : ''
                          }`}
                          onClick={() => toggleBreakpoint(lineIdx)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleBreakpoint(lineIdx);
                            }
                          }}
                        >
                          <span
                            className={`breakpoint-dot ${
                              hasBp ? 'breakpoint-dot--set' : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span className="code-line-num">{lineIdx + 1}</span>
                          <span>{line}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div style={{ marginTop: '0.9rem' }}>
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

              <div
                className="array-row--auto"
                role="list"
                aria-label="Visualized data elements"
              >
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
            </div>

            <MemoryArchitectureView memory={currentStep.memory} />
          </>
        ) : (
          /* Interactive Live Memory Sandbox */
          <div>
            <p className="brand-subtitle" style={{ marginBottom: '0.75rem' }}>
              Experiment hands-on with memory allocation! Push or pop Stack frames, allocate pooled String literals in SCP vs new Heap objects, set references to null, and trigger Garbage Collection.
            </p>

            <div className="sandbox-controls-grid">
              <div className="sandbox-action-card">
                <strong style={{ fontSize: '0.86rem' }}>
                  1. Stack Area (Frames)
                </strong>
                <input
                  type="text"
                  className="composer-input"
                  style={{ minHeight: '36px', fontSize: '0.84rem' }}
                  value={sbFrameName}
                  onChange={(e) => setSbFrameName(e.target.value)}
                  placeholder="Function name (e.g. compute)"
                  aria-label="Function frame name"
                />
                <div className="btn-group">
                  <button
                    type="button"
                    className="btn btn-primary replay-step-btn"
                    onClick={() =>
                      setSandbox((s) => sandboxPushFrame(s, sbFrameName))
                    }
                  >
                    + Push Frame
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary replay-step-btn"
                    onClick={() => setSandbox((s) => sandboxPopFrame(s))}
                  >
                    Pop Frame
                  </button>
                </div>
              </div>

              <div className="sandbox-action-card">
                <strong style={{ fontSize: '0.86rem' }}>
                  2. String Pool (SCP) vs Heap
                </strong>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <input
                    type="text"
                    className="composer-input"
                    style={{ minHeight: '36px', fontSize: '0.84rem' }}
                    value={sbVarName}
                    onChange={(e) => setSbVarName(e.target.value)}
                    placeholder="var"
                    aria-label="Variable name"
                  />
                  <input
                    type="text"
                    className="composer-input"
                    style={{ minHeight: '36px', fontSize: '0.84rem' }}
                    value={sbValue}
                    onChange={(e) => setSbValue(e.target.value)}
                    placeholder="value"
                    aria-label="Value or literal"
                  />
                </div>
                <div className="btn-group">
                  <button
                    type="button"
                    className="btn btn-primary replay-step-btn"
                    onClick={() =>
                      setSandbox((s) =>
                        sandboxAllocStringLiteral(s, sbVarName, sbValue)
                      )
                    }
                  >
                    String Literal (SCP)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary replay-step-btn"
                    onClick={() =>
                      setSandbox((s) =>
                        sandboxAllocHeapObject(
                          s,
                          sbVarName,
                          'String (new)',
                          `"${sbValue || 'hello'}"`,
                          true
                        )
                      )
                    }
                  >
                    new String() (Heap)
                  </button>
                </div>
              </div>

              <div className="sandbox-action-card">
                <strong style={{ fontSize: '0.86rem' }}>
                  3. Heap Objects &amp; GC
                </strong>
                <div className="btn-group">
                  <button
                    type="button"
                    className="btn btn-secondary replay-step-btn"
                    onClick={() =>
                      setSandbox((s) =>
                        sandboxAllocHeapObject(
                          s,
                          sbVarName || 'arr',
                          'int[] Array',
                          `[${sbValue || '1, 2, 3'}]`
                        )
                      )
                    }
                  >
                    + new Array (Heap)
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger replay-step-btn"
                    onClick={() => setSandbox((s) => sandboxRunGc(s))}
                  >
                    Run GC Sweep
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary replay-step-btn"
                    onClick={() => setSandbox(createInitialSandboxState())}
                  >
                    Reset All
                  </button>
                </div>
              </div>
            </div>

            <MemoryArchitectureView
              memory={sandboxMemory}
              onNullifySlot={(varName) =>
                setSandbox((s) => sandboxNullifyRef(s, varName))
              }
            />

            <div className="sandbox-log" aria-live="polite">
              {sandbox.log.map((entry, idx) => (
                <div key={idx}>&gt; {entry}</div>
              ))}
            </div>
          </div>
        )}
      </section>

      {visMode === 'guided' && (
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
                <strong>Space:</strong>{' '}
                {program.fullUnderstanding.spaceComplexity}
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
      )}
    </div>
  );
}
