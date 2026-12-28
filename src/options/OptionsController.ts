import { isBackgroundResponse } from '../shared/BackgroundResponse';
import type {
  BootstrapData,
  ModelProfile,
  SaveProfileInput,
  SourceFileMetadata,
} from '../shared/contracts';
import type { OptionsBrowserApi } from './OptionsBrowserApi';
import { OptionsView, type OptionsEditorMode } from './OptionsView';
import { ProfileImportFileReader } from './ProfileImportFileReader';
import { SourceFileSettings } from './SourceFileSettings';

const INVALID_BOOTSTRAP_MESSAGE = 'The extension returned invalid settings data.';

export interface OptionsControllerOptions {
  api: OptionsBrowserApi;
  view?: OptionsView;
  document?: Document;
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

export class OptionsController {
  private readonly api: OptionsBrowserApi;
  private readonly view: OptionsView;
  private readonly importReader = new ProfileImportFileReader();
  private readonly sourceSettings: SourceFileSettings;
  private profiles: ModelProfile[] = [];
  private activeModelId: string | null = null;
  private sourceFiles: SourceFileMetadata[] = [];
  private activeSourceId: string | null = null;
  private statusText = '';
  private statusIsError = false;
  private editorMode: OptionsEditorMode = 'add';
  private editingProfileId: string | null = null;
  private initialized = false;

  constructor(options: OptionsControllerOptions) {
    this.api = options.api;
    this.view = options.view ?? new OptionsView(options.document ?? document);
    this.sourceSettings = new SourceFileSettings(this.api);
    this.view.bind({
      onEdit: (profileId) => this.openEditEditor(profileId),
      onDelete: (profileId) => this.deleteProfile(profileId),
      onSave: (input) => this.saveProfile(input),
      onReset: () => this.handleReset(),
      onImportFile: (file) => this.importProfiles(file),
      onUploadSourceFile: (file) => this.uploadSourceFile(file),
      onDeleteSourceFile: (sourceId) => this.deleteSourceFile(sourceId),
    });
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    this.initialized = true;
    await this.fetchBootstrap();
    this.render();
  }

  private async fetchBootstrap(): Promise<void> {
    try {
      const response = await this.api.runtime.sendMessage({ type: 'getBootstrap' });
      this.handleBootstrapResponse(response);
    } catch {
      this.setError('Could not load extension settings.');
    }
  }

  private handleBootstrapResponse(response: unknown): boolean {
    if (!isBackgroundResponse(response)) {
      this.setError(INVALID_BOOTSTRAP_MESSAGE);
      return false;
    }
    if (!response.ok) {
      this.setError(response.error.message);
      return false;
    }
    if (!isBootstrapData(response.data)) {
      this.setError(INVALID_BOOTSTRAP_MESSAGE);
      return false;
    }
    this.applyBootstrap(response.data);
    return true;
  }

  private applyBootstrap(data: BootstrapData): void {
    this.profiles = data.profiles;
    this.activeModelId = this.profiles.some((profile) => profile.id === data.activeModelId)
      ? data.activeModelId
      : null;
    this.sourceFiles = data.files;
    this.activeSourceId = this.sourceFiles.some((file) => file.id === data.activeSourceId)
      ? data.activeSourceId
      : null;
    if (
      this.editingProfileId !== null &&
      !this.profiles.some((profile) => profile.id === this.editingProfileId)
    ) {
      this.resetEditor();
    }
  }

  private openEditEditor(profileId: string): void {
    const profile = this.profiles.find((entry) => entry.id === profileId);
    if (!profile) {
      this.setError('Model profile was not found.');
      this.render();
      return;
    }
    this.editorMode = 'edit';
    this.editingProfileId = profile.id;
    this.view.form.load(profile);
    this.clearStatus();
    this.render();
  }

  private handleReset(): void {
    this.resetEditor();
    this.clearStatus();
    this.render();
  }

  private resetEditor(): void {
    this.editorMode = 'add';
    this.editingProfileId = null;
    this.view.form.reset();
  }

  private async saveProfile(input: SaveProfileInput): Promise<void> {
    let response: unknown;
    try {
      response = await this.api.runtime.sendMessage({ type: 'saveProfile', input });
    } catch {
      this.setError('Could not save the model profile.');
      this.render();
      return;
    }
    if (!this.handleBootstrapResponse(response)) {
      const fieldErrors = this.extractFieldErrors(response);
      if (fieldErrors) {
        this.view.form.showErrors(fieldErrors);
      }
      this.render();
      return;
    }
    this.resetEditor();
    this.setStatus('Model profile saved.');
    this.render();
  }

  private async importProfiles(file: File): Promise<void> {
    const fileResult = await this.importReader.read(file);
    if (!fileResult.ok) {
      this.setError(fileResult.message);
      this.render();
      return;
    }
    let response: unknown;
    try {
      response = await this.api.runtime.sendMessage({
        type: 'importProfiles',
        content: fileResult.content,
      });
    } catch {
      this.setError('Could not import model profiles.');
      this.render();
      return;
    }
    if (!this.handleBootstrapResponse(response)) {
      const fieldErrors = this.extractFieldErrors(response);
      if (fieldErrors && Object.keys(fieldErrors).length > 0) {
        this.setError(
          Object.entries(fieldErrors)
            .map(([field, message]) => `${field}: ${message}`)
            .join(' '),
        );
      }
      this.render();
      return;
    }
    this.resetEditor();
    this.setStatus('Model profiles imported.');
    this.render();
  }

  private async uploadSourceFile(file: File): Promise<void> {
    const result = await this.sourceSettings.upload(file);
    if (!result.ok) {
      this.setError(result.message);
      this.render();
      return;
    }
    if (!this.handleBootstrapResponse(result.response)) {
      this.render();
      return;
    }
    this.setStatus('Source file uploaded.');
    this.render();
  }

  private async deleteSourceFile(sourceId: string): Promise<void> {
    const result = await this.sourceSettings.delete(sourceId);
    if (!result.ok) {
      this.setError(result.message);
      this.render();
      return;
    }
    if (!this.handleBootstrapResponse(result.response)) {
      this.render();
      return;
    }
    this.setStatus('Source file deleted.');
    this.render();
  }

  private async deleteProfile(profileId: string): Promise<void> {
    let response: unknown;
    try {
      response = await this.api.runtime.sendMessage({ type: 'deleteProfile', profileId });
    } catch {
      this.setError('Could not delete the model profile.');
      this.render();
      return;
    }
    if (!this.handleBootstrapResponse(response)) {
      this.render();
      return;
    }
    if (this.editingProfileId === profileId) {
      this.resetEditor();
    }
    this.setStatus('Model profile deleted.');
    this.render();
  }

  private extractFieldErrors(response: unknown): Record<string, string> | null {
    if (!isBackgroundResponse(response) || response.ok) {
      return null;
    }
    return response.error.fieldErrors ?? null;
  }

  private setStatus(text: string): void {
    this.statusText = text;
    this.statusIsError = false;
  }

  private setError(text: string): void {
    this.statusText = text;
    this.statusIsError = true;
  }

  private clearStatus(): void {
    this.statusText = '';
    this.statusIsError = false;
  }

  private render(): void {
    this.view.render({
      profiles: this.profiles,
      activeModelId: this.activeModelId,
      sourceFiles: this.sourceFiles,
      activeSourceId: this.activeSourceId,
      statusText: this.statusText,
      statusIsError: this.statusIsError,
      editorMode: this.editorMode,
    });
  }
}
