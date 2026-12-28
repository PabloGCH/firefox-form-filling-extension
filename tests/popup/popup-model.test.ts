import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PopupController } from '../../src/popup/PopupController';
import { PopupView } from '../../src/popup/PopupView';
import type { ModelProfile } from '../../src/shared/contracts';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { element, loadPopupDom } from '../helpers/PopupDom';
import {
  createPopupHarness,
  emptyBootstrap,
  sampleProfile,
  sampleSource,
  type PopupHarness,
} from '../helpers/PopupHarness';

const secondProfile: ModelProfile = {
  ...sampleProfile,
  id: 'model-2',
  name: 'Local model',
  provider: 'openai-compatible',
  modelId: 'local-model',
  baseUrl: 'http://localhost:11434',
  hasApiKey: false,
};

let harness: PopupHarness;

function createController(target: PopupHarness = harness): PopupController {
  return new PopupController({ api: target.api, view: new PopupView(document) });
}

function modelBootstrap(
  profiles: ModelProfile[],
  activeModelId: string | null,
): ReturnType<typeof emptyBootstrap> {
  const data = emptyBootstrap();
  data.files = [sampleSource];
  data.activeSourceId = sampleSource.id;
  data.profiles = profiles;
  data.activeModelId = activeModelId;
  return data;
}

beforeEach(() => {
  loadPopupDom();
  harness = createPopupHarness();
});

describe('PopupController model profiles', () => {
  it('persists the selected model and restores it after reopening', async () => {
    harness.setBootstrap(
      modelBootstrap([sampleProfile, secondProfile], sampleProfile.id),
    );
    await createController().initialize();
    const modelSelect = element<HTMLSelectElement>('#model-select');
    expect(modelSelect.value).toBe(sampleProfile.id);

    modelSelect.value = secondProfile.id;
    modelSelect.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(() =>
      expect(harness.storage.data.settings).toEqual({
        activeSourceId: null,
        activeModelId: secondProfile.id,
      }),
    );
    expect(modelSelect.value).toBe(secondProfile.id);
    expect(element('#model-empty').hidden).toBe(true);
    expect(element('#status').textContent).toBe('');

    const persisted = await new SettingsRepository(harness.storage).get();
    loadPopupDom();
    const reopenedHarness = createPopupHarness(harness.storage);
    reopenedHarness.setBootstrap(
      modelBootstrap([sampleProfile, secondProfile], persisted.activeModelId),
    );
    await createController(reopenedHarness).initialize();

    const reopenedSelect = element<HTMLSelectElement>('#model-select');
    expect(reopenedSelect.value).toBe(secondProfile.id);
    await expect(
      new SettingsRepository(harness.storage).getActiveModelId(),
    ).resolves.toBe(secondProfile.id);
  });

  it('restores the persisted active model supplied at bootstrap', async () => {
    harness.setBootstrap(modelBootstrap([sampleProfile, secondProfile], secondProfile.id));
    await createController().initialize();

    const modelSelect = element<HTMLSelectElement>('#model-select');
    expect(Array.from(modelSelect.options).map((option) => option.textContent)).toEqual([
      'Select model',
      'Gemini Flash',
      'Local model',
    ]);
    expect(modelSelect.value).toBe(secondProfile.id);
    expect(modelSelect.disabled).toBe(false);
    expect(element('#model-empty').hidden).toBe(true);
  });

  it('shows a disabled empty state with an options link when no models exist', async () => {
    harness.setBootstrap(modelBootstrap([], null));
    await createController().initialize();

    const modelSelect = element<HTMLSelectElement>('#model-select');
    expect(modelSelect.disabled).toBe(true);
    expect(Array.from(modelSelect.options).map((option) => option.textContent)).toEqual([
      'No models configured',
    ]);
    const modelEmpty = element('#model-empty');
    expect(modelEmpty.hidden).toBe(false);
    expect(element('#model-empty-text').textContent).toBe('No models configured.');
    const optionsLink = element<HTMLAnchorElement>('#model-options-link');
    expect(optionsLink.hidden).toBe(false);

    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    optionsLink.dispatchEvent(click);
    await vi.waitFor(() => expect(harness.optionsOpened).toBe(1));
    expect(click.defaultPrevented).toBe(true);
  });

  it('links to settings and explains when profiles exist but none is selected', async () => {
    harness.setBootstrap(modelBootstrap([sampleProfile, secondProfile], null));
    await createController().initialize();
    harness.ports[0].emitState({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });

    const modelSelect = element<HTMLSelectElement>('#model-select');
    expect(modelSelect.disabled).toBe(false);
    expect(modelSelect.value).toBe('');
    const modelEmpty = element('#model-empty');
    expect(modelEmpty.hidden).toBe(false);
    expect(element('#model-empty-text').textContent).toBe('No model selected.');
    expect(element<HTMLAnchorElement>('#model-options-link').hidden).toBe(false);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
    expect(element('#prerequisite').textContent).toContain('Select a model profile');
  });

  it('prevents filling when no model profile exists', async () => {
    harness.setBootstrap(modelBootstrap([], null));
    await createController().initialize();
    harness.ports[0].emitState({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });

    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
    const prerequisite = element('#prerequisite');
    expect(prerequisite.hidden).toBe(false);
    expect(prerequisite.textContent).toContain('Configure a model in Settings');
  });
});
