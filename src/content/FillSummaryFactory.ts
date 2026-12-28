import type {
  FillIssue,
  FillOverallStatus,
  FillSummary,
  FilledField,
} from '../shared/contracts';

export class FillSummaryFactory {
  noFields(): FillSummary {
    return this.create(
      'no-fields',
      [],
      [],
      [],
      'No fillable fields were found in the selected region.',
    );
  }

  disconnected(): FillSummary {
    return this.create(
      'error',
      [],
      [],
      [],
      'The selected region is no longer on the page. Select a region again.',
    );
  }

  error(error: unknown): FillSummary {
    const message =
      error instanceof Error && error.message.trim().length > 0
        ? error.message
        : 'The fill request failed.';
    return this.create('error', [], [], [], message);
  }

  complete(
    filled: FilledField[],
    skipped: FillIssue[],
    rejected: FillIssue[],
  ): FillSummary {
    let status: FillOverallStatus;
    let message: string | undefined;
    if (filled.length === 0) {
      status = 'error';
      message =
        skipped.length + rejected.length > 0
          ? 'No controls were filled.'
          : 'The model did not return any values for the eligible fields.';
    } else if (skipped.length > 0 || rejected.length > 0) {
      status = 'partial';
    } else {
      status = 'success';
    }
    return this.create(status, filled, skipped, rejected, message);
  }

  private create(
    status: FillOverallStatus,
    filled: FilledField[],
    skipped: FillIssue[],
    rejected: FillIssue[],
    message?: string,
  ): FillSummary {
    return {
      status,
      filled,
      skipped,
      rejected,
      ...(message ? { message } : {}),
      finishedAt: Date.now(),
    };
  }
}
