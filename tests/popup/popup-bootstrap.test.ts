import { beforeEach, describe, expect, it } from 'vitest';
import { PopupController } from '../../src/popup/PopupController';
import { PopupView } from '../../src/popup/PopupView';
import { CONTENT_PORT_NAME } from '../../src/shared/ContentProtocol';
import { element, loadPopupDom } from '../helpers/PopupDom';
import {
  createPopupHarness,
  emptyBootstrap,
  sampleProfile,
  sampleSource,
  type PopupHarness,
} from '../helpers/PopupHarness';

let harness: PopupHarness;

function createController(): PopupController {
  return new PopupController({ api: harness.api, view: new PopupView(document) });
}

function optionValues(select: HTMLSelectElement): string[] {
  return Array.from(select.options).map((option) => option.value);
}

function optionLabels(select: HTMLSelectElement): string[] {
  return Array.from(select.options).map((option) => option.textContent ?? '');
}

beforeEach(() => {
  loadPopupDom();
  harness = createPopupHarness();
});

describe('PopupController bootstrap', () => {
  it('injects the content script, connects a named port, and renders bootstrap data', async () => {
    const data = emptyBootstrap();
    data.files = [
      sampleSource,
      { ...sampleSource, id: 'source-2', name: 'notes.txt' },
    ];
    data.profiles = [sampleProfile];
    data.activeSourceId = 'source-2';
    data.activeModelId = sampleProfile.id;
    harness.setBootstrap(data);

    await createController().initialize();

    expect(harness.executeScriptCalls).toEqual([
      { target: { tabId: 7 }, files: ['content.js'] },
    ]);
    expect(harness.connectCalls).toEqual([
      { tabId: 7, name: CONTENT_PORT_NAME },
    ]);
    expect(harness.backgroundMessages).toEqual([{ type: 'getBootstrap' }]);
    expect(harness.contentMessages).toEqual([]);

    const sourceSelect = element<HTMLSelectElement>('#source-select');
    expect(optionValues(sourceSelect)).toEqual(['', 'source-1', 'source-2']);
    expect(optionLabels(sourceSelect)).toEqual([
      'Select source file',
      'profile.md',
      'notes.txt',
    ]);
    expect(sourceSelect.value).toBe('source-2');
    expect(sourceSelect.disabled).toBe(false);

    const modelSelect = element<HTMLSelectElement>('#model-select');
    expect(optionValues(modelSelect)).toEqual(['', 'model-1']);
    expect(optionLabels(modelSelect)).toEqual(['Select model', 'Gemini Flash']);
    expect(modelSelect.value).toBe('model-1');
    expect(modelSelect.disabled).toBe(false);

    expect(element('#source-empty').hidden).toBe(true);
    expect(element('#model-empty').hidden).toBe(true);
    expect(document.querySelector('#upload-input')).toBeNull();
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(false);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
    expect(element('#result').hidden).toBe(true);

    const prerequisite = element('#prerequisite');
    expect(prerequisite.hidden).toBe(false);
    expect(prerequisite.textContent).toContain('Select a region');
  });

  it('shows a restricted-page error without injecting or connecting', async () => {
    const data = emptyBootstrap();
    data.files = [sampleSource];
    data.profiles = [sampleProfile];
    data.activeSourceId = sampleSource.id;
    data.activeModelId = sampleProfile.id;
    harness.setBootstrap(data);
    harness.setActiveTab({ id: 4, url: 'about:preferences' });

    await createController().initialize();

    expect(harness.executeScriptCalls).toEqual([]);
    expect(harness.connectCalls).toEqual([]);
    expect(harness.contentMessages).toEqual([]);
    expect(harness.ports).toEqual([]);

    const status = element('#status');
    expect(status.classList.contains('error')).toBe(true);
    expect(status.textContent).toMatch(/restricted pages/i);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
    expect(element('#prerequisite').hidden).toBe(true);
    expect(document.querySelector('#upload-input')).toBeNull();
    expect(element<HTMLSelectElement>('#source-select').disabled).toBe(false);
    expect(element<HTMLSelectElement>('#model-select').disabled).toBe(false);
  });

  it('handles missing tabs and executeScript failures as unavailable pages', async () => {
    harness.setActiveTab(null);
    await createController().initialize();
    expect(harness.executeScriptCalls).toEqual([]);
    expect(element('#status').textContent).toMatch(/restricted pages/i);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(true);

    loadPopupDom();
    harness = createPopupHarness();
    harness.setExecuteScriptError(new Error('Injection denied'));
    await createController().initialize();

    expect(harness.executeScriptCalls).toHaveLength(1);
    expect(harness.connectCalls).toEqual([]);
    expect(harness.ports).toEqual([]);
    const status = element('#status');
    expect(status.classList.contains('error')).toBe(true);
    expect(status.textContent).toMatch(/cannot access this page/i);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
  });

  it('surfaces background bootstrap failures without enabling fill', async () => {
    harness.setBootstrapResponse({
      ok: false,
      error: { code: 'storage', message: 'Could not read extension storage.' },
    });

    await createController().initialize();

    const status = element('#status');
    expect(status.classList.contains('error')).toBe(true);
    expect(status.textContent).toBe('Could not read extension storage.');
    expect(element<HTMLSelectElement>('#source-select').disabled).toBe(true);
    expect(element<HTMLSelectElement>('#model-select').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
    expect(element('#source-empty').hidden).toBe(false);
    expect(element('#model-empty').hidden).toBe(false);
  });

  it('disables every popup control while selecting or filling and restores them when idle', async () => {
    const data = emptyBootstrap();
    data.files = [sampleSource];
    data.profiles = [sampleProfile];
    data.activeSourceId = sampleSource.id;
    data.activeModelId = sampleProfile.id;
    harness.setBootstrap(data);
    await createController().initialize();
    const port = harness.ports[0];
    const controls = element<HTMLFieldSetElement>('#controls');
    const source = element<HTMLSelectElement>('#source-select');
    const model = element<HTMLSelectElement>('#model-select');
    const selectRegion = element<HTMLButtonElement>('#select-region');
    const fill = element<HTMLButtonElement>('#fill');

    const assertAllDisabled = (): void => {
      expect(controls.disabled).toBe(true);
      expect(source.disabled).toBe(true);
      expect(model.disabled).toBe(true);
      expect(selectRegion.disabled).toBe(true);
      expect(fill.disabled).toBe(true);
    };

    port.emitState({ mode: 'selecting', hasSelection: false });
    assertAllDisabled();
    expect(element('#status').textContent).toBe('Select a region on the page.');
    expect(element('#status').classList.contains('error')).toBe(false);
    expect(element('#prerequisite').hidden).toBe(true);

    port.emitState({ mode: 'filling', hasSelection: true });
    assertAllDisabled();
    expect(element('#status').textContent).toBe('Filling the selected region…');

    port.emitState({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });

    expect(controls.disabled).toBe(false);
    expect(source.disabled).toBe(false);
    expect(model.disabled).toBe(false);
    expect(selectRegion.disabled).toBe(false);
    expect(fill.disabled).toBe(false);
    expect(element('#status').textContent).toBe('');
    expect(element('#prerequisite').hidden).toBe(true);
  });

  it('ignores malformed port messages and handles a disconnected port', async () => {
    await createController().initialize();
    const port = harness.ports[0];
    const status = element('#status');
    port.emitState({ mode: 'selecting', hasSelection: false });
    expect(status.textContent).toBe('Select a region on the page.');

    port.emitRaw({ type: 'state', state: { mode: 'broken' } });
    port.emitRaw({ type: 'other', state: { mode: 'idle', hasSelection: false } });
    port.emitRaw(null);
    expect(status.textContent).toBe('Select a region on the page.');

    port.emitDisconnect();
    expect(status.classList.contains('error')).toBe(true);
    expect(status.textContent).toMatch(/connection to this page was lost/i);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
  });
});
