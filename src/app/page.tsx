'use client';

import { useEffect, useState } from 'react';
import { BoundaryReplay } from '@/components/BoundaryReplay';
import { CodeVisualizer } from '@/components/CodeVisualizer';
import { FeatureAssistantBot } from '@/components/FeatureAssistantBot';
import { GeneralProblemPanel } from '@/components/GeneralProblemPanel';
import { InterviewPrepPanel } from '@/components/InterviewPrepPanel';
import { LearningReviews } from '@/components/LearningReviews';
import { PracticeStrip } from '@/components/PracticeStrip';
import { SidebarDashboard } from '@/components/SidebarDashboard';
import { ThemeIconButton } from '@/components/ThemeIconButton';
import { MAX_TURNS, WORKED_SOLUTION_SUMMARY } from '@/lib/conceptCard';
import {
  buildAnonymousRecordFromRun,
  clearReviewHistory,
  loadReviewHistory,
  saveAnonymousRun,
} from '@/lib/reviewStorage';
import { createInitialRunState } from '@/lib/tutorStateMachine';
import type {
  AccentColor,
  AnonymousRunRecord,
  AssistantActionTarget,
  CustomColorSettings,
  RunState,
  ThemeMode,
  TutorAction,
  TutorApiRequest,
  TutorApiResponse,
  TutorMode,
  UnderstandingLabel,
} from '@/lib/types';

const THEME_STORAGE_KEY = 'ai_learning_companion_theme_v1';
const ACCENT_STORAGE_KEY = 'ai_learning_companion_accent_v1';
const COLORS_STORAGE_KEY = 'ai_learning_companion_colors_v1';

const DEFAULT_COLOR_SETTINGS: CustomColorSettings = {
  bgCombo: 'ocean',
  sidebarBg: '',
  practiceBg: '',
  tutorBg: '',
  visualizerBg: '',
  textColor: '',
  headingColor: '',
  accentColor: '',
};

function applyCustomColorsToRoot(settings: CustomColorSettings) {
  const root = document.documentElement;
  root.setAttribute('data-bg', settings.bgCombo);

  const setOrRemove = (prop: string, val: string) => {
    if (val) root.style.setProperty(prop, val);
    else root.style.removeProperty(prop);
  };

  setOrRemove('--panel-sidebar-bg', settings.sidebarBg);
  setOrRemove('--panel-practice-bg', settings.practiceBg);
  setOrRemove('--panel-tutor-bg', settings.tutorBg);
  setOrRemove('--panel-visualizer-bg', settings.visualizerBg);
  setOrRemove('--text', settings.textColor);
  setOrRemove('--heading-color', settings.headingColor);
}

function formatActionLabel(action?: TutorAction): string {
  switch (action) {
    case 'accept_correct':
      return 'Correct';
    case 'clarify':
      return 'Neutral Clarification';
    case 'hint_1':
      return 'Hint 1';
    case 'hint_2':
      return 'Hint 2';
    case 'redirect':
      return 'Redirect';
    case 'show_solution':
      return 'Worked Solution';
    default:
      return 'Response';
  }
}

function labelBadgeClass(label: UnderstandingLabel): string {
  switch (label) {
    case 'Demonstrated Understanding':
      return 'label-badge label-badge--demonstrated';
    case 'Developing':
      return 'label-badge label-badge--developing';
    case 'Getting Started':
      return 'label-badge label-badge--getting-started';
  }
}

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<'tutor' | 'visualizer' | 'reviews'>(
    'tutor'
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [colorStudioOpen, setColorStudioOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [accent, setAccent] = useState<AccentColor>('indigo');
  const [colorSettings, setColorSettings] = useState<CustomColorSettings>(
    DEFAULT_COLOR_SETTINGS
  );
  const [tutorMode, setTutorMode] = useState<TutorMode>('binary_search');
  const [problemPrompt, setProblemPrompt] = useState('');
  const [runState, setRunState] = useState<RunState>(() =>
    createInitialRunState('binary_search')
  );
  const [inputText, setInputText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [reviewRecords, setReviewRecords] = useState<AnonymousRunRecord[]>([]);
  const [savedRunFlag, setSavedRunFlag] = useState(false);

  useEffect(() => {
    setReviewRecords(loadReviewHistory());
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === 'black' || savedTheme === 'light') {
        setTheme(savedTheme);
        document.documentElement.setAttribute('data-theme', savedTheme);
      }
      const savedAccent = window.localStorage.getItem(ACCENT_STORAGE_KEY);
      if (
        savedAccent === 'indigo' ||
        savedAccent === 'emerald' ||
        savedAccent === 'violet' ||
        savedAccent === 'sunset' ||
        savedAccent === 'cyan'
      ) {
        setAccent(savedAccent);
        document.documentElement.setAttribute('data-accent', savedAccent);
      }
      const savedColorsRaw = window.localStorage.getItem(COLORS_STORAGE_KEY);
      if (savedColorsRaw) {
        const parsed = JSON.parse(savedColorsRaw) as Partial<CustomColorSettings>;
        const merged = { ...DEFAULT_COLOR_SETTINGS, ...parsed };
        setColorSettings(merged);
        applyCustomColorsToRoot(merged);
      } else {
        applyCustomColorsToRoot(DEFAULT_COLOR_SETTINGS);
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  useEffect(() => {
    if (runState.status === 'completed' && !savedRunFlag) {
      const record = buildAnonymousRecordFromRun(runState);
      if (record) {
        const updated = saveAnonymousRun(record);
        setReviewRecords(updated);
        setSavedRunFlag(true);
      }
    }
  }, [runState, savedRunFlag]);

  function toggleTheme() {
    const nextTheme: ThemeMode = theme === 'light' ? 'black' : 'light';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage write errors
    }
  }

  function handleSelectAccent(nextAccent: AccentColor) {
    setAccent(nextAccent);
    document.documentElement.setAttribute('data-accent', nextAccent);
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, nextAccent);
    } catch {
      // Ignore storage write errors
    }
  }

  function handleUpdateColorSettings(patch: Partial<CustomColorSettings>) {
    setColorSettings((prev) => {
      const next = { ...prev, ...patch };
      applyCustomColorsToRoot(next);
      try {
        window.localStorage.setItem(COLORS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }

  function handleResetColors() {
    setColorSettings(DEFAULT_COLOR_SETTINGS);
    applyCustomColorsToRoot(DEFAULT_COLOR_SETTINGS);
    try {
      window.localStorage.removeItem(COLORS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function handleModeChange(nextMode: TutorMode) {
    if (nextMode === tutorMode) return;
    setTutorMode(nextMode);
    setRunState(
      createInitialRunState(
        nextMode,
        nextMode === 'general_coding' ? problemPrompt : ''
      )
    );
    setInputText('');
    setErrorMsg(null);
    setFallbackNotice(null);
    setSavedRunFlag(false);
  }

  function handleInsertSnippet(snippet: string) {
    setInputText((prev) => {
      if (!prev.trim()) return snippet.trimStart();
      return `${prev}${prev.endsWith('\n') ? '' : '\n'}${snippet.trimStart()}`;
    });
  }

  function handleAssistantAction(target: AssistantActionTarget) {
    if (target === 'tab:tutor') setActiveTab('tutor');
    else if (target === 'tab:visualizer') setActiveTab('visualizer');
    else if (target === 'tab:reviews') setActiveTab('reviews');
    else if (target === 'mode:binary_search') {
      handleModeChange('binary_search');
      setActiveTab('tutor');
    } else if (target === 'mode:general_coding') {
      handleModeChange('general_coding');
      setActiveTab('tutor');
    } else if (target === 'theme:toggle') {
      toggleTheme();
    } else if (target === 'panel:colors') {
      setColorStudioOpen(true);
      setSidebarOpen(true);
    }
  }

  async function sendTutorRequest(
    requestType: 'submission' | 'show_solution',
    learnerInput: string
  ) {
    if (runState.status === 'completed' || isSubmitting) return;

    if (tutorMode === 'general_coding' && problemPrompt.trim().length === 0) {
      setErrorMsg(
        'Please enter or choose a coding problem above before submitting.'
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const payload: TutorApiRequest = {
      mode: tutorMode,
      problemPrompt:
        tutorMode === 'general_coding' ? problemPrompt.trim() : undefined,
      learnerInput,
      requestType,
      state: {
        turnCount: runState.turnCount,
        hintCount: runState.hintCount,
        clarificationUsed: runState.clarificationUsed,
        status: runState.status,
        messages: runState.messages,
      },
    };

    try {
      const res = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as TutorApiResponse & { error?: string };

      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to process your submission.');
        return;
      }

      setRunState(data.nextState);
      if (data.isFallback) {
        setFallbackNotice(
          data.fallbackReason ||
            'AI provider is temporarily unavailable. Using clearly labelled temporary fallback.'
        );
      }
      if (requestType === 'submission') {
        setInputText('');
      }
    } catch {
      setErrorMsg(
        'Network error reaching the tutoring server. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void sendTutorRequest('submission', inputText);
  }

  function handleStartNewRun() {
    setRunState(
      createInitialRunState(
        tutorMode,
        tutorMode === 'general_coding' ? problemPrompt : ''
      )
    );
    setInputText('');
    setErrorMsg(null);
    setFallbackNotice(null);
    setSavedRunFlag(false);
  }

  function handleClearHistory() {
    clearReviewHistory();
    setReviewRecords([]);
  }

  const isCompleted = runState.status === 'completed';

  return (
    <div className="dashboard-layout">
      <SidebarDashboard
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        tutorMode={tutorMode}
        onSelectMode={handleModeChange}
        runState={runState}
        reviewRecords={reviewRecords}
        theme={theme}
        onToggleTheme={toggleTheme}
        accent={accent}
        onSelectAccent={handleSelectAccent}
        colorSettings={colorSettings}
        onUpdateColorSettings={handleUpdateColorSettings}
        onResetColors={handleResetColors}
        colorStudioOpen={colorStudioOpen}
        onToggleColorStudio={() => setColorStudioOpen((o) => !o)}
        onStartNewRun={handleStartNewRun}
      />

      <div className="main-area">
        <div className="app-shell">
          <header className="app-header">
            <div className="header-left">
              <button
                type="button"
                className="mobile-menu-btn"
                aria-label="Open dashboard sidebar"
                aria-expanded={sidebarOpen}
                onClick={() => setSidebarOpen(true)}
              >
                ☰ Menu
              </button>
              <div>
                <h1 className="brand-title">The AI Learning Companion</h1>
                <p className="brand-subtitle">
                  Teach, Don&apos;t Tell — Interactive Socratic Coding Tutor
                </p>
              </div>
            </div>

            <div className="header-controls">
              <nav
                className="nav-tabs"
                role="tablist"
                aria-label="Application sections"
              >
                <button
                  type="button"
                  role="tab"
                  className="nav-tab"
                  aria-selected={activeTab === 'tutor'}
                  onClick={() => setActiveTab('tutor')}
                >
                  Practice Tutor
                </button>
                <button
                  type="button"
                  role="tab"
                  className="nav-tab"
                  aria-selected={activeTab === 'visualizer'}
                  onClick={() => setActiveTab('visualizer')}
                >
                  Code Visualizer
                </button>
                <button
                  type="button"
                  role="tab"
                  className="nav-tab"
                  aria-selected={activeTab === 'reviews'}
                  onClick={() => setActiveTab('reviews')}
                >
                  Reviews ({reviewRecords.length})
                </button>
              </nav>

              <ThemeIconButton theme={theme} onToggle={toggleTheme} />
            </div>
          </header>

          <main>
            {activeTab === 'tutor' && (
              <>
                <div className="mode-bar">
                  <div
                    className="nav-tabs"
                    role="tablist"
                    aria-label="Tutoring mode"
                  >
                    <button
                      type="button"
                      role="tab"
                      className="nav-tab"
                      aria-selected={tutorMode === 'binary_search'}
                      onClick={() => handleModeChange('binary_search')}
                    >
                      Binary Search (Concept Card)
                    </button>
                    <button
                      type="button"
                      role="tab"
                      className="nav-tab"
                      aria-selected={tutorMode === 'general_coding'}
                      onClick={() => handleModeChange('general_coding')}
                    >
                      Any Coding Problem
                    </button>
                  </div>

                  <span className="mode-description">
                    {tutorMode === 'binary_search'
                      ? 'Guided trace & Boundary Replay for the Binary Search Concept Card'
                      : 'Socratic hints & explanations for any coding, algorithm, SQL, or debugging problem'}
                  </span>
                </div>

                {tutorMode === 'binary_search' ? (
                  <PracticeStrip
                    runState={runState}
                    onInsertSnippet={handleInsertSnippet}
                  />
                ) : (
                  <GeneralProblemPanel
                    runState={runState}
                    problemPrompt={problemPrompt}
                    onChangeProblem={setProblemPrompt}
                    onInsertSnippet={handleInsertSnippet}
                  />
                )}

                <div className="workspace-grid">
                  <section
                    className="card card-accent-top panel-tutor"
                    aria-labelledby="tutor-dialogue-heading"
                  >
                    <div
                      className="practice-header"
                      style={{ marginBottom: '0.4rem' }}
                    >
                      <h2
                        id="tutor-dialogue-heading"
                        className="section-heading"
                      >
                        Tutoring Session
                      </h2>
                      {isCompleted && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleStartNewRun}
                        >
                          Start New Run
                        </button>
                      )}
                    </div>

                    {(fallbackNotice || runState.usedFallback) && (
                      <div
                        className="fallback-banner"
                        role="status"
                        aria-live="polite"
                      >
                        <strong>Temporary Fallback Active:</strong>{' '}
                        <span>
                          {fallbackNotice ||
                            'One or more responses used the temporary fallback because the AI provider was unavailable.'}
                        </span>
                      </div>
                    )}

                    <div
                      className="message-log"
                      aria-live="polite"
                      aria-label="Tutoring conversation"
                    >
                      {runState.messages.length === 0 ? (
                        <div className="empty-log">
                          {tutorMode === 'binary_search' ? (
                            <>
                              Write your Binary Search trace for target 31
                              below, or click <strong>Show Solution</strong> if
                              you want to inspect the worked answer. You have up
                              to {MAX_TURNS} turns.
                            </>
                          ) : (
                            <>
                              Enter any coding problem above and write your
                              approach, trace, or code below, or click{' '}
                              <strong>Show Solution</strong> to view a guided
                              worked solution. You have up to {MAX_TURNS} turns.
                            </>
                          )}
                        </div>
                      ) : (
                        runState.messages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`message-bubble ${
                              msg.role === 'learner'
                                ? 'message-bubble--learner'
                                : 'message-bubble--tutor'
                            }`}
                          >
                            <div className="message-meta">
                              <span>
                                {msg.role === 'learner' ? 'You' : 'AI Tutor'} —
                                Turn {msg.turnNumber}
                              </span>
                              {msg.actionType && (
                                <span className="action-chip">
                                  {formatActionLabel(msg.actionType)}
                                </span>
                              )}
                              {msg.isFallback && (
                                <span className="fallback-chip">
                                  Temporary Fallback
                                </span>
                              )}
                            </div>
                            <div>{msg.text}</div>
                          </div>
                        ))
                      )}
                    </div>

                    {errorMsg && (
                      <p className="error-text" role="alert">
                        {errorMsg}
                      </p>
                    )}

                    <form className="composer-form" onSubmit={handleSubmit}>
                      <label
                        htmlFor="learner-response"
                        className="composer-label"
                      >
                        {tutorMode === 'binary_search'
                          ? 'Your Binary Search explanation or trace'
                          : 'Your coding approach, explanation, or attempt'}
                      </label>
                      <textarea
                        id="learner-response"
                        className="composer-textarea"
                        placeholder={
                          tutorMode === 'binary_search'
                            ? 'Example: Start with low = 0, high = 8. Iteration 1: mid = 4, array[4] = 23...'
                            : 'Explain your algorithm idea, paste your snippet, or ask about a specific bug or step...'
                        }
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        disabled={isCompleted || isSubmitting}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                            e.preventDefault();
                            void sendTutorRequest('submission', inputText);
                          }
                        }}
                      />

                      <div className="composer-actions">
                        <div className="btn-group">
                          <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={isCompleted || isSubmitting}
                          >
                            {isSubmitting
                              ? 'Evaluating...'
                              : 'Submit Explanation'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={isCompleted || isSubmitting}
                            onClick={() =>
                              void sendTutorRequest(
                                'show_solution',
                                'Show Solution'
                              )
                            }
                          >
                            Show Solution
                          </button>
                          {isCompleted && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={handleStartNewRun}
                            >
                              Start New Run
                            </button>
                          )}
                        </div>

                        <span className="helper-hint">
                          {isCompleted
                            ? 'Run complete. Start a new run to try again.'
                            : `Turn ${runState.turnCount + 1} of ${MAX_TURNS} • Ctrl/Cmd+Enter to submit`}
                        </span>
                      </div>
                    </form>
                  </section>

                  {isCompleted && runState.understandingLabel && (
                    <>
                      <section
                        className="card summary-card"
                        aria-labelledby="understanding-summary-heading"
                      >
                        <h2
                          id="understanding-summary-heading"
                          className="section-heading"
                        >
                          Understanding Summary
                        </h2>

                        <div>
                          <span
                            className={labelBadgeClass(
                              runState.understandingLabel
                            )}
                          >
                            {runState.understandingLabel}
                          </span>
                        </div>

                        <div className="summary-section">
                          <h3>Evidence</h3>
                          <p>{runState.summaryEvidence}</p>
                        </div>

                        <div className="summary-section">
                          <h3>Next Step</h3>
                          <p>{runState.nextStep}</p>
                        </div>

                        {!runState.workedSolutionShown && (
                          <details className="concept-details">
                            <summary>View Full Reference Solution</summary>
                            <pre
                              style={{
                                whiteSpace: 'pre-wrap',
                                fontFamily: 'inherit',
                                fontSize: '0.88rem',
                                marginTop: '0.6rem',
                              }}
                            >
                              {runState.workedSolutionText ||
                                WORKED_SOLUTION_SUMMARY}
                            </pre>
                          </details>
                        )}

                        <div className="btn-group" style={{ marginTop: '1rem' }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleStartNewRun}
                          >
                            Start New Run
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => setActiveTab('visualizer')}
                          >
                            Open Code Visualizer &amp; Full Understanding
                          </button>
                        </div>
                      </section>

                      {tutorMode === 'binary_search' && <BoundaryReplay />}
                    </>
                  )}

                  <InterviewPrepPanel
                    contextQuery={
                      tutorMode === 'binary_search'
                        ? 'binary search'
                        : problemPrompt.trim() || 'general algorithm coding'
                    }
                    contextLabel={
                      tutorMode === 'binary_search'
                        ? 'Binary Search Concept Card'
                        : problemPrompt.trim().slice(0, 75) || 'Any Coding Problem'
                    }
                  />
                </div>
              </>
            )}

            {activeTab === 'visualizer' && <CodeVisualizer />}

            {activeTab === 'reviews' && (
              <LearningReviews
                records={reviewRecords}
                onClearHistory={handleClearHistory}
              />
            )}
          </main>
        </div>
      </div>

      <FeatureAssistantBot onExecuteAction={handleAssistantAction} />
    </div>
  );
}
