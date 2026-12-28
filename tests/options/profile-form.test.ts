import { beforeEach, describe, expect, it } from 'vitest';
import { ProfileForm } from '../../src/options/ProfileForm';
import type { ModelProfile } from '../../src/shared/contracts';
import { loadOptionsDom, optionsElement } from '../helpers/OptionsDom';

let form: ProfileForm;

const savedGemini: ModelProfile = {
  id: 'profile-1',
  name: 'Work Gemini',
  provider: 'gemini',
  modelId: 'gemini-2.5-flash',
  hasApiKey: true,
};

function selectProvider(value: 'gemini' | 'openai-compatible'): void {
  const select = optionsElement<HTMLSelectElement>('#profile-provider');
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

beforeEach(() => {
  loadOptionsDom();
  form = new ProfileForm(document);
});

describe('ProfileForm', () => {
  it('toggles the base URL field and key hints for Gemini and OpenAI-compatible providers', () => {
    const baseUrlRow = optionsElement('#profile-base-url-row');
    const baseUrl = optionsElement<HTMLInputElement>('#profile-base-url');
    const keyHint = optionsElement('#key-hint');
    expect(baseUrlRow.hidden).toBe(true);
    expect(keyHint.textContent).toMatch(/required for gemini/i);

    selectProvider('openai-compatible');
    expect(baseUrlRow.hidden).toBe(false);
    expect(keyHint.textContent).toMatch(/optional for openai-compatible/i);
    optionsElement<HTMLInputElement>('#profile-name').value = 'Local model';
    optionsElement<HTMLInputElement>('#profile-model-id').value = 'llama3.2';
    baseUrl.value = 'http://localhost:11434/v1';
    expect(form.createInput()).toEqual({
      name: 'Local model',
      provider: 'openai-compatible',
      modelId: 'llama3.2',
      baseUrl: 'http://localhost:11434/v1',
    });

    selectProvider('gemini');
    expect(baseUrlRow.hidden).toBe(true);
    expect(form.createInput()).toEqual({
      name: 'Local model',
      provider: 'gemini',
      modelId: 'llama3.2',
    });
  });

  it('masks a saved key on edit, preserves it when blank, and sends replacements only when entered', () => {
    form.load(savedGemini);
    const keyInput = optionsElement<HTMLInputElement>('#profile-api-key');
    const keyHint = optionsElement('#key-hint');
    expect(keyInput.value).toBe('');
    expect(keyInput.placeholder).toMatch(/^•+$/);
    expect(keyHint.textContent).toMatch(/leave this field blank to keep it/i);
    expect(form.createInput()).toEqual({
      id: 'profile-1',
      name: 'Work Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
    });

    keyInput.value = 'replacement-key';
    expect(form.createInput().apiKey).toBe('replacement-key');

    form.reset();
    expect(keyInput.value).toBe('');
    expect(keyInput.placeholder).toBe('');
    expect(form.createInput().id).toBeUndefined();
    expect(keyHint.textContent).toMatch(/required for gemini/i);
  });

  it('shows and clears field-level errors with aria-invalid and focuses the first invalid field', () => {
    form.showErrors({
      name: 'A profile with this display name already exists.',
      apiKey: 'API key is required for Gemini profiles.',
    });
    const nameInput = optionsElement<HTMLInputElement>('#profile-name');
    const keyInput = optionsElement<HTMLInputElement>('#profile-api-key');
    expect(optionsElement('#error-name').textContent).toContain('already exists');
    expect(optionsElement('#error-api-key').textContent).toContain('required');
    expect(nameInput.getAttribute('aria-invalid')).toBe('true');
    expect(keyInput.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(nameInput);

    form.clearErrors();
    expect(optionsElement('#error-name').textContent).toBe('');
    expect(nameInput.hasAttribute('aria-invalid')).toBe(false);
    expect(keyInput.hasAttribute('aria-invalid')).toBe(false);
  });
});
