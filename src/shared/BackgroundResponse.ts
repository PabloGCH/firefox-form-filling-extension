import type { BackgroundResponse } from './contracts';

export function isBackgroundResponse(
  value: unknown,
): value is BackgroundResponse<unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.ok !== 'boolean') {
    return false;
  }
  if (record.ok) {
    return Object.prototype.hasOwnProperty.call(record, 'data');
  }
  const error = record.error;
  if (typeof error !== 'object' || error === null || Array.isArray(error)) {
    return false;
  }
  const errorRecord = error as Record<string, unknown>;
  return typeof errorRecord.code === 'string' && typeof errorRecord.message === 'string';
}
