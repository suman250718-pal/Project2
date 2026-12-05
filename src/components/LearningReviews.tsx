'use client';

import { useState } from 'react';
import { GAP_LABELS } from '@/lib/conceptCard';
import { summarizeRunsForPeriod } from '@/lib/reviewStorage';
import type { AnonymousRunRecord, ReviewSummary } from '@/lib/types';

interface LearningReviewsProps {
  records: readonly AnonymousRunRecord[];
  onClearHistory: () => void;
}

function ReviewPeriodCard({ summary }: { summary: ReviewSummary }) {
  return (
    <article className="card" aria-labelledby={`review-${summary.periodName}`}>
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

          <ul className="review-counts" aria-label={`${summary.periodName} understanding label counts`}>
            <li className="review-count-row">
              <span>Demonstrated Understanding</span>
              <strong>{summary.counts['Demonstrated Understanding']}</strong>
            </li>
            <li className="review-count-row">
              <span>Developing</span>
              <strong>{summary.counts['Developing']}</strong>
            </li>
            <li className="review-count-row">
              <span>Getting Started</span>
              <strong>{summary.counts['Getting Started']}</strong>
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

      <p className="privacy-note">
        Privacy notice: Only local date, understanding label, hint count, and gap category are saved in{' '}
        <code>localStorage</code>. No names, personal details, submitted explanations, or chat transcripts are ever stored or sent to any server.
      </p>
    </section>
  );
}
