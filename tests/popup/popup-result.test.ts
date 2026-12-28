import { beforeEach, describe, expect, it, vi } from 'vitest';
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

function createController(): PopupController {
  return new PopupController({ api: harness.api, view: new PopupView(document) });
}

function selectedState(overrides: Partial<ContentState> = {}): ContentState {
  return {
    mode: 'idle',
    hasSelection: true,
    selectionLabel: 'form#signup',
    ...overrides,
  };
}

function click(selector: string): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  element(selector).dispatchEvent(event);
  return event;
}

async function initializeReady(): Promise<PopupController> {
  harness.setBootstrap(readyBootstrap());
  const controller = createController();
  await controller.initialize();
  return controller;
}

async function startFill(): Promise<void> {
  harness.ports[harness.ports.length - 1].emitState(selectedState());
  harness.setContentResponse({
    ok: true,
    data: selectedState({ mode: 'filling' }),
  });
  click('#fill');
  await vi.waitFor(() =>
    expect(harness.contentMessages.at(-1)).toEqual({ type: 'startFill' }),
  );
}

const partialSummary: FillSummary = {
  status: 'partial',
  filled: [
    { fieldId: 'f1', label: 'First name' },
    { fieldId: 'f2', label: 'Email' },
  ],
  skipped: [
    {
      fieldId: 'f3',
      label: 'Hidden field',
      reason: 'Control is no longer visible.',
    },
  ],
  rejected: [
    {
      fieldId: 'f4',
      label: 'Country',
      reason: 'Value is not an available option.',
    },
  ],
  finishedAt: 456,
};

beforeEach(() => {
  loadPopupDom();
  harness = createPopupHarness();
});

describe('PopupController result panel', () => {
  it('renders partial fill results with filled count and skipped/rejected reasons', async () => {
    await initializeReady();
    await startFill();
    harness.ports[0].emitState(selectedState({ lastSummary: partialSummary }));

    const result = element('#result');
    expect(result.hidden).toBe(false);
    expect(element('#result-title').textContent).toBe('Fill partially completed');
    expect(element('#result-filled').textContent).toBe('2 controls filled.');
    const message = element('#result-message');
    expect(message.hidden).toBe(true);
    expect(message.textContent).toBe('');
    const skipped = element<HTMLUListElement>('#result-skipped');
    const rejected = element<HTMLUListElement>('#result-rejected');
    expect(Array.from(skipped.children).map((item) => item.textContent)).toEqual([
      'Skipped: Hidden field — Control is no longer visible.',
    ]);
    expect(Array.from(rejected.children).map((item) => item.textContent)).toEqual([
      'Rejected: Country — Value is not an available option.',
    ]);
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(false);

    harness.setContentResponse({
      ok: true,
      data: selectedState({ mode: 'filling' }),
    });
    click('#fill');
    await vi.waitFor(() => {
      expect(harness.contentMessages).toHaveLength(2);
      expect(element('#result').hidden).toBe(true);
      expect(element('#status').textContent).toBe('Filling the selected region…');
    });
  });

  it('restores the last fill summary when the popup reopens', async () => {
    const summary: FillSummary = {
      status: 'success',
      filled: [
        { fieldId: 'f1', label: 'First name' },
        { fieldId: 'f2', label: 'Email' },
      ],
      skipped: [],
      rejected: [],
      finishedAt: 789,
    };
    const restoredState = selectedState({ lastSummary: summary });

    await initializeReady();
    harness.ports[0].emitState(restoredState);
    expect(element('#result').hidden).toBe(false);
    expect(element('#result-title').textContent).toBe('Fill complete');
    expect(element('#result-filled').textContent).toBe('2 controls filled.');

    loadPopupDom();
    const reopened = createController();
    await reopened.initialize();
    const reopenedPort = harness.ports[harness.ports.length - 1];
    reopenedPort.emitState(restoredState);

    expect(element('#result').hidden).toBe(false);
    expect(element('#result-title').textContent).toBe('Fill complete');
    expect(element('#result-filled').textContent).toBe('2 controls filled.');
    expect(element('#result-skipped').children).toHaveLength(0);
    expect(element('#result-rejected').children).toHaveLength(0);
  });

  it('shows fill failures with an options-page link', async () => {
    await initializeReady();
    await startFill();

    harness.ports[0].emitState(
      selectedState({
        lastSummary: {
          status: 'error',
          filled: [],
          skipped: [],
          rejected: [],
          message: 'Could not reach the model endpoint.',
          finishedAt: 101,
        },
      }),
    );

    expect(element('#result').hidden).toBe(false);
    expect(element('#result-title').textContent).toBe('Fill failed');
    expect(element('#result-filled').textContent).toBe('0 controls filled.');
    const message = element('#result-message');
    expect(message.hidden).toBe(false);
    expect(message.textContent).toBe('Could not reach the model endpoint.');
    expect(element<HTMLButtonElement>('#fill').disabled).toBe(false);

    const clickEvent = click('#options-link');
    await vi.waitFor(() => expect(harness.optionsOpened).toBe(1));
    expect(clickEvent.defaultPrevented).toBe(true);
  });
});
