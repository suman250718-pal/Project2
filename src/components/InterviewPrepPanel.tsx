'use client';

import { useEffect, useState } from 'react';
import {
  getInterviewPrepForContext,
  type InterviewPrepPack,
} from '@/lib/interviewPrep';

interface InterviewPrepPanelProps {
  contextQuery: string;
  contextLabel: string;
}

export function InterviewPrepPanel({
  contextQuery,
  contextLabel,
}: InterviewPrepPanelProps) {
  const [pack, setPack] = useState<InterviewPrepPack>(() =>
    getInterviewPrepForContext(contextQuery)
  );
  const [activeSection, setActiveSection] = useState<
    'questions' | 'edges' | 'practice'
  >('questions');
  const [revealedHints, setRevealedHints] = useState<number[]>([]);
  const [checkedEdges, setCheckedEdges] = useState<number[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isAiPack, setIsAiPack] = useState(false);

  useEffect(() => {
    setPack(getInterviewPrepForContext(contextQuery));
    setRevealedHints([]);
    setCheckedEdges([]);
    setIsAiPack(false);
  }, [contextQuery]);

  async function handleTailorWithAi() {
    if (isRefreshing || !contextQuery.trim()) return;
    setIsRefreshing(true);
    try {
      const res = await fetch('/api/interview-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topicOrQuestion: contextQuery }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          pack: InterviewPrepPack;
          isAiGenerated: boolean;
        };
        setPack(data.pack);
        setIsAiPack(data.isAiGenerated);
      }
    } catch {
      // Keep current curated pack on network failure
    } finally {
      setIsRefreshing(false);
    }
  }

  function toggleHint(idx: number) {
    setRevealedHints((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  }

  function toggleEdge(idx: number) {
    setCheckedEdges((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  }

  return (
    <section
      className="card card-accent-top"
      aria-labelledby="interview-prep-heading"
    >
      <div className="practice-header" style={{ marginBottom: '0.5rem' }}>
        <div className="practice-title-group">
          <h2 id="interview-prep-heading" className="section-heading">
            Interview Questions, Edge Cases &amp; GFG / LeetCode
          </h2>
          <span className="target-pill">{pack.topicTitle}</span>
        </div>

        <button
          type="button"
          className="btn btn-secondary replay-step-btn"
          disabled={isRefreshing}
          onClick={() => void handleTailorWithAi()}
        >
          {isRefreshing
            ? 'Generating...'
            : isAiPack
              ? 'AI Tailored ✓'
              : 'Tailor for Question'}
        </button>
      </div>

      <p className="helper-hint" style={{ margin: '0 0 0.7rem' }}>
        Matched to: <strong>{contextLabel}</strong>. Check off edge cases and practise related LeetCode &amp; GeeksforGeeks problems.
      </p>

      <div
        className="nav-tabs"
        role="tablist"
        aria-label="Interview preparation sections"
        style={{ marginBottom: '0.85rem' }}
      >
        <button
          type="button"
          role="tab"
          className="nav-tab"
          aria-selected={activeSection === 'questions'}
          onClick={() => setActiveSection('questions')}
        >
          Interview Questions ({pack.interviewQuestions.length})
        </button>
        <button
          type="button"
          role="tab"
          className="nav-tab"
          aria-selected={activeSection === 'edges'}
          onClick={() => setActiveSection('edges')}
        >
          Edge &amp; Corner Cases ({checkedEdges.length}/
          {pack.edgeAndCornerCases.length})
        </button>
        <button
          type="button"
          role="tab"
          className="nav-tab"
          aria-selected={activeSection === 'practice'}
          onClick={() => setActiveSection('practice')}
        >
          LeetCode &amp; GFG ({pack.relatedProblems.length})
        </button>
      </div>

      {activeSection === 'questions' && (
        <div className="prep-list">
          {pack.interviewQuestions.map((item, idx) => {
            const shown = revealedHints.includes(idx);
            return (
              <article key={idx} className="prep-item-card">
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                  Q{idx + 1}. {item.question}
                </div>
                <div style={{ marginTop: '0.45rem' }}>
                  <button
                    type="button"
                    className="example-chip"
                    style={{ minHeight: '32px', fontSize: '0.78rem' }}
                    onClick={() => toggleHint(idx)}
                  >
                    {shown ? 'Hide Key Answer / Hint' : 'Reveal Key Answer / Hint'}
                  </button>
                </div>
                {shown && (
                  <p
                    style={{
                      margin: '0.45rem 0 0',
                      fontSize: '0.86rem',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {item.hint}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      {activeSection === 'edges' && (
        <div className="prep-list">
          {pack.edgeAndCornerCases.map((edge, idx) => {
            const checked = checkedEdges.includes(idx);
            return (
              <label
                key={idx}
                className={`prep-edge-row ${
                  checked ? 'prep-edge-row--checked' : ''
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleEdge(idx)}
                />
                <span>{edge}</span>
              </label>
            );
          })}
        </div>
      )}

      {activeSection === 'practice' && (
        <div className="prep-problems-grid">
          {pack.relatedProblems.map((prob) => (
            <article key={prob.url} className="prep-problem-card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <span
                  className={`platform-badge ${
                    prob.platform === 'LeetCode'
                      ? 'platform-badge--lc'
                      : 'platform-badge--gfg'
                  }`}
                >
                  {prob.platform}
                </span>
                <span className="status-pill" style={{ fontSize: '0.74rem' }}>
                  {prob.difficulty}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.92rem', marginTop: '0.35rem' }}>
                {prob.title}
              </div>
              <p
                style={{
                  margin: '0.25rem 0 0.65rem',
                  fontSize: '0.83rem',
                  color: 'var(--text-muted)',
                  flex: 1,
                }}
              >
                {prob.whyRelated}
              </p>
              <a
                href={prob.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary replay-step-btn"
                style={{ textDecoration: 'none', textAlign: 'center' }}
              >
                Open on {prob.platform} ↗
              </a>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
