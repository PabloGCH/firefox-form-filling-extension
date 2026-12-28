import type { ModelProfile, ProviderType, SaveProfileInput } from '../shared/contracts';

export type ProfileFormField = 'name' | 'provider' | 'modelId' | 'baseUrl' | 'apiKey';

const FIELD_IDS: Record<ProfileFormField, string> = {
  name: 'profile-name',
  provider: 'profile-provider',
  modelId: 'profile-model-id',
  baseUrl: 'profile-base-url',
  apiKey: 'profile-api-key',
};

const ERROR_IDS: Record<ProfileFormField, string> = {
  name: 'error-name',
  provider: 'error-provider',
  modelId: 'error-model-id',
  baseUrl: 'error-base-url',
  apiKey: 'error-api-key',
};

const SAVED_KEY_HINT =
  'A key is saved. Leave this field blank to keep it, or enter a new key to replace it.';
const SAVED_KEY_PLACEHOLDER = '••••••••••••';

function requireElement<T extends HTMLElement>(root: Document, id: string): T {
  const element = root.getElementById(id);
  if (!element) {
    throw new Error(`Missing options element #${id}.`);
  }
  return element as T;
}

export class ProfileForm {
  private readonly form: HTMLFormElement;
  private readonly nameInput: HTMLInputElement;
  private readonly providerSelect: HTMLSelectElement;
  private readonly modelIdInput: HTMLInputElement;
  private readonly baseUrlRow: HTMLElement;
  private readonly baseUrlInput: HTMLInputElement;
  private readonly apiKeyInput: HTMLInputElement;
  private readonly keyHint: HTMLElement;
  private readonly errorElements: Record<ProfileFormField, HTMLElement>;
  private editingProfile: ModelProfile | null = null;

  constructor(root: Document = document) {
    this.form = requireElement(root, 'profile-form');
    this.nameInput = requireElement(root, 'profile-name');
    this.providerSelect = requireElement(root, 'profile-provider');
    this.modelIdInput = requireElement(root, 'profile-model-id');
    this.baseUrlRow = requireElement(root, 'profile-base-url-row');
    this.baseUrlInput = requireElement(root, 'profile-base-url');
    this.apiKeyInput = requireElement(root, 'profile-api-key');
    this.keyHint = requireElement(root, 'key-hint');
    this.errorElements = {
      name: requireElement(root, ERROR_IDS.name),
      provider: requireElement(root, ERROR_IDS.provider),
      modelId: requireElement(root, ERROR_IDS.modelId),
      baseUrl: requireElement(root, ERROR_IDS.baseUrl),
      apiKey: requireElement(root, ERROR_IDS.apiKey),
    };
    this.providerSelect.addEventListener('change', () => this.updateProviderState());
    this.updateProviderState();
  }

  bindSubmit(handler: (input: SaveProfileInput) => void | Promise<void>): void {
    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      void handler(this.createInput());
    });
  }

  reset(): void {
    this.editingProfile = null;
    this.form.reset();
    this.nameInput.value = '';
    this.providerSelect.value = 'gemini';
    this.modelIdInput.value = '';
    this.baseUrlInput.value = '';
    this.apiKeyInput.value = '';
    this.clearErrors();
    this.updateProviderState();
  }

  load(profile: ModelProfile): void {
    this.editingProfile = profile;
    this.clearErrors();
    this.nameInput.value = profile.name;
    this.providerSelect.value = profile.provider;
    this.modelIdInput.value = profile.modelId;
    this.baseUrlInput.value = profile.baseUrl ?? '';
    this.apiKeyInput.value = '';
    this.updateProviderState();
  }

  createInput(): SaveProfileInput {
    const provider = this.providerSelect.value as ProviderType;
    const input: SaveProfileInput = {
      ...(this.editingProfile ? { id: this.editingProfile.id } : {}),
      name: this.nameInput.value,
      provider,
      modelId: this.modelIdInput.value,
    };
    if (provider === 'openai-compatible') {
      input.baseUrl = this.baseUrlInput.value;
    }
    const apiKey = this.apiKeyInput.value;
    if (apiKey.trim() !== '') {
      input.apiKey = apiKey;
    }
    return input;
  }

  showErrors(fieldErrors: Record<string, string>): void {
    this.clearErrors();
    let firstInvalid: HTMLElement | null = null;
    for (const field of Object.keys(FIELD_IDS) as ProfileFormField[]) {
      const message = fieldErrors[field];
      if (!message) {
        continue;
      }
      const errorElement = this.errorElements[field];
      errorElement.textContent = message;
      const control = requireElement<HTMLElement>(this.form.ownerDocument, FIELD_IDS[field]);
      control.setAttribute('aria-invalid', 'true');
      if (!firstInvalid) {
        firstInvalid = control;
      }
    }
    firstInvalid?.focus();
  }

  clearErrors(): void {
    for (const field of Object.keys(FIELD_IDS) as ProfileFormField[]) {
      this.errorElements[field].textContent = '';
      requireElement(this.form.ownerDocument, FIELD_IDS[field]).removeAttribute('aria-invalid');
    }
  }

  private updateProviderState(): void {
    const provider = this.providerSelect.value as ProviderType;
    const hasSavedKey = this.editingProfile?.hasApiKey === true;
    this.baseUrlRow.hidden = provider !== 'openai-compatible';
    if (hasSavedKey) {
      this.apiKeyInput.placeholder = SAVED_KEY_PLACEHOLDER;
      this.keyHint.textContent = SAVED_KEY_HINT;
    } else if (provider === 'gemini') {
      this.apiKeyInput.placeholder = '';
      this.keyHint.textContent = 'Required for Gemini profiles.';
    } else {
      this.apiKeyInput.placeholder = '';
      this.keyHint.textContent = 'Optional for OpenAI-compatible profiles.';
    }
  }
}
