import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentAgent } from '../../src/content/ContentAgent';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import type { FillReadiness } from '../../src/shared/contracts';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

let agent: ContentAgent | null = null;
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function createAgent(
  requestReadiness: () => Promise<FillReadiness>,
): ContentAgent {
  agent = new ContentAgent({
    document,
    extractor: new FieldExtractor({ probe: new FakeLayoutProbe() }),
    requestFills: vi.fn().mockResolvedValue([]),
    requestReadiness,
  });
  return agent;
}

function selectForm(instance: ContentAgent, selector = '#signup'): void {
  const form = document.querySelector(selector) as HTMLElement;
  instance.startSelection();
  form.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

function bar(): HTMLElement | null {
  return document.querySelector('[data-form-filler-action-bar]');
}

function button(action: string): HTMLButtonElement {
  return shadow().querySelector(`[data-action="${action}"]`) as HTMLButtonElement;
}

beforeEach(() => {
  document.body.innerHTML = '<form id="signup"><input name="email"></form>';
  captureShadowRoots();
});

afterEach(() => {
  agent?.cancelSelection();
  agent = null;
  vi.restoreAllMocks();
  document
    .querySelectorAll('[data-form-filler-picker], [data-form-filler-action-bar]')
    .forEach((host) => host.remove());
  document.body.innerHTML = '';
});

describe('ContentAgent in-page action bar lifecycle', () => {
  it('shows a checking bar after selection and enables Fill when readiness succeeds', async () => {
    const pending = deferred<FillReadiness>();
    const instance = createAgent(vi.fn(() => pending.promise));
    const form = document.querySelector('#signup') as HTMLElement;

    selectForm(instance);

    expect(bar()).not.toBeNull();
    expect(shadow().textContent).toContain('Checking fill requirements…');
    expect(button('fill').disabled).toBe(true);
    expect(button('change-region').disabled).toBe(false);
    expect(button('dismiss').disabled).toBe(false);

    pending.resolve({ ready: true, missing: [] });
    await vi.waitFor(() =>
      expect(shadow().textContent).toContain('Region selected: form#signup'),
    );
    expect(button('fill').disabled).toBe(false);
    expect(instance.getState()).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });
    expect(form.isConnected).toBe(true);
  });

  it('shows missing-prerequisite guidance and ignores stale readiness responses', async () => {
    const first = deferred<FillReadiness>();
    const second = deferred<FillReadiness>();
    const requestReadiness = vi
      .fn<() => Promise<FillReadiness>>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const instance = createAgent(requestReadiness);

    selectForm(instance);
    const form = document.querySelector('#signup') as HTMLElement;
    instance.startSelection();
    expect(bar()).toBeNull();
    document.body.innerHTML = '<form id="other"><input name="other"></form>';
    const other = document.querySelector('#other') as HTMLElement;
    other.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    expect(requestReadiness).toHaveBeenCalledTimes(2);
    first.resolve({ ready: false, missing: ['source'] });
    await Promise.resolve();
    await Promise.resolve();
    expect(button('fill').disabled).toBe(true);
    expect(shadow().textContent).toContain('Checking fill requirements…');

    second.resolve({ ready: false, missing: ['source', 'model'] });
    await vi.waitFor(() =>
      expect(shadow().textContent).toContain(
        'Select a source file and model profile in Settings to fill.',
      ),
    );
    expect(button('fill').disabled).toBe(true);
    expect(button('change-region').disabled).toBe(false);
    expect(form.isConnected).toBe(false);
  });

  it('hides during selection, restores on cancel, and restores after Dismiss', async () => {
    const requestReadiness = vi.fn(async () => ({ ready: true, missing: [] }));
    const instance = createAgent(requestReadiness);
    selectForm(instance);
    await vi.waitFor(() => expect(button('fill').disabled).toBe(false));

    instance.startSelection();
    expect(bar()).toBeNull();
    expect(document.querySelector('[data-form-filler-picker]')).not.toBeNull();
    expect(instance.cancelSelection()).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });
    expect(requestReadiness).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(bar()).not.toBeNull());
    await vi.waitFor(() => expect(button('fill').disabled).toBe(false));

    button('dismiss').click();
    expect(bar()).toBeNull();
    expect(instance.getState()).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });

    instance.startSelection();
    instance.cancelSelection();
    await vi.waitFor(() => expect(bar()).not.toBeNull());
  });

  it('removes the bar and clears selection when the selected element disconnects', async () => {
    const instance = createAgent(async () => ({ ready: true, missing: [] }));
    selectForm(instance);
    await vi.waitFor(() => expect(bar()).not.toBeNull());
    const form = document.querySelector('#signup') as HTMLElement;

    form.remove();

    await vi.waitFor(() => expect(bar()).toBeNull());
    await vi.waitFor(() =>
      expect(instance.getState()).toEqual({ mode: 'idle', hasSelection: false }),
    );
  });

  it('refreshes readiness when the page window regains focus', async () => {
    const requestReadiness = vi
      .fn<() => Promise<FillReadiness>>()
      .mockResolvedValueOnce({ ready: true, missing: [] })
      .mockResolvedValueOnce({ ready: false, missing: ['model'] });
    const instance = createAgent(requestReadiness);
    selectForm(instance);
    await vi.waitFor(() => expect(button('fill').disabled).toBe(false));

    window.dispatchEvent(new Event('focus'));

    await vi.waitFor(() =>
      expect(shadow().textContent).toContain('Select a model profile in Settings to fill.'),
    );
    expect(requestReadiness).toHaveBeenCalledTimes(2);
    expect(button('fill').disabled).toBe(true);
  });
});
