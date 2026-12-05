import { NEXT_STEP_BY_GAP } from './conceptCard';
import type {
  AnonymousRunRecord,
  GapCategory,
  ReviewSummary,
  RunState,
  UnderstandingLabel,
} from './types';

export const REVIEW_STORAGE_KEY = 'ai_learning_companion_runs_v1';

/**
 * Formats a Date into YYYY-MM-DD in the learner's local calendar timezone.
 */
export function toLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses YYYY-MM-DD as a local-midnight Date object.
 */
export function parseLocalDateString(localDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, monthIndex, day);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== monthIndex ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

/**
 * Computes Monday..Sunday bounds in the learner's local calendar week.
 */
export function getLocalWeekBounds(referenceDate: Date = new Date()): {
  start: Date;
  end: Date;
  label: string;
} {
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const dayOfWeek = ref.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const start = new Date(ref);
  start.setDate(ref.getDate() + diffToMonday);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);

  const fmt = (d: Date) =>
    d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

  return {
    start,
    end,
    label: `${fmt(start)} – ${fmt(end)}, ${end.getFullYear()}`,
  };
}

/**
 * Computes first..last day bounds in the learner's local calendar month.
 */
export function getLocalMonthBounds(referenceDate: Date = new Date()): {
  start: Date;
  end: Date;
  label: string;
} {
  const start = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    1
  );
  const end = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 1,
    0
  );
  const label = start.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  return { start, end, label };
}

export function buildAnonymousRecordFromRun(
  runState: RunState,
  now: Date = new Date()
): AnonymousRunRecord | null {
  if (runState.status !== 'completed' || !runState.understandingLabel) {
    return null;
  }

  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    localDate: toLocalDateString(now),
    understandingLabel: runState.understandingLabel,
    hintCount: runState.hintCount,
    gapCategory: runState.observedGap,
  };
}

function isValidRecord(item: unknown): item is AnonymousRunRecord {
  if (!item || typeof item !== 'object') return false;
  const rec = item as Record<string, unknown>;
  const validLabels: UnderstandingLabel[] = [
    'Demonstrated Understanding',
    'Developing',
    'Getting Started',
  ];
  const validGaps: GapCategory[] = [
    'none',
    'linear_scan_misconception',
    'missing_initial_bounds',
    'mid_calculation_error',
    'boundary_update_error',
    'incomplete_trace',
    'termination_or_index_error',
    'problem_decomposition_gap',
    'edge_case_or_constraint_gap',
    'complexity_or_efficiency_gap',
    'syntax_or_logic_bug',
    'off_topic_or_non_attempt',
  ];
  return (
    typeof rec.id === 'string' &&
    typeof rec.localDate === 'string' &&
    parseLocalDateString(rec.localDate) !== null &&
    typeof rec.understandingLabel === 'string' &&
    validLabels.includes(rec.understandingLabel as UnderstandingLabel) &&
    typeof rec.hintCount === 'number' &&
    rec.hintCount >= 0 &&
    rec.hintCount <= 2 &&
    typeof rec.gapCategory === 'string' &&
    validGaps.includes(rec.gapCategory as GapCategory)
  );
}

export function loadReviewHistory(): AnonymousRunRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(REVIEW_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Whitelist only anonymous metadata fields; discard any unexpected fields.
    return parsed.filter(isValidRecord).map((r) => ({
      id: r.id,
      localDate: r.localDate,
      understandingLabel: r.understandingLabel,
      hintCount: r.hintCount,
      gapCategory: r.gapCategory,
    }));
  } catch {
    return [];
  }
}

export function saveAnonymousRun(
  record: AnonymousRunRecord
): AnonymousRunRecord[] {
  const existing = loadReviewHistory();
  if (existing.some((r) => r.id === record.id)) {
    return existing;
  }
  const cleanRecord: AnonymousRunRecord = {
    id: record.id,
    localDate: record.localDate,
    understandingLabel: record.understandingLabel,
    hintCount: record.hintCount,
    gapCategory: record.gapCategory,
  };
  const updated = [...existing, cleanRecord];
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function clearReviewHistory(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(REVIEW_STORAGE_KEY);
  }
}

export function summarizeRunsForPeriod(
  records: readonly AnonymousRunRecord[],
  periodName: 'Weekly' | 'Monthly',
  referenceDate: Date = new Date()
): ReviewSummary {
  const bounds =
    periodName === 'Weekly'
      ? getLocalWeekBounds(referenceDate)
      : getLocalMonthBounds(referenceDate);

  const filtered = records.filter((rec) => {
    const d = parseLocalDateString(rec.localDate);
    if (!d) return false;
    return d >= bounds.start && d <= bounds.end;
  });

  const counts: Record<UnderstandingLabel, number> = {
    'Demonstrated Understanding': 0,
    Developing: 0,
    'Getting Started': 0,
  };

  const gapFrequencies = new Map<GapCategory, number>();

  for (const rec of filtered) {
    counts[rec.understandingLabel] += 1;
    if (rec.gapCategory !== 'none') {
      gapFrequencies.set(
        rec.gapCategory,
        (gapFrequencies.get(rec.gapCategory) ?? 0) + 1
      );
    }
  }

  let mostCommonGap: GapCategory | null = null;
  let highestCount = 0;
  for (const [gap, freq] of gapFrequencies.entries()) {
    if (freq > highestCount) {
      highestCount = freq;
      mostCommonGap = gap;
    }
  }

  const hasEnoughHistory = filtered.length > 0;
  const nextStep = !hasEnoughHistory
    ? `Not enough history for this ${periodName === 'Weekly' ? 'week' : 'month'} yet. Complete a practice run to generate a Concept Card next step.`
    : mostCommonGap === null
      ? NEXT_STEP_BY_GAP.none
      : NEXT_STEP_BY_GAP[mostCommonGap];

  return {
    periodName,
    periodRangeLabel: bounds.label,
    totalRuns: filtered.length,
    counts,
    mostCommonGap,
    nextStep,
    hasEnoughHistory,
  };
}
