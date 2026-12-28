import type { ContentRequest } from '../shared/contracts';
import { AppError } from '../shared/errors';

const CONTENT_REQUEST_TYPES: ContentRequest['type'][] = [
  'getState',
  'startSelection',
  'cancelSelection',
  'startFill',
];

export function parseContentRequest(raw: unknown): ContentRequest {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new AppError('invalid-request', 'Invalid content request.');
  }
  const type = (raw as { type?: unknown }).type;
  if (
    typeof type !== 'string' ||
    !CONTENT_REQUEST_TYPES.includes(type as ContentRequest['type'])
  ) {
    throw new AppError('invalid-request', 'Unknown content command.');
  }
  return { type: type as ContentRequest['type'] };
}
