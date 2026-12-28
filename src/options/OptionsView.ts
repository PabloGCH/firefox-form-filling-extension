import type { ModelProfile, SaveProfileInput, SourceFileMetadata } from '../shared/contracts';
import { ProfileForm } from './ProfileForm';

export type OptionsEditorMode = 'add' | 'edit';

export interface OptionsRenderState {
  profiles: ModelProfile[];
  activeModelId: string | null;
  sourceFiles: SourceFileMetadata[];
  activeSourceId: string | null;
  statusText: string;
  statusIsError: boolean;
  editorMode: OptionsEditorMode;
}

export interface OptionsViewHandlers {
  onEdit(profileId: string): void | Promise<void>;
  onDelete(profileId: string): void | Promise<void>;
  onSave(input: SaveProfileInput): void | Promise<void>;
  onReset(): void | Promise<void>;
  onImportFile(file: File): void | Promise<void>;
  onUploadSourceFile(file: File): void | Promise<void>;
  onDeleteSourceFile(sourceId: string): void | Promise<void>;
}

function requireElement<T extends HTMLElement>(root: Document, id: string): T {
  const element = root.getElementById(id);
  if (!element) {
    throw new Error(`Missing options element #${id}.`);
  }
  return element as T;
}

function providerLabel(profile: ModelProfile): string {
  return profile.provider === 'gemini' ? 'Gemini' : 'OpenAI-compatible';
}

export class OptionsView {
  readonly form: ProfileForm;
  private readonly documentRef: Document;
  private readonly status: HTMLParagraphElement;
  private readonly profilesEmpty: HTMLParagraphElement;
  private readonly profileList: HTMLUListElement;
  private readonly editorTitle: HTMLHeadingElement;
  private readonly resetButton: HTMLButtonElement;
  private readonly importButton: HTMLButtonElement;
  private readonly importInput: HTMLInputElement;
  private readonly sourceInput: HTMLInputElement;
  private readonly sourceEmpty: HTMLParagraphElement;
  private readonly sourceList: HTMLUListElement;
  private handlers: Partial<OptionsViewHandlers> = {};

  constructor(root: Document = document) {
    this.documentRef = root;
    this.form = new ProfileForm(root);
    this.status = requireElement(root, 'options-status');
    this.profilesEmpty = requireElement(root, 'profiles-empty');
    this.profileList = requireElement(root, 'profile-list');
    this.editorTitle = requireElement(root, 'editor-title');
    this.resetButton = requireElement(root, 'reset-profile');
    this.importButton = requireElement(root, 'import-profiles');
    this.importInput = requireElement(root, 'profile-import-input');
    this.sourceInput = requireElement(root, 'source-upload-input');
    this.sourceEmpty = requireElement(root, 'source-files-empty');
    this.sourceList = requireElement(root, 'source-file-list');
  }

  bind(handlers: Partial<OptionsViewHandlers>): void {
    this.handlers = handlers;
    this.resetButton.addEventListener('click', () => {
      void handlers.onReset?.();
    });
    this.importButton.addEventListener('click', () => {
      this.importInput.click();
    });
    this.importInput.addEventListener('change', () => {
      const file = this.importInput.files?.[0];
      this.importInput.value = '';
      if (file && handlers.onImportFile) {
        void handlers.onImportFile(file);
      }
    });
    this.sourceInput.addEventListener('change', () => {
      const file = this.sourceInput.files?.[0];
      this.sourceInput.value = '';
      if (file && handlers.onUploadSourceFile) {
        void handlers.onUploadSourceFile(file);
      }
    });
    this.form.bindSubmit((input) => {
      void handlers.onSave?.(input);
    });
  }

  render(state: OptionsRenderState): void {
    this.status.textContent = state.statusText;
    this.status.classList.toggle('error', state.statusIsError);
    this.profilesEmpty.hidden = state.profiles.length > 0;
    this.editorTitle.textContent =
      state.editorMode === 'edit' ? 'Edit model profile' : 'Add model profile';
    this.renderProfiles(state.profiles, state.activeModelId);
    this.renderSourceFiles(state.sourceFiles, state.activeSourceId);
  }

  private renderProfiles(profiles: ModelProfile[], activeModelId: string | null): void {
    const items = profiles.map((profile) =>
      this.createProfileItem(profile, profile.id === activeModelId),
    );
    this.profileList.replaceChildren(...items);
  }

  private createProfileItem(profile: ModelProfile, active: boolean): HTMLLIElement {
    const item = this.documentRef.createElement('li');
    item.className = 'profile-item';
    item.dataset.profileId = profile.id;

    const meta = this.documentRef.createElement('div');
    meta.className = 'profile-meta';
    const name = this.documentRef.createElement('span');
    name.className = 'profile-name';
    name.textContent = profile.name;
    const detail = this.documentRef.createElement('span');
    detail.className = 'profile-detail';
    detail.textContent = `${providerLabel(profile)} · ${profile.modelId}`;
    meta.append(name, detail);
    if (profile.provider === 'openai-compatible' && profile.baseUrl) {
      const endpoint = this.documentRef.createElement('span');
      endpoint.className = 'profile-detail';
      endpoint.textContent = `Endpoint: ${profile.baseUrl}`;
      meta.append(endpoint);
    }
    if (profile.hasApiKey) {
      const keyState = this.documentRef.createElement('span');
      keyState.className = 'profile-detail';
      keyState.textContent = 'API key saved';
      meta.append(keyState);
    }
    if (active) {
      const activeState = this.documentRef.createElement('span');
      activeState.className = 'profile-detail';
      activeState.textContent = 'Active model';
      meta.append(activeState);
    }

    const actions = this.documentRef.createElement('div');
    actions.className = 'profile-actions';
    const editButton = this.createButton('Edit', 'edit');
    editButton.addEventListener('click', () => {
      void this.handlers?.onEdit?.(profile.id);
    });
    const deleteButton = this.createButton('Delete', 'delete');
    deleteButton.addEventListener('click', () => {
      void this.handlers?.onDelete?.(profile.id);
    });
    actions.append(editButton, deleteButton);

    item.append(meta, actions);
    return item;
  }

  private renderSourceFiles(
    sourceFiles: SourceFileMetadata[],
    activeSourceId: string | null,
  ): void {
    this.sourceEmpty.hidden = sourceFiles.length > 0;
    const items = sourceFiles.map((file) =>
      this.createSourceFileItem(file, file.id === activeSourceId),
    );
    this.sourceList.replaceChildren(...items);
  }

  private createSourceFileItem(file: SourceFileMetadata, active: boolean): HTMLLIElement {
    const item = this.documentRef.createElement('li');
    item.className = 'profile-item';
    item.dataset.sourceId = file.id;

    const meta = this.documentRef.createElement('div');
    meta.className = 'profile-meta';
    const name = this.documentRef.createElement('span');
    name.className = 'profile-name';
    name.textContent = file.name;
    const detail = this.documentRef.createElement('span');
    detail.className = 'profile-detail';
    detail.textContent = `File size: ${file.size} bytes · Uploaded: ${file.uploadedAt}`;
    meta.append(name, detail);
    if (active) {
      const activeState = this.documentRef.createElement('span');
      activeState.className = 'profile-detail';
      activeState.textContent = 'Active source';
      meta.append(activeState);
    }

    const actions = this.documentRef.createElement('div');
    actions.className = 'profile-actions';
    const deleteButton = this.createButton('Delete', 'delete-source');
    deleteButton.addEventListener('click', () => {
      void this.handlers?.onDeleteSourceFile?.(file.id);
    });
    actions.append(deleteButton);
    item.append(meta, actions);
    return item;
  }

  private createButton(label: string, action: string): HTMLButtonElement {
    const button = this.documentRef.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.action = action;
    return button;
  }
}
