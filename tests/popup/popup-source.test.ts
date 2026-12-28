import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PopupController } from '../../src/popup/PopupController';
import { PopupView } from '../../src/popup/PopupView';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { element, loadPopupDom } from '../helpers/PopupDom';
import {
  createPopupHarness,
  emptyBootstrap,
  sampleProfile,
  sampleSource,
  type PopupHarness,
} from '../helpers/PopupHarness';

const secondSource = {
  ...sampleSource,
  id: 'source-2',
  name: 'notes.txt',
  extension: '.txt',
};
let harness: PopupHarness;

function createController(target: PopupHarness = harness): PopupController {
  return new PopupController({
    api: target.api,
    view: new PopupView(document),
    settings: new SettingsRepository(target.storage),
  });
}

function bootstrapWith(
  files: typeof sampleSource[],
  activeSourceId: string | null,
): ReturnType<typeof emptyBootstrap> {
  const data = emptyBootstrap();
  data.files = files;
  data.activeSourceId = activeSourceId;
  data.profiles = [sampleProfile];
  data.activeModelId = sampleProfile.id;
  return data;
}

beforeEach(() => {
  loadPopupDom();
  harness = createPopupHarness();
});

describe('PopupController source files', () => {
  it('renders stored sources without an upload control and persists source selection', async () => {
    harness.setBootstrap(bootstrapWith([sampleSource, secondSource], sampleSource.id));
    await createController().initialize();

    expect(document.querySelector('#upload-input')).toBeNull();
    const sourceSelect = element<HTMLSelectElement>('#source-select');
    expect(Array.from(sourceSelect.options).map((option) => option.textContent)).toEqual([
      'Select source file',
      'profile.md',
      'notes.txt',
    ]);
    expect(sourceSelect.value).toBe(sampleSource.id);
    expect(sourceSelect.disabled).toBe(false);
    expect(element('#source-empty').hidden).toBe(true);

    sourceSelect.value = secondSource.id;
    sourceSelect.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() =>
      expect(harness.storage.data.settings).toEqual({
        activeSourceId: secondSource.id,
        activeModelId: null,
      }),
    );
    expect(sourceSelect.value).toBe(secondSource.id);
    expect(element('#status').textContent).toBe('');
    expect(harness.contentMessages).toEqual([]);
  });

  it('restores the persisted source selection when reopened', async () => {
    harness.storage.data.settings = {
      activeSourceId: secondSource.id,
      activeModelId: null,
    };
    harness.setBootstrap(bootstrapWith([sampleSource, secondSource], secondSource.id));
    await createController().initialize();

    const reopenedHarness = createPopupHarness(harness.storage);
    loadPopupDom();
    reopenedHarness.setBootstrap(
      bootstrapWith([sampleSource, secondSource], secondSource.id),
    );
    await createController(reopenedHarness).initialize();

    const reopenedSelect = element<HTMLSelectElement>('#source-select');
    expect(reopenedSelect.value).toBe(secondSource.id);
    expect(
      Array.from(reopenedSelect.options).find((option) => option.value === secondSource.id)
        ?.textContent,
    ).toBe('notes.txt');
    expect(reopenedHarness.contentMessages).toEqual([]);
  });

  it('falls back to no active source when the stored active file is missing', async () => {
    harness.storage.data.settings = {
      activeSourceId: 'missing-source',
      activeModelId: sampleProfile.id,
    };
    harness.setBootstrap(bootstrapWith([sampleSource], 'missing-source'));
    await createController().initialize();

    const sourceSelect = element<HTMLSelectElement>('#source-select');
    expect(sourceSelect.value).toBe('');
    expect(sourceSelect.disabled).toBe(false);
    expect(await new SettingsRepository(harness.storage).getActiveSourceId()).toBeNull();
    expect(harness.storage.data.settings).toEqual({
      activeSourceId: null,
      activeModelId: sampleProfile.id,
    });
    expect(element('#source-empty').hidden).toBe(false);
    expect(element('#source-empty').textContent).toBe('Select a source file.');
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
    expect(element('#prerequisite').textContent).toContain('Select a source file');
  });

  it('shows the no-files empty state directing users to Settings', async () => {
    harness.setBootstrap(emptyBootstrap());
    await createController().initialize();

    const sourceSelect = element<HTMLSelectElement>('#source-select');
    expect(sourceSelect.disabled).toBe(true);
    expect(Array.from(sourceSelect.options).map((option) => option.textContent)).toEqual([
      'No source files',
    ]);
    const sourceEmpty = element('#source-empty');
    expect(sourceEmpty.hidden).toBe(false);
    expect(sourceEmpty.textContent).toBe('Upload a source file in Settings.');
    expect(document.querySelector('#upload-input')).toBeNull();
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
    expect(element('#prerequisite').textContent).toContain(
      'Upload a source file in Settings',
    );
    expect(harness.contentMessages).toEqual([]);

    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    element('#options-link').dispatchEvent(click);
    await vi.waitFor(() => expect(harness.optionsOpened).toBe(1));
    expect(click.defaultPrevented).toBe(true);
  });
});
