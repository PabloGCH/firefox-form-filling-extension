import { isBackgroundResponse } from '../shared/BackgroundResponse';
import type {
  BootstrapData,
  ContentRequest,
  ContentState,
  ModelProfile,
  SourceFileMetadata,
} from '../shared/contracts';
import type { SettingsRepository } from '../shared/SettingsRepository';
import { SettingsRepository as SettingsStore } from '../shared/SettingsRepository';
import type { StorageAreaLike } from '../shared/StorageArea';
import type { PopupBrowserApi } from './PopupBrowserApi';
import { PopupContentSession } from './PopupContentSession';
import { buildPopupRenderState } from './PopupState';
import { PopupView } from './PopupView';

const INVALID_BOOTSTRAP_MESSAGE = 'The extension returned invalid startup data.';

export interface PopupControllerOptions {
  api: PopupBrowserApi;
  view?: PopupView;
  document?: Document;
  settings?: SettingsRepository;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBootstrapData(value: unknown): value is BootstrapData {
  if (!isRecord(value)) {
    return false;
  }
  return (
    Array.isArray(value.files) &&
    Array.isArray(value.profiles) &&
    (typeof value.activeSourceId === 'string' || value.activeSourceId === null) &&
    (typeof value.activeModelId === 'string' || value.activeModelId === null)
  );
}

export class PopupController {
  private readonly api: PopupBrowserApi;
  private readonly view: PopupView;
  private readonly settings: SettingsRepository;
  private readonly contentSession: PopupContentSession;
  private files: SourceFileMetadata[] = [];
  private activeSourceId: string | null = null;
  private profiles: ModelProfile[] = [];
  private activeModelId: string | null = null;
  private contentState: ContentState = { mode: 'idle', hasSelection: false };
  private pageMessage: string | null = null;
  private statusMessage: { text: string; isError: boolean } | null = null;
  private stateVersion = 0;
  private initialized = false;

  constructor(options: PopupControllerOptions) {
    this.api = options.api;
    this.contentSession = new PopupContentSession(options.api);
    this.view = options.view ?? new PopupView(options.document ?? document);
    const storage: StorageAreaLike = {
      get: (keys) => this.api.storage.local.get(keys),
      set: (items) => this.api.storage.local.set(items),
    };
    this.settings = options.settings ?? new SettingsStore(storage);
    this.view.bind({
      onSourceChange: (sourceId) => this.selectSource(sourceId),
      onModelChange: (modelId) => this.selectModel(modelId),
      onSelectRegion: () => this.startSelection(),
      onFill: () => this.startFill(),
      onOpenOptions: () => this.openOptionsPage(),
    });
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    this.initialized = true;
    await Promise.all([this.loadBootstrap(), this.connectToContent()]);
    this.render();
  }

  private async loadBootstrap(): Promise<void> {
    try {
      const response = await this.api.runtime.sendMessage({ type: 'getBootstrap' });
      if (!isBackgroundResponse(response)) {
        this.setError(INVALID_BOOTSTRAP_MESSAGE);
        return;
      }
      if (!response.ok) {
        this.setError(response.error.message);
        return;
      }
      if (!isBootstrapData(response.data)) {
        this.setError(INVALID_BOOTSTRAP_MESSAGE);
        return;
      }
      const data = response.data;
      this.files = data.files;
      this.profiles = data.profiles;
      const validSourceId = this.files.some((file) => file.id === data.activeSourceId)
        ? data.activeSourceId
        : null;
      if (validSourceId !== data.activeSourceId) {
        try {
          await this.settings.setActiveSourceId(null);
        } catch {
          this.setError('Could not reset the missing source file.');
        }
      }
      this.activeSourceId = validSourceId;
      const validModelId = this.profiles.some(
        (profile) => profile.id === data.activeModelId,
      )
        ? data.activeModelId
        : null;
      if (validModelId !== data.activeModelId) {
        try {
          await this.settings.setActiveModelId(null);
        } catch {
          this.setError('Could not reset the missing model profile.');
        }
      }
      this.activeModelId = validModelId;
    } catch {
      this.setError('Could not load extension settings.');
    }
  }

  private async selectSource(sourceId: string | null): Promise<void> {
    if (this.contentState.mode !== 'idle') {
      this.render();
      return;
    }
    if (sourceId !== null && !this.files.some((file) => file.id === sourceId)) {
      this.render();
      return;
    }
    try {
      await this.settings.setActiveSourceId(sourceId);
    } catch {
      this.setError('Could not save the selected source file.');
      this.render();
      return;
    }
    this.statusMessage = null;
    this.activeSourceId = sourceId;
    this.render();
  }

  private async selectModel(modelId: string | null): Promise<void> {
    if (this.contentState.mode !== 'idle') {
      this.render();
      return;
    }
    if (modelId !== null && !this.profiles.some((profile) => profile.id === modelId)) {
      this.render();
      return;
    }
    try {
      await this.settings.setActiveModelId(modelId);
    } catch {
      this.setError('Could not save the selected model profile.');
      this.render();
      return;
    }
    this.statusMessage = null;
    this.activeModelId = modelId;
    this.render();
  }

  private async startSelection(): Promise<void> {
    if (!this.createRenderState().canSelectRegion) {
      return;
    }
    await this.runContentAction({ type: 'startSelection' });
  }

  private async startFill(): Promise<void> {
    if (!this.createRenderState().canFill) {
      return;
    }
    await this.runContentAction({ type: 'startFill' });
  }

  private async runContentAction(request: ContentRequest): Promise<void> {
    const version = this.stateVersion;
    this.statusMessage = null;
    const response = await this.contentSession.send(request);
    if (!response.ok) {
      this.setError(response.error.message);
      this.render();
      return;
    }
    if (this.stateVersion === version) {
      this.contentState = response.data;
      this.pageMessage = null;
    }
    this.render();
  }

  private async connectToContent(): Promise<void> {
    await this.contentSession.connect({
      onState: (state) => {
        this.stateVersion += 1;
        this.contentState = state;
        this.pageMessage = null;
        this.render();
      },
      onUnavailable: (message) => {
        this.contentState = { mode: 'idle', hasSelection: false };
        this.pageMessage = message;
        this.render();
      },
    });
  }

  private async openOptionsPage(): Promise<void> {
    try {
      await this.api.runtime.openOptionsPage();
    } catch {
      this.setError('Could not open the settings page.');
      this.render();
    }
  }

  private setError(message: string): void {
    this.statusMessage = { text: message, isError: true };
  }

  private createRenderState() {
    return buildPopupRenderState({
      files: this.files,
      activeSourceId: this.activeSourceId,
      profiles: this.profiles,
      activeModelId: this.activeModelId,
      content: this.contentState,
      connected: this.contentSession.connected,
      tabId: this.contentSession.activeTabId,
      pageMessage: this.pageMessage,
      statusMessage: this.statusMessage,
    });
  }

  private render(): void {
    this.view.render(this.createRenderState());
  }
}
