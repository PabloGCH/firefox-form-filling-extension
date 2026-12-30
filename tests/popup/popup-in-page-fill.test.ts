import { beforeEach, describe, expect, it } from 'vitest';
import { PopupController } from '../../src/popup/PopupController';
import { PopupView } from '../../src/popup/PopupView';
import type { ContentState, FillSummary } from '../../src/shared/contracts';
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

const filledSummary: FillSummary = {
  status: 'success',
  filled: [
    { fieldId: 'f1', label: 'First name' },
    { fieldId: 'f2', label: 'Email' },
  ],
  skipped: [],
  rejected: [],
  finishedAt: 900,
};

function selectedState(overrides: Partial<ContentState> = {}): ContentState {
  return {
    mode: 'idle',
    hasSelection: true,
    selectionLabel: 'form#signup',
    ...overrides,
  };
}

async function openPopup(): Promise<PopupController> {
  const controller = new PopupController({ api: harness.api, view: new PopupView(document) });
  await controller.initialize();
  return controller;
}

beforeEach(() => {
  loadPopupDom();
  harness = createPopupHarness();
  harness.setBootstrap(readyBootstrap());
});

describe('PopupController in-page fill synchronization', () => {
  it('shows filling state when opened during an in-page fill', async () => {
    await openPopup();
    const port = harness.ports[harness.ports.length - 1];
    port.emitState(selectedState({ mode: 'filling' }));

    expect(element<HTMLFieldSetElement>('#controls').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(true);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(true);
    expect(element('#result').hidden).toBe(true);

    port.emitState(selectedState({ lastSummary: filledSummary }));
    expect(element<HTMLFieldSetElement>('#controls').hasAttribute('disabled')).toBe(false);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(false);
    expect(element('#result').hidden).toBe(false);
    expect(element('#result-title').textContent).toBe('Fill complete');
    expect(element('#result-filled').textContent).toBe('2 controls filled.');
  });

  it('restores the in-page fill summary when the popup is closed and reopened', async () => {
    await openPopup();
    harness.ports[0].emitState(selectedState({ lastSummary: filledSummary }));
    expect(element('#result-title').textContent).toBe('Fill complete');

    loadPopupDom();
    await openPopup();
    const reopenedPort = harness.ports[harness.ports.length - 1];
    reopenedPort.emitState(selectedState({ lastSummary: filledSummary }));

    expect(element('#result').hidden).toBe(false);
    expect(element('#result-title').textContent).toBe('Fill complete');
    expect(element('#result-filled').textContent).toBe('2 controls filled.');
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(false);
    expect(element<HTMLButtonElement>('#select-region').disabled).toBe(false);
  });
});
