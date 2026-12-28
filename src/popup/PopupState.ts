import type {
  ContentState,
  ModelProfile,
  SourceFileMetadata,
} from '../shared/contracts';
import type { PopupRenderState } from './PopupView';

export interface PopupStateInput {
  files: SourceFileMetadata[];
  activeSourceId: string | null;
  profiles: ModelProfile[];
  activeModelId: string | null;
  content: ContentState;
  connected: boolean;
  tabId: number | null;
  pageMessage: string | null;
  statusMessage: { text: string; isError: boolean } | null;
}

export function buildPopupRenderState(input: PopupStateInput): PopupRenderState {
  const {
    files,
    activeSourceId,
    profiles,
    activeModelId,
    content,
    connected,
    tabId,
    pageMessage,
    statusMessage,
  } = input;
  const busy = content.mode !== 'idle';
  const hasActiveSource =
    activeSourceId !== null && files.some((file) => file.id === activeSourceId);
  const hasActiveModel =
    activeModelId !== null && profiles.some((profile) => profile.id === activeModelId);

  const busyText =
    content.mode === 'selecting'
      ? 'Select a region on the page.'
      : content.mode === 'filling'
        ? 'Filling the selected region…'
        : null;
  const statusText = statusMessage?.text ?? busyText ?? pageMessage ?? '';
  const statusIsError =
    statusMessage?.isError ?? (busyText === null && pageMessage !== null);

  const sourceEmptyMessage =
    files.length === 0
      ? 'Upload a source file in Settings.'
      : hasActiveSource
        ? null
        : 'Select a source file.';
  const modelEmptyMessage =
    profiles.length === 0
      ? 'No models configured.'
      : hasActiveModel
        ? null
        : 'No model selected.';

  return {
    files,
    activeSourceId,
    profiles,
    activeModelId,
    content,
    busy,
    statusText,
    statusIsError,
    sourceEmptyMessage,
    modelEmptyMessage,
    showModelOptionsLink: modelEmptyMessage !== null,
    prerequisite: buildPrerequisite({
      busy,
      connected,
      files,
      hasActiveSource,
      profiles,
      hasActiveModel,
      hasSelection: content.hasSelection,
    }),
    canSelectSource: !busy && files.length > 0,
    canSelectModel: !busy && profiles.length > 0,
    canSelectRegion: !busy && connected && tabId !== null,
    canFill: !busy && connected && hasActiveSource && hasActiveModel && content.hasSelection,
  };
}

interface PrerequisiteInput {
  busy: boolean;
  connected: boolean;
  files: SourceFileMetadata[];
  hasActiveSource: boolean;
  profiles: ModelProfile[];
  hasActiveModel: boolean;
  hasSelection: boolean;
}

function buildPrerequisite(input: PrerequisiteInput): string | null {
  if (input.busy || !input.connected) {
    return null;
  }
  const missing: string[] = [];
  if (!input.hasActiveSource) {
    missing.push(
      input.files.length === 0
        ? 'Upload a source file in Settings to continue.'
        : 'Select a source file to continue.',
    );
  }
  if (!input.hasActiveModel) {
    missing.push(
      input.profiles.length === 0
        ? 'Configure a model in Settings to continue.'
        : 'Select a model profile to continue.',
    );
  }
  if (!input.hasSelection) {
    missing.push('Select a region on the page to continue.');
  }
  return missing.length > 0 ? missing.join(' ') : null;
}
