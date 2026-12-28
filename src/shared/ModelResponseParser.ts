import type { ModelFillSuggestion } from './contracts';
import { AppError } from './errors';

export class ModelResponseParser {
  parse(raw: string): ModelFillSuggestion[] {
    const jsonText = this.stripFences(raw);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (error) {
      throw new AppError('parse', 'The model returned invalid JSON.', { cause: error });
    }

    if (!this.isRecord(parsed) || !Array.isArray(parsed.fills)) {
      throw new AppError('parse', 'The model response did not contain a fills array.');
    }

    return parsed.fills.map((entry, index) => this.parseEntry(entry, index));
  }

  stripFences(raw: string): string {
    const trimmed = raw.trim();
    const match = /^```[^\n]*\r?\n([\s\S]*?)\r?\n?```$/.exec(trimmed);
    if (!match) {
      return trimmed;
    }
    return match[1].trim();
  }

  private parseEntry(entry: unknown, index: number): ModelFillSuggestion {
    if (!this.isRecord(entry)) {
      throw new AppError('parse', `Fill entry ${index + 1} is not an object.`);
    }
    if (typeof entry.fieldId !== 'string' || entry.fieldId.trim() === '') {
      throw new AppError('parse', `Fill entry ${index + 1} is missing a valid fieldId.`);
    }
    return {
      fieldId: entry.fieldId,
      value: Object.prototype.hasOwnProperty.call(entry, 'value') ? entry.value : undefined,
    };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
}
