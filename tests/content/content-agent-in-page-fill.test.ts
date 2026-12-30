import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentAgent } from '../../src/content/ContentAgent';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import type { FieldDescriptor, ModelFillSuggestion } from '../../src/shared/contracts';
import { AppError } from '../../src/shared/errors';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

let agent: ContentAgent | null = null;
let capturedRoot: ShadowRoot | null = null;
let requestFills: ReturnType<typeof vi.fn<(fields: FieldDescriptor[]) => Promise<ModelFillSuggestion[]>>>;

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
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createAgent(): ContentAgent {
  requestFills = vi.fn().mockResolvedValue([]);
  agent = new ContentAgent({
    document,
    extractor: new FieldExtractor({ probe: new FakeLayoutProbe() }),
    requestFills,
    requestReadiness: async () => ({ ready: true, missing: [] }),
  });
  return agent;
}

async function selectAndReady(instance: ContentAgent, selector = '#form'): Promise<void> {
  const form = document.querySelector(selector) as HTMLElement;
  instance.startSelection();
  form.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  await vi.waitFor(() =>
    expect((shadow().querySelector('[data-action="fill"]') as HTMLButtonElement).disabled).toBe(
      false,
    ),
  );
}

function button(action: string): HTMLButtonElement {
  return shadow().querySelector(`[data-action="${action}"]`) as HTMLButtonElement;
}

function captureAppError(run: () => unknown): AppError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error('Expected AppError');
}

beforeEach(() => {
  document.body.innerHTML = `
    <form id="form">
      <input id="name" placeholder="Full name" />
      <select id="country">
        <option value="">Choose</option>
        <option value="CA">Canada</option>
      </select>
      <input id="agree" type="checkbox" aria-label="Agree" />
    </form>
  `;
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

describe('ContentAgent in-page fill action', () => {
  it('fills from the action bar, shows progress and success summary, and updates popup state', async () => {
    const instance = createAgent();
    const pending = deferred<ModelFillSuggestion[]>();
    requestFills.mockReturnValueOnce(pending.promise);
    await selectAndReady(instance);

    button('fill').click();
    await vi.waitFor(() => expect(shadow().textContent).toContain('Filling…'));
    expect(button('fill').disabled).toBe(true);
    expect(button('change-region').disabled).toBe(true);
    expect(instance.getState().mode).toBe('filling');

    pending.resolve([{ fieldId: 'f1', value: 'Ada Lovelace' }]);
    await vi.waitFor(() => expect(shadow().textContent).toContain('Fill complete'));
    expect(shadow().textContent).toContain('1 control filled.');
    expect((document.querySelector('#name') as HTMLInputElement).value).toBe('Ada Lovelace');
    expect(button('fill').disabled).toBe(false);
    expect(button('change-region').disabled).toBe(false);
    expect(instance.getState().lastSummary).toMatchObject({
      status: 'success',
      filled: [{ fieldId: 'f1', label: 'Full name' }],
    });
  });

  it('shows partial results with skipped/rejected details in the action bar', async () => {
    const instance = createAgent();
    requestFills.mockResolvedValueOnce([
      { fieldId: 'f1', value: 'Ada Lovelace' },
      { fieldId: 'f2', value: 'NOT_AN_OPTION' },
    ]);
    await selectAndReady(instance);

    button('fill').click();
    await vi.waitFor(() => expect(shadow().textContent).toContain('Fill partially completed'));
    expect(shadow().textContent).toContain('1 control filled.');
    expect(shadow().textContent).toContain('Rejected: country');
    expect(instance.getState().lastSummary?.status).toBe('partial');
  });

  it('shows model errors in the bar and re-enables actions', async () => {
    const instance = createAgent();
    requestFills.mockRejectedValueOnce(new Error('Model unavailable'));
    await selectAndReady(instance);

    button('fill').click();
    await vi.waitFor(() => expect(shadow().textContent).toContain('Fill failed'));
    expect(shadow().textContent).toContain('Model unavailable');
    expect((document.querySelector('#name') as HTMLInputElement).value).toBe('');
    expect(button('fill').disabled).toBe(false);
    expect(instance.getState().lastSummary).toMatchObject({
      status: 'error',
      message: 'Model unavailable',
    });
  });

  it('reports no fillable fields without contacting the model', async () => {
    document.body.innerHTML = '<form id="form"><input id="disabled" disabled /></form>';
    const instance = createAgent();
    await selectAndReady(instance);

    button('fill').click();
    await vi.waitFor(() => expect(shadow().textContent).toContain('No fillable fields'));
    expect(requestFills).not.toHaveBeenCalled();
    expect(button('fill').disabled).toBe(false);
  });

  it('disables duplicate in-page Fill attempts and keeps controls locked while filling', async () => {
    const instance = createAgent();
    const pending = deferred<ModelFillSuggestion[]>();
    requestFills.mockReturnValueOnce(pending.promise);
    await selectAndReady(instance);

    button('fill').click();
    await vi.waitFor(() => expect(instance.getState().mode).toBe('filling'));
    const duplicate = captureAppError(() => instance.startFill());
    expect(duplicate.code).toBe('busy');
    expect(button('fill').disabled).toBe(true);
    expect(button('change-region').disabled).toBe(true);
    expect(button('dismiss').disabled).toBe(false);
    expect(requestFills).toHaveBeenCalledTimes(1);

    pending.resolve([]);
    await vi.waitFor(() => expect(instance.getState().mode).toBe('idle'));
    expect(button('fill').disabled).toBe(false);
  });

  it('hides the bar when the selected target disappears during a fill', async () => {
    const instance = createAgent();
    const pending = deferred<ModelFillSuggestion[]>();
    requestFills.mockReturnValueOnce(pending.promise);
    await selectAndReady(instance);

    button('fill').click();
    await vi.waitFor(() => expect(instance.getState().mode).toBe('filling'));
    (document.querySelector('#form') as HTMLElement).remove();
    await vi.waitFor(() =>
      expect(document.querySelector('[data-form-filler-action-bar]')).toBeNull(),
    );

    pending.resolve([{ fieldId: 'f1', value: 'Ada' }]);
    await vi.waitFor(() => expect(instance.getState().mode).toBe('idle'));
    expect(instance.getState().hasSelection).toBe(false);
  });
  it('updates the visible bar during a popup-initiated fill and retains the summary', async () => {
    const instance = createAgent();
    const pending = deferred<ModelFillSuggestion[]>();
    requestFills.mockReturnValueOnce(pending.promise);
    await selectAndReady(instance);

    instance.startFill();
    await vi.waitFor(() => expect(shadow().textContent).toContain('Filling…'));
    expect(button('fill').disabled).toBe(true);

    pending.resolve([{ fieldId: 'f1', value: 'Grace Hopper' }]);
    await vi.waitFor(() => expect(shadow().textContent).toContain('Fill complete'));
    expect(shadow().textContent).toContain('1 control filled.');
    expect(instance.getState().lastSummary).toMatchObject({
      status: 'success',
      filled: [{ fieldId: 'f1', label: 'Full name' }],
    });
  });
});
