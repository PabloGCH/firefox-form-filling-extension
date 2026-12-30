import type { FillIssue, FillSummary } from './contracts';

const SUMMARY_TITLES: Record<FillSummary['status'], string> = {
  success: 'Fill complete',
  partial: 'Fill partially completed',
  error: 'Fill failed',
  'no-fields': 'No fillable fields',
};

export interface FillSummaryText {
  title: string;
  filled: string;
  message?: string;
  skipped: string[];
  rejected: string[];
}

export function formatFillSummary(summary: FillSummary): FillSummaryText {
  const count = summary.filled.length;
  return {
    title: SUMMARY_TITLES[summary.status],
    filled: `${count} control${count === 1 ? '' : 's'} filled.`,
    ...(summary.message ? { message: summary.message } : {}),
    skipped: summary.skipped.map((issue) => formatFillIssue('Skipped', issue)),
    rejected: summary.rejected.map((issue) => formatFillIssue('Rejected', issue)),
  };
}

export function formatFillIssue(heading: string, issue: FillIssue): string {
  const label = issue.label.trim();
  return label ? `${heading}: ${label} — ${issue.reason}` : `${heading}: ${issue.reason}`;
}
