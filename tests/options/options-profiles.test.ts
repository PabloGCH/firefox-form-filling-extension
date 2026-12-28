import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OptionsController } from '../../src/options/OptionsController';
import { loadOptionsDom, optionsElement } from '../helpers/OptionsDom';
import { createOptionsHarness, type OptionsHarness } from '../helpers/OptionsHarness';

let harness: OptionsHarness;

function createController(): OptionsController {
  return new OptionsController({ api: harness.api });
}

async function initialize(): Promise<OptionsController> {
  const controller = createController();
  await controller.initialize();
  return controller;
}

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
  if (values.baseUrl !== undefined) {
    optionsElement<HTMLInputElement>('#profile-base-url').value = values.baseUrl;
  }
  if (values.apiKey !== undefined) {
    optionsElement<HTMLInputElement>('#profile-api-key').value = values.apiKey;
  }
}

function submitProfileForm(): void {
  optionsElement('#profile-form').dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true }),
  );
}

function click(selector: string): void {
  optionsElement(selector).dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true }),
  );
}

function profileItems(): HTMLLIElement[] {
  return Array.from(
    optionsElement<HTMLUListElement>('#profile-list').querySelectorAll<HTMLLIElement>('li'),
  );
}

function expectBlankAddEditor(): void {
  expect(optionsElement('#profile-editor').hidden).toBe(false);
  expect(optionsElement('#editor-title').textContent).toBe('Add model profile');
  expect(optionsElement<HTMLInputElement>('#profile-name').value).toBe('');
  expect(optionsElement<HTMLInputElement>('#profile-model-id').value).toBe('');
}

beforeEach(() => {
  loadOptionsDom();
  harness = createOptionsHarness();
});

describe('OptionsController profile management', () => {
  it('lists sanitized profiles and never renders stored API keys', async () => {
    const secret = 'stored-gemini-secret-value';
    const profile = await harness.profiles.saveProfile({
      name: 'Work Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: secret,
    });
    await harness.settings.setActiveModelId(profile.id);

    await initialize();

    expect(optionsElement('#profiles-empty').hidden).toBe(true);
    expect(document.querySelector('#add-profile')).toBeNull();
    expect(optionsElement('#reset-profile').textContent).toBe('Reset');
    expectBlankAddEditor();
    const items = profileItems();
    expect(items).toHaveLength(1);
    expect(items[0].textContent).toContain('Work Gemini');
    expect(items[0].textContent).toContain('Gemini');
    expect(items[0].textContent).toContain('gemini-2.5-flash');
    expect(items[0].textContent).toContain('API key saved');
    expect(items[0].textContent).toContain('Active model');
    expect(document.documentElement.outerHTML).not.toContain(secret);
    expect(optionsElement<HTMLInputElement>('#profile-api-key').value).toBe('');
    expect(JSON.stringify(optionsElement('#profile-form').outerHTML)).not.toContain(secret);
    expect(harness.backgroundMessages).toEqual([{ type: 'getBootstrap' }]);
    expect(await harness.profiles.getApiKey(profile.id)).toBe(secret);
  });

  it('shows the empty state and creates local and remote OpenAI-compatible profiles', async () => {
    await initialize();
    expect(optionsElement('#profiles-empty').hidden).toBe(false);
    expect(profileItems()).toHaveLength(0);
    expectBlankAddEditor();

    fillProfileForm({
      name: 'Local Llama',
      provider: 'openai-compatible',
      modelId: 'llama3.2',
      baseUrl: 'http://127.0.0.1:11434/v1',
    });
    submitProfileForm();
    await vi.waitFor(() => expect(profileItems()).toHaveLength(1));
    expectBlankAddEditor();
    expect(optionsElement('#options-status').textContent).toBe('Model profile saved.');
    expect(optionsElement('#profiles-empty').hidden).toBe(true);
    const local = await harness.profiles.listProfiles();
    expect(local[0]).toMatchObject({
      name: 'Local Llama',
      provider: 'openai-compatible',
      baseUrl: 'http://127.0.0.1:11434/v1',
      hasApiKey: false,
    });

    const remoteSecret = 'remote-entered-secret';
    fillProfileForm({
      name: 'Remote Model',
      provider: 'openai-compatible',
      modelId: 'remote-model',
      baseUrl: 'https://models.example.com/v1',
      apiKey: remoteSecret,
    });
    submitProfileForm();
    await vi.waitFor(() => expect(profileItems()).toHaveLength(2));
    const saved = await harness.profiles.listProfiles();
    const remote = saved.find((profile) => profile.name === 'Remote Model');
    expect(remote).toMatchObject({
      provider: 'openai-compatible',
      baseUrl: 'https://models.example.com/v1',
      hasApiKey: true,
    });
    expect(await harness.profiles.getApiKey(remote!.id)).toBe(remoteSecret);
    expect(document.body.innerHTML).not.toContain(remoteSecret);
    expect(profileItems().map((item) => item.querySelector('.profile-name')?.textContent)).toEqual([
      'Local Llama',
      'Remote Model',
    ]);
    expect(
      harness.backgroundMessages.filter(
        (message) => (message as { type?: string }).type === 'saveProfile',
      ),
    ).toHaveLength(2);
  });

  it('edits a profile while preserving a blank key and replacing it when a new key is entered', async () => {
    const originalKey = 'original-secret-key';
    const created = await harness.profiles.saveProfile({
      name: 'Work Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: originalKey,
    });
    await initialize();

    click('[data-action="edit"]');
    expect(optionsElement('#editor-title').textContent).toBe('Edit model profile');
    const keyInput = optionsElement<HTMLInputElement>('#profile-api-key');
    expect(keyInput.value).toBe('');
    expect(keyInput.placeholder).toMatch(/^•+$/);
    expect(keyInput.placeholder).not.toBe(originalKey);
    expect(document.documentElement.outerHTML).not.toContain(originalKey);
    expect(optionsElement<HTMLInputElement>('#profile-name').value).toBe('Work Gemini');

    optionsElement<HTMLInputElement>('#profile-name').value = 'Renamed Gemini';
    optionsElement<HTMLInputElement>('#profile-model-id').value = 'gemini-2.5-pro';
    submitProfileForm();
    await vi.waitFor(() =>
      expect(profileItems()[0].querySelector('.profile-name')?.textContent).toBe(
        'Renamed Gemini',
      ),
    );
    expectBlankAddEditor();
    expect((await harness.profiles.getProfile(created.id))?.modelId).toBe('gemini-2.5-pro');
    expect(await harness.profiles.getApiKey(created.id)).toBe(originalKey);
    const blankEditMessage = harness.backgroundMessages.find(
      (message) => (message as { type?: string }).type === 'saveProfile',
    ) as { input: Record<string, unknown> };
    expect(blankEditMessage.input.id).toBe(created.id);
    expect('apiKey' in blankEditMessage.input).toBe(false);
    expect(JSON.stringify(harness.backgroundMessages)).not.toContain(originalKey);

    click('[data-action="edit"]');
    keyInput.value = 'replacement-secret-key';
    submitProfileForm();
    await vi.waitFor(async () =>
      expect(await harness.profiles.getApiKey(created.id)).toBe('replacement-secret-key'),
    );
    expectBlankAddEditor();
    expect(document.documentElement.outerHTML).not.toContain('replacement-secret-key');
    expect(await harness.profiles.getApiKey(created.id)).not.toBe(originalKey);
  });

  it('deleting the active profile clears the active model and resets its editor', async () => {
    const profile = await harness.profiles.saveProfile({
      name: 'Work Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'delete-me-key',
    });
    await harness.settings.setActiveModelId(profile.id);
    await initialize();
    click('[data-action="edit"]');
    expect(optionsElement('#editor-title').textContent).toBe('Edit model profile');

    click('[data-action="delete"]');

    await vi.waitFor(() => expect(profileItems()).toHaveLength(0));
    expect(optionsElement('#options-status').textContent).toBe('Model profile deleted.');
    expect(optionsElement('#profiles-empty').hidden).toBe(false);
    expectBlankAddEditor();
    expect(await harness.settings.getActiveModelId()).toBeNull();
    expect(await harness.profiles.listProfiles()).toEqual([]);
    expect(await harness.profiles.getApiKey(profile.id)).toBeNull();
    expect(harness.backgroundMessages).toContainEqual({
      type: 'deleteProfile',
      profileId: profile.id,
    });
  });

  it('resets editing without saving and keeps the editor visible', async () => {
    await initialize();
    optionsElement<HTMLInputElement>('#profile-name').value = 'Discarded';
    click('#reset-profile');
    expectBlankAddEditor();
    expect(optionsElement('#options-status').textContent).toBe('');
    expect(harness.backgroundMessages).toEqual([{ type: 'getBootstrap' }]);
  });
});
