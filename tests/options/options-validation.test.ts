import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OptionsController } from '../../src/options/OptionsController';
import { loadOptionsDom, optionsElement } from '../helpers/OptionsDom';
import { createOptionsHarness, type OptionsHarness } from '../helpers/OptionsHarness';

let harness: OptionsHarness;

function fillProfileForm(values: {
  name: string;
  provider: 'gemini' | 'openai-compatible';
  modelId: string;
  baseUrl?: string;
  apiKey?: string;
}): void {
  const provider = optionsElement<HTMLSelectElement>('#profile-provider');
  provider.value = values.provider;
  provider.dispatchEvent(new Event('change', { bubbles: true }));
  optionsElement<HTMLInputElement>('#profile-name').value = values.name;
  optionsElement<HTMLInputElement>('#profile-model-id').value = values.modelId;
  optionsElement<HTMLInputElement>('#profile-base-url').value = values.baseUrl ?? '';
  optionsElement<HTMLInputElement>('#profile-api-key').value = values.apiKey ?? '';
}

function submitProfileForm(): void {
  optionsElement('#profile-form').dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true }),
  );
}

async function initializeWithEditor(): Promise<void> {
  const controller = new OptionsController({ api: harness.api });
  await controller.initialize();
}

beforeEach(() => {
  loadOptionsDom();
  harness = createOptionsHarness();
});

describe('OptionsController profile validation', () => {
  it('shows a duplicate display-name error and leaves saved profiles unchanged', async () => {
    await harness.profiles.saveProfile({
      name: 'Work Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'existing-key',
    });
    await initializeWithEditor();
    fillProfileForm({
      name: ' work GEMINI ',
      provider: 'openai-compatible',
      modelId: 'llama3.2',
      baseUrl: 'http://localhost:11434/v1',
    });

    submitProfileForm();

    await vi.waitFor(() =>
      expect(optionsElement('#error-name').textContent).toMatch(/already exists/i),
    );
    expect(optionsElement('#profile-name').getAttribute('aria-invalid')).toBe('true');
    expect(optionsElement('#options-status').classList.contains('error')).toBe(true);
    expect(optionsElement('#profile-editor').hidden).toBe(false);
    expect(await harness.profiles.listProfiles()).toHaveLength(1);
  });

  it('shows a field error when a Gemini profile is saved without an API key', async () => {
    await initializeWithEditor();
    fillProfileForm({
      name: 'New Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
    });

    submitProfileForm();

    await vi.waitFor(() =>
      expect(optionsElement('#error-api-key').textContent).toMatch(/required/i),
    );
    expect(optionsElement('#profile-api-key').getAttribute('aria-invalid')).toBe('true');
    expect(optionsElement('#error-name').textContent).toBe('');
    expect(await harness.profiles.listProfiles()).toEqual([]);
    expect(optionsElement('#profile-editor').hidden).toBe(false);
  });

  it('rejects insecure remote HTTP and non-HTTP base URLs with a base URL error', async () => {
    await initializeWithEditor();
    fillProfileForm({
      name: 'Remote model',
      provider: 'openai-compatible',
      modelId: 'remote-model',
      baseUrl: 'http://models.example.com/v1',
    });
    submitProfileForm();
    await vi.waitFor(() =>
      expect(optionsElement('#error-base-url').textContent).toMatch(
        /plain http is only allowed/i,
      ),
    );
    expect(optionsElement('#profile-base-url').getAttribute('aria-invalid')).toBe('true');
    expect(await harness.profiles.listProfiles()).toEqual([]);

    fillProfileForm({
      name: 'Remote model',
      provider: 'openai-compatible',
      modelId: 'remote-model',
      baseUrl: 'ftp://models.example.com/v1',
    });
    submitProfileForm();
    await vi.waitFor(() =>
      expect(optionsElement('#error-base-url').textContent).toMatch(/http:\/\/ or https:\/\//i),
    );
    expect(await harness.profiles.listProfiles()).toEqual([]);
    expect(optionsElement('#profile-editor').hidden).toBe(false);
  });

  it('accepts a secure remote endpoint and keeps optional credentials write-only', async () => {
    await initializeWithEditor();
    fillProfileForm({
      name: 'Remote HTTPS',
      provider: 'openai-compatible',
      modelId: 'remote-model',
      baseUrl: 'https://models.example.com/v1',
      apiKey: 'remote-key-value',
    });

    submitProfileForm();

    await vi.waitFor(() =>
      expect(optionsElement('#profile-list').children).toHaveLength(1),
    );
    const profiles = await harness.profiles.listProfiles();
    expect(profiles).toEqual([
      {
        id: expect.any(String),
        name: 'Remote HTTPS',
        provider: 'openai-compatible',
        modelId: 'remote-model',
        baseUrl: 'https://models.example.com/v1',
        hasApiKey: true,
      },
    ]);
    expect(await harness.profiles.getApiKey(profiles[0].id)).toBe('remote-key-value');
    expect(optionsElement('#profile-editor').hidden).toBe(false);
    expect(optionsElement('#editor-title').textContent).toBe('Add model profile');
    expect(document.documentElement.outerHTML).not.toContain('remote-key-value');
  });
});
