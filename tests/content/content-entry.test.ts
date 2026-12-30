import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installContent } from '../../src/content/ContentEntry';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import { CONTENT_PORT_NAME } from '../../src/shared/ContentProtocol';
import { createContentHarness, createTestPort, postedState, type ContentHarness } from '../helpers/ContentEntryHarness';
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

describe('content entry point', () => {
  it('installs once per page and ignores re-injection attempts', async () => {
    const global = {};
    const harness = createContentHarness();
    const first = installContent(harness.api, { global });
    expect(first).not.toBeNull();
    expect(harness.messageListeners).toHaveLength(1);
    expect(harness.connectListeners).toHaveLength(1);

    expect(installContent(harness.api, { global })).toBeNull();
    expect(harness.messageListeners).toHaveLength(1);
    expect(harness.connectListeners).toHaveLength(1);
    expect(await harness.send({ type: 'getState' })).toEqual({
      ok: true,
      data: { mode: 'idle', hasSelection: false },
    });
  });

  it('routes content commands and returns typed errors', async () => {
    const harness = createContentHarness();
    installContent(harness.api, { global: {} });

    expect(await harness.send(null)).toMatchObject({
      ok: false,
      error: { code: 'invalid-request' },
    });
    expect(await harness.send({ type: 'unknown' })).toMatchObject({
      ok: false,
      error: { code: 'invalid-request' },
    });
    expect(await harness.send({ type: 'startFill' })).toMatchObject({
      ok: false,
      error: { code: 'selection-invalid' },
    });
    expect(await harness.send({ type: 'cancelSelection' })).toEqual({
      ok: true,
      data: { mode: 'idle', hasSelection: false },
    });
  });

  it('broadcasts state changes to named popup ports until they disconnect', async () => {
    document.body.innerHTML = '<form id="signup"><input name="email"></form>';
    const harness = createContentHarness();
    installContent(harness.api, { global: {} });
    const portA = createTestPort(CONTENT_PORT_NAME);
    const portB = createTestPort(CONTENT_PORT_NAME);
    const ignored = createTestPort('another-port');
    harness.connectListeners[0](portA);
    harness.connectListeners[0](portB);
    harness.connectListeners[0](ignored);

    expect(portA.posted).toEqual([
      { type: 'state', state: { mode: 'idle', hasSelection: false } },
    ]);
    expect(portB.posted).toHaveLength(1);
    expect(ignored.posted).toEqual([]);

    expect(await harness.send({ type: 'startSelection' })).toEqual({
      ok: true,
      data: { mode: 'selecting', hasSelection: false },
    });
    expect(postedState(portA, 1)).toEqual({ mode: 'selecting', hasSelection: false });
    expect(postedState(portB, 1)).toEqual({ mode: 'selecting', hasSelection: false });

    const form = document.querySelector('#signup') as HTMLElement;
    form.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(postedState(portA, 2)).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });
    expect(postedState(portB, 2)).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });

    portA.disconnect();
    expect(await harness.send({ type: 'startSelection' })).toEqual({
      ok: true,
      data: {
        mode: 'selecting',
        hasSelection: true,
        selectionLabel: 'form#signup',
      },
    });
    expect(portA.posted).toHaveLength(3);
    expect(portB.posted).toHaveLength(4);
    expect(postedState(portB, 3).mode).toBe('selecting');
    expect(await harness.send({ type: 'cancelSelection' })).toEqual({
      ok: true,
      data: {
        mode: 'idle',
        hasSelection: true,
        selectionLabel: 'form#signup',
      },
    });
    expect(portA.posted).toHaveLength(3);
    expect(portB.posted).toHaveLength(5);
  });

  it('requests readiness on selection and refreshes missing guidance on focus', async () => {
    document.body.innerHTML = '<form id="signup"><input name="email"></form>';
    const harness = createContentHarness();
    harness.setResponse('getFillReadiness', {
      ok: true,
      data: { ready: false, missing: ['source', 'model'] },
    });
    installContent(harness.api, { global: {} });
    await selectForm(harness, '#signup');

    await vi.waitFor(() =>
      expect(shadow().textContent).toContain(
        'Select a source file and model profile in Settings to fill.',
      ),
    );
    expect(barAction('fill').disabled).toBe(true);
    expect(harness.sentMessages[0]).toEqual({ type: 'getFillReadiness' });

    harness.setResponse('getFillReadiness', {
      ok: true,
      data: { ready: true, missing: [] },
    });
    window.dispatchEvent(new Event('focus'));
    await vi.waitFor(() => expect(barAction('fill').disabled).toBe(false));
    expect(harness.sentMessages).toHaveLength(2);
  });

  it('validates readiness response shape and falls back safely on failures', async () => {
    document.body.innerHTML = '<form id="signup"><input name="email"></form>';
    const harness = createContentHarness();
    installContent(harness.api, { global: {} });
    await selectForm(harness, '#signup');
    await vi.waitFor(() => expect(barAction('fill').disabled).toBe(false));

    harness.setResponse('getFillReadiness', {
      ok: true,
      data: { ready: true, missing: ['unknown'] },
    });
    window.dispatchEvent(new Event('focus'));
    await vi.waitFor(() =>
      expect(shadow().textContent).toContain('Could not check fill settings.'),
    );
    expect(barAction('fill').disabled).toBe(true);

    harness.setResponse('getFillReadiness', () =>
      Promise.reject(new Error('background unavailable')),
    );
    const before = harness.sentMessages.length;
    window.dispatchEvent(new Event('focus'));
    await vi.waitFor(() => expect(harness.sentMessages.length).toBe(before + 1));
    await vi.waitFor(() =>
      expect(shadow().textContent).toContain('Could not check fill settings.'),
    );
    expect(barAction('fill').disabled).toBe(true);
  });

  it('surfaces background fill errors as summaries without modifying controls', async () => {
    document.body.innerHTML = `
      <form id="form"><input id="name" name="fullName" placeholder="Name"></form>
    `;
    const harness = createContentHarness();
    harness.setResponse('generateFills', {
      ok: false,
      error: { code: 'network', message: 'Could not reach the model endpoint.' },
    });
    installContent(harness.api, { global: {}, extractor: createExtractor() });
    const port = createTestPort(CONTENT_PORT_NAME);
    harness.connectListeners[0](port);
    await selectForm(harness, '#form');
    await harness.send({ type: 'startFill' });

    await vi.waitFor(() => {
      const finalState = postedState(port, port.posted.length - 1);
      expect(finalState.mode).toBe('idle');
      expect(finalState.lastSummary).toMatchObject({
        status: 'error',
        filled: [],
        skipped: [],
        rejected: [],
        message: 'Could not reach the model endpoint.',
      });
    });
    expect((document.querySelector('#name') as HTMLInputElement).value).toBe('');
  });
});
