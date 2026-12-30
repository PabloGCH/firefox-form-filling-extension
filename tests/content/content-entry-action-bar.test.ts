import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installContent } from '../../src/content/ContentEntry';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import { CONTENT_PORT_NAME } from '../../src/shared/ContentProtocol';
import {
  createContentHarness,
  createTestPort,
  postedState,
  type ContentHarness,
} from '../helpers/ContentEntryHarness';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

let capturedRoot: ShadowRoot | null = null;

function captureShadowRoots(): void {
  capturedRoot = null;
  const original = Element.prototype.attachShadow;
  vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (
    this: Element,
    init: ShadowRootInit,
  ) {
    const root = original.call(this, init);
    capturedRoot = root;
    return root;
  });
}

function shadow(): ShadowRoot {
  if (!capturedRoot) {
    throw new Error('No shadow root captured.');
  }
  return capturedRoot;
}

function barAction(action: string): HTMLButtonElement {
  return shadow().querySelector(`[data-action="${action}"]`) as HTMLButtonElement;
}

const createExtractor = (): FieldExtractor =>
  new FieldExtractor({ probe: new FakeLayoutProbe() });

async function selectForm(harness: ContentHarness, selector: string): Promise<void> {
  const form = document.querySelector(selector) as HTMLElement;
  expect(await harness.send({ type: 'startSelection' })).toMatchObject({ ok: true });
  form.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

beforeEach(() => {
  document.body.innerHTML = '';
  captureShadowRoots();
});

afterEach(() => {
  vi.restoreAllMocks();
  document
    .querySelectorAll('[data-form-filler-picker], [data-form-filler-action-bar]')
    .forEach((host) => host.remove());
  document.body.innerHTML = '';
});

describe('content entry action bar', () => {
  it('fills from the action bar, broadcasts states, and shows the summary', async () => {
    document.body.innerHTML = `
      <form id="form"><input id="name" name="fullName" placeholder="Name"></form>
    `;
    const harness = createContentHarness();
    harness.setResponse('generateFills', {
      ok: true,
      data: [{ fieldId: 'f1', value: 'Ada Lovelace' }],
    });
    installContent(harness.api, { global: {}, extractor: createExtractor() });
    const port = createTestPort(CONTENT_PORT_NAME);
    harness.connectListeners[0](port);
    await selectForm(harness, '#form');
    await vi.waitFor(() => expect(barAction('fill').disabled).toBe(false));

    barAction('fill').click();
    await vi.waitFor(() =>
      expect(harness.sentMessages.some((m) => (m as { type: string }).type === 'generateFills')).toBe(
        true,
      ),
    );
    const request = harness.sentMessages.find(
      (m) => (m as { type: string }).type === 'generateFills',
    ) as { type: string; fields: Array<Record<string, unknown>> };
    expect(request.fields).toHaveLength(1);
    expect(request.fields[0]).toMatchObject({ fieldId: 'f1', kind: 'text', label: 'Name' });
    expect(JSON.stringify(request.fields)).not.toContain('<input');

    await vi.waitFor(() =>
      expect((document.querySelector('#name') as HTMLInputElement).value).toBe('Ada Lovelace'),
    );
    await vi.waitFor(() => {
      expect(shadow().textContent).toContain('Fill complete');
      expect(postedState(port, port.posted.length - 1)).toMatchObject({
        mode: 'idle',
        hasSelection: true,
        lastSummary: { status: 'success', filled: [{ fieldId: 'f1', label: 'Name' }] },
      });
    });
    expect(port.posted.map((message) => (message as { state: { mode: string } }).state.mode)).toEqual(
      expect.arrayContaining(['filling', 'idle']),
    );
  });

  it('Dismiss preserves the selection and Change region restores the bar on cancel', async () => {
    document.body.innerHTML = '<form id="signup"><input name="email"></form>';
    const harness = createContentHarness();
    installContent(harness.api, { global: {} });
    const port = createTestPort(CONTENT_PORT_NAME);
    harness.connectListeners[0](port);
    await selectForm(harness, '#signup');
    await vi.waitFor(() => expect(barAction('fill').disabled).toBe(false));

    barAction('dismiss').click();
    expect(document.querySelector('[data-form-filler-action-bar]')).toBeNull();
    expect(await harness.send({ type: 'getState' })).toEqual({
      ok: true,
      data: { mode: 'idle', hasSelection: true, selectionLabel: 'form#signup' },
    });

    expect(await harness.send({ type: 'startSelection' })).toEqual({
      ok: true,
      data: { mode: 'selecting', hasSelection: true, selectionLabel: 'form#signup' },
    });
    expect(await harness.send({ type: 'cancelSelection' })).toEqual({
      ok: true,
      data: { mode: 'idle', hasSelection: true, selectionLabel: 'form#signup' },
    });
    await vi.waitFor(() => expect(document.querySelector('[data-form-filler-action-bar]')).not.toBeNull());
    await vi.waitFor(() => expect(barAction('fill').disabled).toBe(false));

    barAction('change-region').click();
    expect(await harness.send({ type: 'getState' })).toEqual({
      ok: true,
      data: { mode: 'selecting', hasSelection: true, selectionLabel: 'form#signup' },
    });
    expect(document.querySelector('[data-form-filler-action-bar]')).toBeNull();
    expect(postedState(port, port.posted.length - 1).mode).toBe('selecting');
    await harness.send({ type: 'cancelSelection' });
    await vi.waitFor(() => expect(document.querySelector('[data-form-filler-action-bar]')).not.toBeNull());
  });

});
