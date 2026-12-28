import type { FillIssue } from '../shared/contracts';
import type { FieldSnapshot } from './adapters/FieldAdapter';
import { FieldValueValidator } from './FieldValueValidator';

export interface PlannedFill {
  snapshot: FieldSnapshot;
  value: string | boolean;
}

export interface FillPlan {
  fills: PlannedFill[];
  rejected: FillIssue[];
}

type ParsedSuggestion =
  | { ok: true; fieldId: string; value: unknown }
  | { ok: false; fieldId: string | null; reason: string };

export class FillPlanner {
  constructor(private readonly validator: FieldValueValidator = new FieldValueValidator()) {}

  plan(snapshots: FieldSnapshot[], suggestions: unknown): FillPlan {
    if (!Array.isArray(suggestions)) {
      return {
        fills: [],
        rejected: [
          {
            label: 'Model suggestions',
            reason: 'Model suggestions must be an array.',
          },
        ],
      };
    }

    const snapshotsById = new Map(snapshots.map((snapshot) => [snapshot.fieldId, snapshot]));
    const parsedEntries = suggestions.map((suggestion) => this.parseSuggestion(suggestion));
    const counts = new Map<string, number>();
    for (const parsed of parsedEntries) {
      if (parsed.ok) {
        counts.set(parsed.fieldId, (counts.get(parsed.fieldId) ?? 0) + 1);
      }
    }

    const fills: PlannedFill[] = [];
    const rejected: FillIssue[] = [];
    for (const parsed of parsedEntries) {
      if (!parsed.ok) {
        rejected.push(this.malformedIssue(parsed, snapshotsById));
        continue;
      }
      const snapshot = snapshotsById.get(parsed.fieldId);
      if (!snapshot) {
        rejected.push({
          fieldId: parsed.fieldId,
          label: parsed.fieldId,
          reason: `Unknown field identifier "${parsed.fieldId}".`,
        });
        continue;
      }
      if ((counts.get(parsed.fieldId) ?? 0) > 1) {
        rejected.push({
          fieldId: parsed.fieldId,
          label: snapshot.descriptor.label,
          reason: 'Duplicate suggestion for this field.',
        });
        continue;
      }
      const validation = this.validator.validate(snapshot.descriptor, parsed.value);
      if (!validation.valid) {
        rejected.push({
          fieldId: parsed.fieldId,
          label: snapshot.descriptor.label,
          reason: validation.reason,
        });
        continue;
      }
      fills.push({ snapshot, value: validation.value });
    }
    return { fills, rejected };
  }

  private parseSuggestion(raw: unknown): ParsedSuggestion {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return {
        ok: false,
        fieldId: null,
        reason: 'Suggestion entry must be an object.',
      };
    }
    const record = raw as Record<string, unknown>;
    if (typeof record.fieldId !== 'string' || record.fieldId.trim() === '') {
      return {
        ok: false,
        fieldId: null,
        reason: 'Suggestion is missing a valid field identifier.',
      };
    }
    if (
      !Object.prototype.hasOwnProperty.call(record, 'value') ||
      record.value === undefined
    ) {
      return {
        ok: false,
        fieldId: record.fieldId,
        reason: 'Suggestion is missing a value.',
      };
    }
    return { ok: true, fieldId: record.fieldId, value: record.value };
  }

  private malformedIssue(
    parsed: Extract<ParsedSuggestion, { ok: false }>,
    snapshotsById: Map<string, FieldSnapshot>,
  ): FillIssue {
    if (!parsed.fieldId) {
      return { label: 'Suggestion', reason: parsed.reason };
    }
    const snapshot = snapshotsById.get(parsed.fieldId);
    return {
      fieldId: parsed.fieldId,
      label: snapshot?.descriptor.label || parsed.fieldId,
      reason: parsed.reason,
    };
  }
}
