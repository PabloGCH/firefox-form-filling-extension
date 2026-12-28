import type { FieldDescriptor } from '../shared/contracts';

export type FieldValueValidationResult =
  | { valid: true; value: string | boolean }
  | { valid: false; reason: string };

const NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?$/;
const DATETIME_PATTERN =
  /^(\d{4}-\d{2}-\d{2})[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.(\d{1,3}))?)?$/;
const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const WEEK_PATTERN = /^(\d{4})-W(0[1-9]|[1-4]\d|5[0-3])$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;

export class FieldValueValidator {
  validate(field: FieldDescriptor, value: unknown): FieldValueValidationResult {
    if (field.kind === 'checkbox') {
      return typeof value === 'boolean'
        ? { valid: true, value }
        : this.invalid('Checkbox value must be a boolean.');
    }
    if (field.kind === 'select' || field.kind === 'radio-group') {
      return this.validateChoice(field, value);
    }
    if (field.kind === 'text' || field.kind === 'textarea') {
      return this.validateText(field, value);
    }
    return this.invalid('Unsupported field kind.');
  }

  private validateChoice(
    field: FieldDescriptor,
    value: unknown,
  ): FieldValueValidationResult {
    if (typeof value !== 'string') {
      return this.invalid('Choice value must be a string option value.');
    }
    const options = field.options ?? [];
    if (!options.some((option) => option.value === value)) {
      return this.invalid('Value is not an available option for this control.');
    }
    return { valid: true, value };
  }

  private validateText(
    field: FieldDescriptor,
    value: unknown,
  ): FieldValueValidationResult {
    if (typeof value !== 'string') {
      return this.invalid('Text value must be a string.');
    }
    if (value.length === 0) {
      return this.invalid('Text value must not be empty.');
    }
    if (field.maxLength !== undefined && value.length > field.maxLength) {
      return this.invalid(
        `Value exceeds the maximum length of ${field.maxLength} characters.`,
      );
    }
    if (field.minLength !== undefined && value.length < field.minLength) {
      return this.invalid(
        `Value is shorter than the minimum length of ${field.minLength} characters.`,
      );
    }
    if (field.pattern) {
      const patternError = this.patternError(field.pattern, value);
      if (patternError) {
        return this.invalid(patternError);
      }
    }
    const inputType =
      field.kind === 'text' ? (field.inputType ?? 'text').toLowerCase() : 'text';
    const typeError = this.typeError(inputType, value, field);
    if (typeError) {
      return this.invalid(typeError);
    }
    return { valid: true, value };
  }

  private patternError(pattern: string, value: string): string | null {
    try {
      const expression = new RegExp(`^(?:${pattern})$`);
      return expression.test(value)
        ? null
        : 'Value does not match the required pattern.';
    } catch {
      return null;
    }
  }

  private typeError(
    inputType: string,
    value: string,
    field: FieldDescriptor,
  ): string | null {
    switch (inputType) {
      case 'number':
        return this.numberError(value, field);
      case 'date':
        return this.dateError(value, field);
      case 'time':
        return this.timeError(value, field);
      case 'datetime-local':
        return this.dateTimeError(value);
      case 'month':
        return this.rangeTextError(
          value,
          MONTH_PATTERN,
          field,
          'Value must be a valid month (YYYY-MM).',
        );
      case 'week':
        return this.rangeTextError(
          value,
          WEEK_PATTERN,
          field,
          'Value must be a valid week (YYYY-Www).',
        );
      case 'email':
        return EMAIL_PATTERN.test(value)
          ? null
          : 'Value must be a valid email address.';
      case 'url':
        return this.urlError(value);
      default:
        return null;
    }
  }

  private numberError(value: string, field: FieldDescriptor): string | null {
    if (!NUMBER_PATTERN.test(value)) {
      return 'Value must be a valid number.';
    }
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return 'Value must be a finite number.';
    }
    const min = this.finiteNumber(field.min);
    const max = this.finiteNumber(field.max);
    if (min !== null && number < min) {
      return `Value must be at least ${field.min}.`;
    }
    if (max !== null && number > max) {
      return `Value must be at most ${field.max}.`;
    }
    const rawStep = field.step?.trim();
    if (rawStep && rawStep.toLowerCase() !== 'any') {
      const step = Number(rawStep);
      if (Number.isFinite(step) && step > 0) {
        const base = min ?? 0;
        const quotient = (number - base) / step;
        if (Math.abs(quotient - Math.round(quotient)) > 1e-7) {
          return `Value must align to the step of ${field.step}.`;
        }
      }
    }
    return null;
  }

  private dateError(value: string, field: FieldDescriptor): string | null {
    if (!this.isValidDate(value)) {
      return 'Value must be a valid date (YYYY-MM-DD).';
    }
    const min = field.min?.trim();
    const max = field.max?.trim();
    if (min && this.isValidDate(min) && value < min) {
      return `Value must be on or after ${min}.`;
    }
    if (max && this.isValidDate(max) && value > max) {
      return `Value must be on or before ${max}.`;
    }
    return null;
  }

  private timeError(value: string, field: FieldDescriptor): string | null {
    const seconds = this.timeSeconds(value);
    if (seconds === null) {
      return 'Value must be a valid time (HH:mm).';
    }
    const min = field.min ? this.timeSeconds(field.min.trim()) : null;
    const max = field.max ? this.timeSeconds(field.max.trim()) : null;
    if (min !== null && seconds < min) {
      return `Value must be at or after ${field.min}.`;
    }
    if (max !== null && seconds > max) {
      return `Value must be at or before ${field.max}.`;
    }
    return null;
  }

  private dateTimeError(value: string): string | null {
    const match = DATETIME_PATTERN.exec(value);
    if (!match || !this.isValidDate(match[1])) {
      return 'Value must be a valid date and time (YYYY-MM-DDTHH:mm).';
    }
    return null;
  }

  private rangeTextError(
    value: string,
    pattern: RegExp,
    field: FieldDescriptor,
    message: string,
  ): string | null {
    if (!pattern.test(value)) {
      return message;
    }
    const min = field.min?.trim();
    const max = field.max?.trim();
    if (min && pattern.test(min) && value < min) {
      return `Value must be on or after ${min}.`;
    }
    if (max && pattern.test(max) && value > max) {
      return `Value must be on or before ${max}.`;
    }
    return null;
  }

  private urlError(value: string): string | null {
    try {
      const parsed = new URL(value);
      return parsed.protocol ? null : 'Value must be a valid absolute URL.';
    } catch {
      return 'Value must be a valid absolute URL.';
    }
  }

  private timeSeconds(value: string): number | null {
    const match = TIME_PATTERN.exec(value);
    if (!match) {
      return null;
    }
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = match[3] ? Number(match[3]) : 0;
    return hours * 3600 + minutes * 60 + seconds;
  }

  private isValidDate(value: string): boolean {
    const match = DATE_PATTERN.exec(value);
    if (!match) {
      return false;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1) {
      return false;
    }
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day <= days[month - 1];
  }

  private finiteNumber(raw: string | undefined): number | null {
    if (raw === undefined) {
      return null;
    }
    const trimmed = raw.trim();
    if (trimmed === '' || !NUMBER_PATTERN.test(trimmed)) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private invalid(reason: string): FieldValueValidationResult {
    return { valid: false, reason };
  }
}
