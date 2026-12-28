import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PopupController } from '../../src/popup/PopupController';
import { PopupView } from '../../src/popup/PopupView';
import { element, loadPopupDom } from '../helpers/PopupDom';
import {
  createPopupHarness,
  emptyBootstrap,
  sampleProfile,
  sampleSource,
  type PopupHarness,
} from '../helpers/PopupHarness';

let harness: PopupHarness;

function readyBootstrap(): ReturnType<typeof emptyBootstrap> {
  const data = emptyBootstrap();
  data.files = [sampleSource];
  data.activeSourceId = sampleSource.id;
  data.profiles = [sampleProfile];
  data.activeModelId = sampleProfile.id;
  return data;
}

function createController(): PopupController {
  return new PopupController({ api: harness.api, view: new PopupView(document) });
}

async function initializeReady(): Promise<PopupController> {
  harness.setBootstrap(readyBootstrap());
  const controller = createController();
  await controller.initialize();
  return controller;
}

function click(selector: string): void {
  const target = element(selector);
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

function selectRegionInPage(): void {
  harness.ports[0].emitState({
    mode: 'idle',
    hasSelection: true,
    selectionLabel: 'form#signup',
  });
}

beforeEach(() => {
  loadPopupDom();
  harness = createPopupHarness();
});

describe('PopupController actions and prerequisites', () => {
  it('enables Fill only when idle, source, model, and selected region are present', async () => {
    await initializeReady();
    const fill = element<HTMLButtonElement>('#fill');
    const prerequisite = element('#prerequisite');

    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(false);
    expect(fill.disabled).toBe(true);
    expect(prerequisite.hidden).toBe(false);
    expect(prerequisite.textContent).toContain('Select a region');

    selectRegionInPage();
    expect(fill.disabled).toBe(false);
    expect(prerequisite.hidden).toBe(true);

    harness.ports[0].emitState({ mode: 'idle', hasSelection: false });
    expect(fill.disabled).toBe(true);
    expect(prerequisite.hidden).toBe(false);
    expect(prerequisite.textContent).toContain('Select a region');
  });

  it('sends startSelection, locks popup actions while selecting, and resumes when idle', async () => {
    await initializeReady();
    harness.setContentResponse({
      ok: true,
      data: { mode: 'selecting', hasSelection: false },
    });

    click('#select-region');
    await vi.waitFor(() =>
      expect(element('#status').textContent).toBe('Select a region on the page.'),
    );
    expect(harness.contentMessages).toEqual([{ type: 'startSelection' }]);
    expect(element<HTMLFieldSetElement>('#controls').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);

    click('#select-region');
    click('#fill');
    await Promise.resolve();
    expect(harness.contentMessages).toEqual([{ type: 'startSelection' }]);

    harness.ports[0].emitState({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });
    expect(element('#status').textContent).toBe('');
    expect(element<HTMLFieldSetElement>('#controls').disabled).toBe(false);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(false);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(false);
  });

  it('sends startFill, locks all controls while filling, and unlocks on completion', async () => {
    await initializeReady();
    selectRegionInPage();
    harness.setContentResponse({
      ok: true,
      data: { mode: 'filling', hasSelection: true, selectionLabel: 'form#signup' },
    });

    click('#fill');
    await vi.waitFor(() =>
      expect(element('#status').textContent).toBe('Filling the selected region…'),
    );
    expect(harness.contentMessages).toEqual([{ type: 'startFill' }]);
    expect(element<HTMLFieldSetElement>('#controls').disabled).toBe(true);
    expect(element<HTMLSelectElement>('#source-select').disabled).toBe(true);
    expect(element<HTMLSelectElement>('#model-select').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);

    click('#fill');
    click('#select-region');
    await Promise.resolve();
    expect(harness.contentMessages).toEqual([{ type: 'startFill' }]);

    harness.ports[0].emitState({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
      lastSummary: {
        status: 'success',
        filled: [{ fieldId: 'f1', label: 'Name' }],
        skipped: [],
        rejected: [],
        finishedAt: 123,
      },
    });
    expect(element('#controls').hasAttribute('disabled')).toBe(false);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(false);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(false);
    expect(element('#result').hidden).toBe(false);
    expect(element('#result-title').textContent).toBe('Fill complete');
  });

  it('shows action errors without leaving the popup locked', async () => {
    await initializeReady();
    selectRegionInPage();
    harness.setContentResponse({
      ok: false,
      error: { code: 'busy', message: 'Region selection is already active.' },
    });

    click('#select-region');
    await vi.waitFor(() =>
      expect(element('#status').textContent).toBe(
        'Region selection is already active.',
      ),
    );
    expect(element('#status').classList.contains('error')).toBe(true);
    expect(element<HTMLFieldSetElement>('#controls').disabled).toBe(false);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(false);

    harness.setContentResponse({
      ok: false,
      error: {
        code: 'network',
        message: 'Could not reach the model endpoint.',
      },
    });
    click('#fill');
    await vi.waitFor(() =>
      expect(element('#status').textContent).toBe('Could not reach the model endpoint.'),
    );
    expect(element('#status').classList.contains('error')).toBe(true);
    expect(harness.contentMessages).toEqual([
      { type: 'startSelection' },
      { type: 'startFill' },
    ]);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(false);
  });

  it('does not send Fill or Select Region requests on restricted or unready pages', async () => {
    harness.setActiveTab({ id: 9, url: 'about:addons' });
    await initializeReady();
    click('#select-region');
    click('#fill');
    await Promise.resolve();
    expect(harness.contentMessages).toEqual([]);
    expect(harness.executeScriptCalls).toEqual([]);
    expect(harness.connectCalls).toEqual([]);
  });
});
