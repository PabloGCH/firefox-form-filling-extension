import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OptionsController } from '../../src/options/OptionsController';
import { loadOptionsDom, optionsElement } from '../helpers/OptionsDom';
import { createOptionsHarness, type OptionsHarness } from '../helpers/OptionsHarness';

let harness: OptionsHarness;

async function initialize(): Promise<OptionsController> {
  const controller = new OptionsController({ api: harness.api });
  await controller.initialize();
  return controller;
}

function chooseFile(file: File): void {
  const input = optionsElement<HTMLInputElement>('#profile-import-input');
  input.files = [file] as unknown as FileList;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function profileItems(): HTMLLIElement[] {
  return Array.from(
    optionsElement<HTMLUListElement>('#profile-list').querySelectorAll<HTMLLIElement>('li'),
  );
}

beforeEach(() => {
  loadOptionsDom();
  harness = createOptionsHarness();
});

describe('OptionsController profile import', () => {
  it('opens the file picker from the import button and imports a JSON bundle', async () => {
    await harness.profiles.saveProfile({
      name: 'Gemini',
      provider: 'gemini',
      modelId: 'old-gemini',
      apiKey: 'old-secret',
    });
    await harness.profiles.saveProfile({
      name: 'Unrelated',
      provider: 'openai-compatible',
      modelId: 'llama3.2',
      baseUrl: 'http://localhost:11434/v1',
    });
    await initialize();
    const input = optionsElement<HTMLInputElement>('#profile-import-input');
    const clickSpy = vi.spyOn(input, 'click');
    optionsElement('#import-profiles').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
    expect(clickSpy).toHaveBeenCalledTimes(1);

    optionsElement<HTMLInputElement>('#profile-name').value = 'Draft';
    const secret = 'new-import-secret-key';
    const file = new File(
      [
        JSON.stringify({
          activeModel: 'Gemini',
          models: [
            {
              name: 'gemini',
              provider: 'openai',
              baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
              model: 'gemini-3.5-flash',
              apiKey: secret,
            },
            {
              name: 'New Model',
              provider: 'openai-compatible',
              baseUrl: 'http://127.0.0.1:8080/v1',
              model: 'new-model',
            },
          ],
        }),
      ],
      'profiles.json',
      { type: 'application/json' },
    );

    chooseFile(file);

    await vi.waitFor(() =>
      expect(optionsElement('#options-status').textContent).toBe(
        'Model profiles imported.',
      ),
    );
    const items = profileItems();
    expect(items).toHaveLength(3);
    expect(items.map((item) => item.querySelector('.profile-name')?.textContent)).toEqual([
      'gemini',
      'Unrelated',
      'New Model',
    ]);
    expect(items[0].textContent).toContain('Active model');
    expect(items[0].textContent).toContain('Active model');
    const profiles = await harness.profiles.listProfiles();
    const replaced = profiles.find((profile) => profile.name === 'gemini');
    const unrelated = profiles.find((profile) => profile.name === 'Unrelated');
    expect(replaced).toMatchObject({
      provider: 'openai-compatible',
      modelId: 'gemini-3.5-flash',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      hasApiKey: true,
    });
    expect(unrelated?.modelId).toBe('llama3.2');
    expect(await harness.profiles.getApiKey(replaced!.id)).toBe(secret);
    expect(await harness.settings.getActiveModelId()).toBe(replaced!.id);
    expect(document.documentElement.outerHTML).not.toContain(secret);
    expect(optionsElement('#options-status').textContent).not.toContain(secret);
    expect(optionsElement('#profile-editor').hidden).toBe(false);
    expect(optionsElement('#editor-title').textContent).toBe('Add model profile');
    expect(optionsElement<HTMLInputElement>('#profile-name').value).toBe('');
  });

  it('rejects unsupported, oversized, non-UTF-8, and malformed files without changing profiles', async () => {
    await harness.profiles.saveProfile({
      name: 'Existing',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'existing-key',
    });
    await initialize();
    const status = optionsElement('#options-status');

    chooseFile(new File(['{}'], 'profiles.txt', { type: 'text/plain' }));
    await vi.waitFor(() => expect(status.textContent).toBe('Choose a .json profile file.'));
    expect(status.classList.contains('error')).toBe(true);

    chooseFile(new File([new Uint8Array(1024 * 1024 + 1)], 'large.json'));
    await vi.waitFor(() =>
      expect(status.textContent).toBe('Profile file must be 1 MiB or smaller.'),
    );

    chooseFile(new File([new Uint8Array([0xc3, 0x28])], 'broken.json'));
    await vi.waitFor(() =>
      expect(status.textContent).toBe('Profile file is not valid UTF-8.'),
    );

    chooseFile(new File(['{'], 'malformed.json'));
    await vi.waitFor(() => expect(status.textContent).toContain('content:'));
    expect(await harness.profiles.listProfiles()).toHaveLength(1);
    expect(
      harness.backgroundMessages.filter(
        (message) => (message as { type?: string }).type === 'importProfiles',
      ),
    ).toHaveLength(1);
  });

  it('shows field-path validation errors without exposing API keys or changing settings', async () => {
    const existing = await harness.profiles.saveProfile({
      name: 'Existing',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'existing-key',
    });
    await harness.settings.setActiveModelId(existing.id);
    await initialize();
    const secret = 'should-never-leak-key';
    chooseFile(
      new File(
        [
          JSON.stringify({
            activeModel: 'Missing',
            models: [
              {
                name: 'Remote',
                provider: 'openai',
                baseUrl: 'http://models.example.com/v1',
                model: 'remote-model',
                apiKey: secret,
              },
            ],
          }),
        ],
        'profiles.json',
      ),
    );

    const status = optionsElement('#options-status');
    await vi.waitFor(() => expect(status.textContent).toContain('models[0].baseUrl'));
    expect(status.textContent).toContain('activeModel');
    expect(status.textContent).not.toContain(secret);
    expect(document.documentElement.outerHTML).not.toContain(secret);
    expect(status.classList.contains('error')).toBe(true);
    expect(await harness.profiles.listProfiles()).toHaveLength(1);
    expect(await harness.settings.getActiveModelId()).toBe(existing.id);
  });
});
