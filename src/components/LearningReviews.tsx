'use client';

import { useState } from 'react';
import { GAP_LABELS } from '@/lib/conceptCard';
import { summarizeRunsForPeriod } from '@/lib/reviewStorage';
import type { AnonymousRunRecord, ReviewSummary } from '@/lib/types';

interface LearningReviewsProps {
  records: readonly AnonymousRunRecord[];
  onClearHistory: () => void;
}

function barWidthRatio(count: number, total: number): string {
  if (total <= 0 || count <= 0) return '0%';
  return `${Math.round((count / total) * 100)}%`;
}

function ReviewPeriodCard({ summary }: { summary: ReviewSummary }) {
  return (
    <article
      className="card card-accent-top"
      aria-labelledby={`review-${summary.periodName}`}
    >
      <div className="practice-header" style={{ marginBottom: '0.35rem' }}>
        <h3 id={`review-${summary.periodName}`} className="section-heading">
          {summary.periodName} Review
        </h3>
        <span className="status-pill">{summary.periodRangeLabel}</span>
      </div>

      {!summary.hasEnoughHistory ? (
        <p className="empty-log" style={{ marginTop: '0.6rem' }}>
          {summary.nextStep}
        </p>
      ) : (
        <>
          <p className="helper-hint" style={{ margin: '0.25rem 0 0' }}>
            Completed runs in this period: <strong>{summary.totalRuns}</strong>
          </p>

          <ul
            className="review-counts"
            aria-label={`${summary.periodName} understanding label counts`}
          >
            <li className="review-count-row">
              <div className="review-count-top">
                <span>Demonstrated Understanding</span>
                <strong>{summary.counts['Demonstrated Understanding']}</strong>
              </div>
              <div className="review-bar-track" aria-hidden="true">
                <div
                  className="review-bar-fill review-bar-fill--demonstrated"
                  style={{
                    width: barWidthRatio(
                      summary.counts['Demonstrated Understanding'],
                      summary.totalRuns
                    ),
                  }}
                />
              </div>
            </li>
            <li className="review-count-row">
              <div className="review-count-top">
                <span>Developing</span>
                <strong>{summary.counts['Developing']}</strong>
              </div>
              <div className="review-bar-track" aria-hidden="true">
                <div
                  className="review-bar-fill review-bar-fill--developing"
                  style={{
                    width: barWidthRatio(
                      summary.counts['Developing'],
                      summary.totalRuns
                    ),
                  }}
                />
              </div>
            </li>
            <li className="review-count-row">
              <div className="review-count-top">
                <span>Getting Started</span>
                <strong>{summary.counts['Getting Started']}</strong>
              </div>
              <div className="review-bar-track" aria-hidden="true">
                <div
                  className="review-bar-fill review-bar-fill--getting-started"
                  style={{
                    width: barWidthRatio(
                      summary.counts['Getting Started'],
                      summary.totalRuns
                    ),
                  }}
                />
              </div>
            </li>
          </ul>

          <div className="summary-section">
            <h3>Most Common Observed Gap</h3>
            <p>
              {summary.mostCommonGap
                ? GAP_LABELS[summary.mostCommonGap]
                : 'No gap observed in recorded runs.'}
            </p>
          </div>

          <div className="summary-section">
            <h3>Recommended Next Step</h3>
            <p>{summary.nextStep}</p>
          </div>
        </>
      )}
    </article>
  );
}

export function LearningReviews({
  records,
  onClearHistory,
}: LearningReviewsProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  const weekly = summarizeRunsForPeriod(records, 'Weekly');
  const monthly = summarizeRunsForPeriod(records, 'Monthly');
  const recentRuns = [...records].reverse().slice(0, 5);

  return (
    <section aria-labelledby="learning-reviews-heading">
      <div className="reviews-header">
        <div>
          <h2 id="learning-reviews-heading" className="section-heading">
            Weekly &amp; Monthly Learning Reviews
          </h2>
          <p className="brand-subtitle">
            Local calendar summaries from anonymous metadata stored only in this browser.
          </p>
        </div>

        <div className="btn-group">
          {!confirmClear ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setConfirmClear(true)}
              disabled={records.length === 0}
            >
              Clear History
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onClearHistory();
                  setConfirmClear(false);
                }}
              >
                Confirm Clear History
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      <div className="reviews-grid">
        <ReviewPeriodCard summary={weekly} />
        <ReviewPeriodCard summary={monthly} />
      </div>

      {recentRuns.length > 0 && (
        <article className="card" style={{ marginTop: '1.15rem' }}>
          <h3 className="section-heading">Recent Anonymous Runs</h3>
          <ul className="recent-runs-list">
            {recentRuns.map((rec) => (
              <li key={rec.id} className="recent-run-item">
                <span>
                  <strong>{rec.localDate}</strong> — {rec.understandingLabel}
                </span>
                <span className="status-pill">
                  Hints: {rec.hintCount} • {GAP_LABELS[rec.gapCategory]}
                </span>
              </li>
            ))}
          </ul>
        </article>
      )}

      <p className="privacy-note">
        Privacy notice: Only local date, understanding label, hint count, and gap category are saved in{' '}
        <code>localStorage</code>. No names, personal details, submitted explanations, or chat transcripts are ever stored or sent to any server.
      </p>
    </section>
  );
}
