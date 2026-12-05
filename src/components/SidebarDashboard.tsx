'use client';

import { MAX_HINTS, MAX_TURNS } from '@/lib/conceptCard';
import { summarizeRunsForPeriod } from '@/lib/reviewStorage';
import type {
  AccentColor,
  AnonymousRunRecord,
  RunState,
  ThemeMode,
  TutorMode,
} from '@/lib/types';

interface SidebarDashboardProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: 'tutor' | 'reviews';
  onSelectTab: (tab: 'tutor' | 'reviews') => void;
  tutorMode: TutorMode;
  onSelectMode: (mode: TutorMode) => void;
  runState: RunState;
  reviewRecords: readonly AnonymousRunRecord[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  accent: AccentColor;
  onSelectAccent: (accent: AccentColor) => void;
  onStartNewRun: () => void;
}

const ACCENT_OPTIONS: ReadonlyArray<{ id: AccentColor; label: string }> = [
  { id: 'indigo', label: 'Indigo' },
  { id: 'emerald', label: 'Emerald' },
  { id: 'violet', label: 'Violet' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'cyan', label: 'Cyan' },
];

export function SidebarDashboard({
  isOpen,
  onClose,
  activeTab,
  onSelectTab,
  tutorMode,
  onSelectMode,
  runState,
  reviewRecords,
  theme,
  onToggleTheme,
  accent,
  onSelectAccent,
  onStartNewRun,
}: SidebarDashboardProps) {
  const maxAllowedHints = runState.clarificationUsed ? 1 : MAX_HINTS;
  const weeklySummary = summarizeRunsForPeriod(reviewRecords, 'Weekly');
  const latestRun =
    reviewRecords.length > 0 ? reviewRecords[reviewRecords.length - 1] : null;

  return (
    <>
      <div
        className={`sidebar-backdrop ${isOpen ? 'sidebar-backdrop--open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={`sidebar ${isOpen ? 'sidebar--open' : ''}`}
        aria-label="Tutor dashboard sidebar"
      >
        <div className="sidebar-brand">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span className="sidebar-logo-badge" aria-hidden="true">
              AI
            </span>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>
                Learning Companion
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Teach, Don&apos;t Tell
              </div>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close sidebar menu"
          >
            ✕
          </button>
        </div>

        <section className="sidebar-section" aria-label="Workspace navigation">
          <h2 className="sidebar-section-title">Workspace</h2>
          <div className="sidebar-nav-list">
            <button
              type="button"
              className="sidebar-nav-btn"
              aria-current={activeTab === 'tutor' ? 'page' : undefined}
              onClick={() => {
                onSelectTab('tutor');
                onClose();
              }}
            >
              <span>Practice Tutor</span>
              <span className="count-pill">
                {runState.status === 'active' ? 'Live' : 'Done'}
              </span>
            </button>
            <button
              type="button"
              className="sidebar-nav-btn"
              aria-current={activeTab === 'reviews' ? 'page' : undefined}
              onClick={() => {
                onSelectTab('reviews');
                onClose();
              }}
            >
              <span>Learning Reviews</span>
              <span className="count-pill">{reviewRecords.length}</span>
            </button>
          </div>
        </section>

        <section className="sidebar-section" aria-label="Tutoring mode">
          <h2 className="sidebar-section-title">Tutor Mode</h2>
          <div className="sidebar-nav-list">
            <button
              type="button"
              className="sidebar-nav-btn"
              aria-pressed={tutorMode === 'binary_search'}
              onClick={() => {
                onSelectMode('binary_search');
                onSelectTab('tutor');
                onClose();
              }}
            >
              <span>Binary Search Card</span>
            </button>
            <button
              type="button"
              className="sidebar-nav-btn"
              aria-pressed={tutorMode === 'general_coding'}
              onClick={() => {
                onSelectMode('general_coding');
                onSelectTab('tutor');
                onClose();
              }}
            >
              <span>Any Coding Problem</span>
            </button>
          </div>
        </section>

        <section className="sidebar-section" aria-label="Live run progress">
          <h2 className="sidebar-section-title">Run Dashboard</h2>

          <div className="meter-row">
            <div className="meter-label-row">
              <span>Learner Turns</span>
              <span>
                {runState.turnCount} / {MAX_TURNS}
              </span>
            </div>
            <div className="meter-track meter-track--3" aria-hidden="true">
              {[1, 2, 3].map((step) => (
                <div
                  key={step}
                  className={`meter-seg ${
                    runState.turnCount >= step ? 'meter-seg--filled' : ''
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="meter-row">
            <div className="meter-label-row">
              <span>Progressive Hints</span>
              <span>
                {runState.hintCount} / {maxAllowedHints}
              </span>
            </div>
            <div
              className={`meter-track ${
                maxAllowedHints === 1 ? 'meter-track--1' : 'meter-track--2'
              }`}
              aria-hidden="true"
            >
              {Array.from({ length: maxAllowedHints }, (_, i) => i + 1).map(
                (step) => (
                  <div
                    key={step}
                    className={`meter-seg ${
                      runState.hintCount >= step ? 'meter-seg--amber' : ''
                    }`}
                  />
                )
              )}
            </div>
          </div>

          <div className="meter-row">
            <div className="meter-label-row">
              <span>Neutral Clarification</span>
              <span>{runState.clarificationUsed ? 'Used' : 'Ready'}</span>
            </div>
            <div className="meter-track meter-track--1" aria-hidden="true">
              <div
                className={`meter-seg ${
                  runState.clarificationUsed ? 'meter-seg--teal' : ''
                }`}
              />
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', minHeight: '40px', marginTop: '0.2rem' }}
            onClick={() => {
              onStartNewRun();
              onClose();
            }}
          >
            Start New Run
          </button>
        </section>

        <section className="sidebar-section" aria-label="Appearance and colors">
          <h2 className="sidebar-section-title">Colors &amp; Theme</h2>
          <button
            type="button"
            className="theme-toggle-btn"
            style={{ width: '100%' }}
            aria-pressed={theme === 'black'}
            onClick={onToggleTheme}
          >
            {theme === 'light' ? 'Switch to Black Theme' : 'Switch to Light Theme'}
          </button>

          <div
            className="swatch-row"
            role="group"
            aria-label="Accent color theme"
          >
            {ACCENT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`swatch-btn swatch-btn--${opt.id}`}
                aria-label={`${opt.label} accent color`}
                aria-pressed={accent === opt.id}
                title={opt.label}
                onClick={() => onSelectAccent(opt.id)}
              >
                {accent === opt.id ? '✓' : ''}
              </button>
            ))}
          </div>
        </section>

        <section className="sidebar-section" aria-label="Local weekly snapshot">
          <h2 className="sidebar-section-title">This Week (Local)</h2>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            <div>
              Runs logged: <strong style={{ color: 'var(--text)' }}>{weeklySummary.totalRuns}</strong>
            </div>
            {latestRun ? (
              <div style={{ marginTop: '0.25rem' }}>
                Latest: <strong style={{ color: 'var(--text)' }}>{latestRun.understandingLabel}</strong>
              </div>
            ) : (
              <div style={{ marginTop: '0.25rem' }}>
                Complete a run to log local review metadata.
              </div>
            )}
          </div>
        </section>
      </aside>
    </>
  );
}
