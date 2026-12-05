'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { InterviewPrepPanel } from '@/components/InterviewPrepPanel';
import { MemoryArchitectureView } from '@/components/MemoryArchitectureView';
import { traceCustomCode } from '@/lib/customCodeTracer';
import { executeJsInBrowserSandbox } from '@/lib/jsSandboxRunner';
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
  { id: 'memory_scp', label: 'Java String & Heap (SCP)' },
  { id: 'recursion_stack', label: 'Recursion Stack Frames' },
  { id: 'binary_search', label: 'Binary Search' },
  { id: 'two_sum', label: 'Two Sum (HashMap)' },
  { id: 'valid_parentheses', label: 'Valid Parentheses' },
];

const CUSTOM_STARTERS: ReadonlyArray<{ label: string; code: string }> = [
  {
    label: 'Java SCP + Concatenation',
    code: [
      'class A {}',
      'public class Main {',
      '  public static void main(String[] args) {',
      '    String s1 = "Hello";',
      '    String s2 = new String("Hello");',
      '    String s3 = s1 + "!";',
      '    System.out.println(s1 == s2);',
      '    System.out.println(s1.equals(s2));',
      '    System.out.println(s1.intern() == s2.intern());',
      '  }',
      '}',
    ].join('\n'),
  },
  {
    label: 'Executable JS Output',
    code: [
      'let nums = [3, 8, 12, 17, 23, 31];',
      'let target = 23;',
      'let msg = "Searching";',
      'let found = nums.indexOf(target);',
      'console.log(msg + " index:", found);',
      'console.log("Squared:", nums.map(n => n * n).join(", "));',
    ].join('\n'),
  },
  {
    label: 'Executable Python Loop',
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
];

function looksLikeExecutableJavaScript(code: string): boolean {
  const hasJsTokens =
    /\b(console\.log|let\s+|const\s+|function\s+|=>|\.map\(|\.filter\(|\.indexOf\()/.test(
      code
    );
  const hasJavaOrPyTokens =
    /\b(public\s+class|public\s+static\s+void\s+main|System\.out\.println|String\s+\w+\s*=|def\s+\w+\s*\(|in\s+range\s*\()/.test(
      code
    );
  return hasJsTokens && !hasJavaOrPyTokens;
}

export function CodeVisualizer() {
  const [visMode, setVisMode] = useState<'guided' | 'sandbox'>('guided');
  const [algoId, setAlgoId] = useState<VisualizerAlgorithmId>('memory_scp');
  const [isCustomEdited, setIsCustomEdited] = useState(false);
  const [fontSize, setFontSize] = useState(14);

  const [arrayInput, setArrayInput] = useState('3, 8, 12, 17, 23, 31, 38, 42, 56');
  const [targetInput, setTargetInput] = useState('31');
  const [bracketInput, setBracketInput] = useState('{[()]}');
  const [literalInput, setLiteralInput] = useState('Hello');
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
  const [jsRuntimeOut, setJsRuntimeOut] = useState<string[] | undefined>(
    undefined
  );
  const [jsRuntimeErr, setJsRuntimeErr] = useState<string | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(1100);
  const [breakpoints, setBreakpoints] = useState<number[]>([]);

  // Interactive Memory Sandbox state
  const [sandbox, setSandbox] = useState(() => createInitialSandboxState());
  const [sbVarName, setSbVarName] = useState('s1');
  const [sbValue, setSbValue] = useState('Hello');
  const [sbFrameName, setSbFrameName] = useState('compute');

  useEffect(() => {
    if (!isCustomEdited) {
      setCodeText(presetProgram.codeLines.join('\n'));
      setJsRuntimeOut(undefined);
      setJsRuntimeErr(null);
    }
  }, [presetProgram, isCustomEdited]);

  // Safely execute pure JavaScript snippets in browser Web Worker to capture real runtime output
  useEffect(() => {
    if (!isCustomEdited) return;
    if (!looksLikeExecutableJavaScript(codeText)) {
      setJsRuntimeOut(undefined);
      setJsRuntimeErr(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void executeJsInBrowserSandbox(codeText).then((res) => {
        if (cancelled) return;
        setJsRuntimeOut(res.output.length > 0 ? res.output : undefined);
        setJsRuntimeErr(res.error ?? null);
      });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [codeText, isCustomEdited]);

  const program = useMemo(() => {
    if (isCustomEdited) {
      return traceCustomCode(codeText, jsRuntimeOut);
    }
    return presetProgram;
  }, [isCustomEdited, codeText, jsRuntimeOut, presetProgram]);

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

  function runToEnd() {
    setIsPlaying(false);
    setStepIdx(Math.max(0, program.steps.length - 1));
  }

  const lines = codeText.split('\n');
  const consoleLines =
    currentStep.consoleOutput && currentStep.consoleOutput.length > 0
      ? currentStep.consoleOutput
      : [];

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
              Code &amp; Memory Animator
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
            <p className="brand-subtitle" style={{ marginBottom: '0.65rem' }}>
              Edit or paste <strong>any Java, JavaScript, or Python code</strong> directly in the editor. Watch live line highlighting, console output, curved pointer arrows, <strong>STACK MEMORY</strong>, <strong>String Constant Pool (SCP)</strong>, and <strong>General Heap Objects</strong> animate together.
            </p>

            <div className="example-chips" role="group" aria-label="Preset traces">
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
                  onClick={() => handleCodeChange(starter.code)}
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
                      placeholder="Hello"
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
                      Brackets string
                    </label>
                    <input
                      id="vis-brackets"
                      type="text"
                      className="composer-input"
                      value={bracketInput}
                      onChange={(e) => setBracketInput(e.target.value)}
                    />
                  </div>
                )}

                {(algoId === 'binary_search' || algoId === 'two_sum') && (
                  <>
                    <div>
                      <label htmlFor="vis-array" className="composer-label">
                        Numbers (comma-separated)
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
              aria-label="Visualizer playback controls"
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
                onClick={runToEnd}
              >
                Run All &amp; Output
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
                  { label: '1x', ms: 1100 },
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
                Timeline:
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

            {/* 3-Column Screenshot-Style Stage: Left = Editable Code + Explanation + Console; Right = Stack + Heap/SCP */}
            <div className="visualizer-stage-grid">
              <div className="code-stage-left">
                <div className="code-ide-box">
                  <div className="code-editor-toolbar">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <strong>Editable Code</strong>
                      <span style={{ opacity: 0.75 }}>
                        (tap line # for breakpoint)
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <button
                        type="button"
                        className="code-toolbar-btn"
                        aria-label="Decrease code font size"
                        onClick={() => setFontSize((f) => Math.max(12, f - 1))}
                      >
                        A-
                      </button>
                      <button
                        type="button"
                        className="code-toolbar-btn"
                        aria-label="Increase code font size"
                        onClick={() => setFontSize((f) => Math.min(18, f + 1))}
                      >
                        A+
                      </button>
                      <button
                        type="button"
                        className="code-toolbar-btn"
                        onClick={() =>
                          handleCodeChange(
                            'let a = 10;\nlet b = 25;\nlet label = "sum";\nconsole.log(label, a + b);'
                          )
                        }
                      >
                        Clear / JS
                      </button>
                    </div>
                  </div>

                  <div className="code-ide-scroll">
                    <div
                      className="code-ide-gutter"
                      style={{ fontSize: `${fontSize}px` }}
                    >
                      {lines.map((_, lineIdx) => {
                        const isActive = currentStep.activeLine === lineIdx;
                        const hasBp = breakpoints.includes(lineIdx);
                        return (
                          <div
                            key={lineIdx}
                            className={`code-ide-gutter-row ${
                              isActive ? 'code-ide-gutter-row--active' : ''
                            }`}
                            title="Click to toggle breakpoint"
                            onClick={() => toggleBreakpoint(lineIdx)}
                          >
                            <span
                              className={`breakpoint-dot ${
                                hasBp ? 'breakpoint-dot--set' : ''
                              }`}
                            />
                            <span>{lineIdx + 1}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="code-ide-editor-layer">
                      <div
                        className="code-ide-highlight-layer"
                        style={{ fontSize: `${fontSize}px` }}
                        aria-hidden="true"
                      >
                        {lines.map((line, lineIdx) => (
                          <div
                            key={lineIdx}
                            className={`code-ide-highlight-line ${
                              currentStep.activeLine === lineIdx
                                ? 'code-ide-highlight-line--active'
                                : ''
                            }`}
                          >
                            {line || ' '}
                          </div>
                        ))}
                      </div>

                      <textarea
                        ref={editorRef}
                        className="code-ide-textarea"
                        style={{
                          fontSize: `${fontSize}px`,
                          height: `${Math.max(270, lines.length * fontSize * 1.65 + 26)}px`,
                        }}
                        aria-label="Editable executable code area"
                        spellCheck={false}
                        autoCapitalize="off"
                        autoCorrect="off"
                        value={codeText}
                        onChange={(e) => handleCodeChange(e.target.value)}
                        onKeyDown={handleEditorKeyDown}
                      />
                    </div>
                  </div>
                </div>

                {/* Execution Step Explanation */}
                <div className="step-explanation-box" aria-live="polite">
                  <div className="step-explanation-title">
                    Execution Step Explanation
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', marginBottom: '0.2rem' }}>
                    {currentStep.title}
                  </div>
                  <div style={{ fontSize: '0.86rem', color: '#cbd5e1' }}>
                    {currentStep.explanation}
                  </div>
                </div>

                {/* Live Executable Console Output */}
                <div className="console-output-box" aria-live="polite">
                  <div className="console-output-title">
                    <span>Console Output (Executable Result)</span>
                    <span>
                      {consoleLines.length} line(s)
                    </span>
                  </div>
                  {jsRuntimeErr ? (
                    <div style={{ color: '#fda4af' }}>Error: {jsRuntimeErr}</div>
                  ) : consoleLines.length === 0 ? (
                    <div style={{ opacity: 0.7 }}>
                      (No output printed yet at this step — step forward or click &ldquo;Run All &amp; Output&rdquo;)
                    </div>
                  ) : (
                    consoleLines.map((out, idx) => (
                      <div key={idx} className="console-output-line">
                        &gt; {out}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right Columns: STACK MEMORY + HEAP MEMORY (SCP + General Heap Objects) + Curved Arrows */}
              <MemoryArchitectureView memory={currentStep.memory} />
            </div>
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
                  placeholder="Function name"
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
                          'new String(...)',
                          `"${sbValue || 'Hello'}"`,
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
                          'Array Object',
                          `[${sbValue || '1, 2, 3'}]`
                        )
                      )
                    }
                  >
                    + new Object (Heap)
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

      {visMode === 'guided' && (
        <InterviewPrepPanel
          contextQuery={isCustomEdited ? codeText : algoId}
          contextLabel={program.name}
        />
      )}
    </div>
  );
}
