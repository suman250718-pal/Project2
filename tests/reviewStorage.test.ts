import { describe, expect, it } from 'vitest';
import {
  buildAnonymousRecordFromRun,
  summarizeRunsForPeriod,
  toLocalDateString,
} from '@/lib/reviewStorage';
import { applyModelDecision, createInitialRunState } from '@/lib/tutorStateMachine';
import type { AnonymousRunRecord } from '@/lib/types';

describe('reviewStorage', () => {
  it('stores only anonymous metadata with no transcripts or user text', () => {
    const s1 = applyModelDecision(
      createInitialRunState(),
      'My secret learner text',
      {
        action: 'accept_correct',
        classification: 'correct',
        gapCategory: 'none',
        learnerMessage: 'Nice job!',
        evidence: 'Complete trace.',
        nextStepHint: 'Trace absent target.',
      }
    );

    const record = buildAnonymousRecordFromRun(s1, new Date(2026, 11, 5));
    expect(record).not.toBeNull();
    expect(Object.keys(record!).sort()).toEqual([
      'gapCategory',
      'hintCount',
      'id',
      'localDate',
      'understandingLabel',
    ]);
    expect(record!.localDate).toBe('2026-12-05');
    expect(JSON.stringify(record)).not.toContain('secret learner text');
  });

  it('summarizes weekly and monthly runs using local calendar bounds without percentages', () => {
    const refDate = new Date(2026, 11, 5); // Sat Dec 5, 2026 (Mon Nov 30 - Sun Dec 6)
    const records: AnonymousRunRecord[] = [
      {
        id: '1',
        localDate: '2026-12-01', // same week & same month
        understandingLabel: 'Developing',
        hintCount: 1,
        gapCategory: 'boundary_update_error',
      },
      {
        id: '2',
        localDate: '2026-12-05', // same week & same month
        understandingLabel: 'Getting Started',
        hintCount: 2,
        gapCategory: 'boundary_update_error',
      },
      {
        id: '3',
        localDate: '2026-11-20', // previous month, not in this week or month
        understandingLabel: 'Demonstrated Understanding',
        hintCount: 0,
        gapCategory: 'none',
      },
    ];

    const weekly = summarizeRunsForPeriod(records, 'Weekly', refDate);
    expect(weekly.totalRuns).toBe(2);
    expect(weekly.hasEnoughHistory).toBe(true);
    expect(weekly.counts['Developing']).toBe(1);
    expect(weekly.counts['Getting Started']).toBe(1);
    expect(weekly.counts['Demonstrated Understanding']).toBe(0);
    expect(weekly.mostCommonGap).toBe('boundary_update_error');
    expect(weekly.nextStep).not.toContain('%');

    const monthly = summarizeRunsForPeriod(records, 'Monthly', refDate);
    expect(monthly.totalRuns).toBe(2);
    expect(monthly.mostCommonGap).toBe('boundary_update_error');
  });

  it('recommends a Concept Card extension when no gap was observed', () => {
    const refDate = new Date(2026, 11, 5);
    const records: AnonymousRunRecord[] = [
      {
        id: '1',
        localDate: toLocalDateString(refDate),
        understandingLabel: 'Demonstrated Understanding',
        hintCount: 0,
        gapCategory: 'none',
      },
    ];

    const weekly = summarizeRunsForPeriod(records, 'Weekly', refDate);
    expect(weekly.mostCommonGap).toBeNull();
    expect(weekly.nextStep).toContain('absent');
  });

  it('handles empty history plainly', () => {
    const emptyWeekly = summarizeRunsForPeriod([], 'Weekly', new Date(2026, 11, 5));
    expect(emptyWeekly.hasEnoughHistory).toBe(false);
    expect(emptyWeekly.totalRuns).toBe(0);
    expect(emptyWeekly.nextStep).toContain('Not enough history');
  });
});
