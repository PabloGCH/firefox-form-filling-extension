import type {
  BackgroundRequest,
  FieldDescriptor,
  FieldKind,
  SaveProfileInput,
} from '../shared/contracts';
import { AppError } from '../shared/errors';

const FIELD_KINDS: FieldKind[] = ['text', 'textarea', 'select', 'checkbox', 'radio-group'];

export function parseBackgroundRequest(raw: unknown): BackgroundRequest {
  if (!isRecord(raw) || typeof raw.type !== 'string') {
    throw invalid('Invalid background request.');
  }
  switch (raw.type) {
    case 'getBootstrap':
      return { type: 'getBootstrap' };
    case 'saveProfile':
      return { type: 'saveProfile', input: parseSaveProfileInput(raw.input) };
    case 'importProfiles':
      return {
        type: 'importProfiles',
        content: requireString(raw.content, 'content'),
      };
    case 'deleteProfile':
      return {
        type: 'deleteProfile',
        profileId: requireNonEmptyString(raw.profileId, 'profileId'),
      };
    case 'saveSourceFile':
      return {
        type: 'saveSourceFile',
        name: requireNonEmptyString(raw.name, 'name'),
        content: requireString(raw.content, 'content'),
      };
    case 'deleteSourceFile':
      return {
        type: 'deleteSourceFile',
        sourceId: requireNonEmptyString(raw.sourceId, 'sourceId'),
      };
    case 'getFillReadiness':
      return { type: 'getFillReadiness' };
    case 'generateFills':
      return { type: 'generateFills', fields: parseFieldList(raw.fields) };
    default:
      throw invalid('Unknown background command.');
  }
}

function parseSaveProfileInput(raw: unknown): SaveProfileInput {
  if (!isRecord(raw)) {
    throw invalid('Profile input is required.');
  }
  const id = optionalText(raw.id, 'id');
  const baseUrl = optionalText(raw.baseUrl, 'baseUrl');
  const apiKey = optionalText(raw.apiKey, 'apiKey');
  return {
    name: text(raw.name, 'name'),
    provider: text(raw.provider, 'provider') as SaveProfileInput['provider'],
    modelId: text(raw.modelId, 'modelId'),
    ...(id !== undefined ? { id } : {}),
    ...(baseUrl !== undefined ? { baseUrl } : {}),
    ...(apiKey !== undefined ? { apiKey } : {}),
  };
}

function parseFieldList(raw: unknown): FieldDescriptor[] {
  if (!Array.isArray(raw)) {
    throw invalid('fields must be an array.');
  }
  return raw.map((entry, index) => parseField(entry, index));
}

function parseField(raw: unknown, index: number): FieldDescriptor {
  if (!isRecord(raw)) {
    throw invalid(`Field ${index} must be an object.`);
  }
  const fieldId = requireNonEmptyString(raw.fieldId, 'fieldId');
  if (typeof raw.kind !== 'string' || !FIELD_KINDS.includes(raw.kind as FieldKind)) {
    throw invalid(`Field ${fieldId} has an invalid kind.`);
  }
  if (typeof raw.label !== 'string') {
    throw invalid(`Field ${fieldId} must have a string label.`);
  }
  if (typeof raw.required !== 'boolean') {
    throw invalid(`Field ${fieldId} must have a boolean required flag.`);
  }
  const descriptor: FieldDescriptor = {
    fieldId,
    kind: raw.kind as FieldKind,
    label: raw.label,
    required: raw.required,
  };

  const stringProperties = [
    'inputType',
    'name',
    'placeholder',
    'autocomplete',
    'min',
    'max',
    'step',
    'pattern',
  ] as const;
  for (const property of stringProperties) {
    const value = raw[property];
    if (value === undefined) {
      continue;
    }
    if (typeof value !== 'string') {
      throw invalid(`Field ${fieldId}.${property} must be a string.`);
    }
    descriptor[property] = value;
  }

  const numberProperties = ['maxLength', 'minLength'] as const;
  for (const property of numberProperties) {
    const value = raw[property];
    if (value === undefined) {
      continue;
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw invalid(`Field ${fieldId}.${property} must be a finite number.`);
    }
    descriptor[property] = value;
  }

  if (raw.options !== undefined) {
    if (!Array.isArray(raw.options)) {
      throw invalid(`Field ${fieldId}.options must be an array.`);
    }
    descriptor.options = raw.options.map((option, optionIndex) => {
      if (
        !isRecord(option) ||
        typeof option.value !== 'string' ||
        typeof option.label !== 'string'
      ) {
        throw invalid(`Field ${fieldId} option ${optionIndex} is malformed.`);
      }
      return { value: option.value, label: option.label };
    });
  }
  return descriptor;
}

function text(value: unknown, field: string): string {
  if (value === undefined) {
    return '';
  }
  if (typeof value !== 'string') {
    throw invalid(`${field} must be a string.`);
  }
  return value;
}

function optionalText(value: unknown, field: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw invalid(`${field} must be a string.`);
  }
  return value;
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw invalid(`${field} is required.`);
  }
  return value;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw invalid(`${field} must be a string.`);
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(message: string): AppError {
  return new AppError('invalid-request', message);
}
