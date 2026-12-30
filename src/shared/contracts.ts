import type { ErrorPayload } from './errors';

export type ProviderType = 'gemini' | 'openai-compatible';

export interface ModelProfile {
  id: string;
  name: string;
  provider: ProviderType;
  modelId: string;
  baseUrl?: string;
  hasApiKey: boolean;
}

export interface SaveProfileInput {
  id?: string;
  name: string;
  provider: ProviderType;
  modelId: string;
  baseUrl?: string;
  apiKey?: string;
}

export interface SourceFileMetadata {
  id: string;
  name: string;
  extension: string;
  size: number;
  uploadedAt: string;
}

export interface SourceFileContent {
  id: string;
  text: string;
}

export type FieldKind = 'text' | 'textarea' | 'select' | 'checkbox' | 'radio-group';

export interface FieldOption {
  value: string;
  label: string;
}

export interface FieldDescriptor {
  fieldId: string;
  kind: FieldKind;
  inputType?: string;
  label: string;
  name?: string;
  placeholder?: string;
  autocomplete?: string;
  required: boolean;
  maxLength?: number;
  minLength?: number;
  min?: string;
  max?: string;
  step?: string;
  pattern?: string;
  options?: FieldOption[];
}

export interface FieldSnapshotBase {
  fieldId: string;
  descriptor: FieldDescriptor;
}

export interface ModelFillSuggestion {
  fieldId: string;
  value: unknown;
}

export interface FilledField {
  fieldId: string;
  label: string;
}

export interface FillIssue {
  fieldId?: string;
  label: string;
  reason: string;
}

export type FillOverallStatus = 'success' | 'partial' | 'error' | 'no-fields';

export interface FillSummary {
  status: FillOverallStatus;
  filled: FilledField[];
  skipped: FillIssue[];
  rejected: FillIssue[];
  message?: string;
  finishedAt: number;
}

export type ContentMode = 'idle' | 'selecting' | 'filling';

export interface ContentState {
  mode: ContentMode;
  hasSelection: boolean;
  selectionLabel?: string;
  lastSummary?: FillSummary;
}

export interface ContentPortMessage {
  type: 'state';
  state: ContentState;
}

export interface BootstrapData {
  files: SourceFileMetadata[];
  activeSourceId: string | null;
  profiles: ModelProfile[];
  activeModelId: string | null;
}

export type FillPrerequisite = 'source' | 'model';

export interface FillReadiness {
  ready: boolean;
  missing: FillPrerequisite[];
}

export interface BackgroundResponseData {
  getBootstrap: BootstrapData;
  saveProfile: BootstrapData;
  importProfiles: BootstrapData;
  deleteProfile: BootstrapData;
  saveSourceFile: BootstrapData;
  deleteSourceFile: BootstrapData;
  getFillReadiness: FillReadiness;
  generateFills: ModelFillSuggestion[];
}

export type BackgroundRequest =
  | { type: 'getBootstrap' }
  | { type: 'saveProfile'; input: SaveProfileInput }
  | { type: 'importProfiles'; content: string }
  | { type: 'deleteProfile'; profileId: string }
  | { type: 'saveSourceFile'; name: string; content: string }
  | { type: 'deleteSourceFile'; sourceId: string }
  | { type: 'getFillReadiness' }
  | { type: 'generateFills'; fields: FieldDescriptor[] };

export type BackgroundResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: ErrorPayload };

export type ContentRequest =
  | { type: 'getState' }
  | { type: 'startSelection' }
  | { type: 'cancelSelection' }
  | { type: 'startFill' };

export interface ContentResponseData {
  getState: ContentState;
  startSelection: ContentState;
  cancelSelection: ContentState;
  startFill: ContentState;
}

export type ContentResponse<T = ContentState> =
  | { ok: true; data: T }
  | { ok: false; error: ErrorPayload };

export interface ModelPrompt {
  system: string;
  user: string;
  responseSchema: Record<string, unknown>;
}
