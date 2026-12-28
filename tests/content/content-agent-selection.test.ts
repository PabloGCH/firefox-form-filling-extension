import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentAgent } from '../../src/content/ContentAgent';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import type {
  ContentState,
  FieldDescriptor,
  ModelFillSuggestion,
} from '../../src/shared/contracts';
import { AppError } from '../../src/shared/errors';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

let probe: FakeLayoutProbe;
let extractor: FieldExtractor;
let agent: ContentAgent | null = null;

function createFillsMock() {
  return vi.fn<(fields: FieldDescriptor[]) => Promise<ModelFillSuggestion[]>>();
}

let requestFills: ReturnType<typeof createFillsMock>;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createAgent(onStateChange?: (state: ContentState) => void): ContentAgent {
  probe = new FakeLayoutProbe();
  extractor = new FieldExtractor({ probe });
  requestFills = createFillsMock().mockResolvedValue([]);
  agent = new ContentAgent({
    document,
    extractor,
    requestFills,
    onStateChange,
  });
  return agent;
}

function pageClick(target: Element): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

function selectTarget(instance: ContentAgent, target: Element): ContentState {
  instance.startSelection();
  pageClick(target);
  return instance.getState();
}

function captureAppError(run: () => unknown): AppError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error('Expected an AppError to be thrown.');
}

beforeEach(() => {
  document.body.innerHTML = `
    <form id="signup"><input name="email" placeholder="Email" /></form>
    <section id="second"></section>
  `;
});

afterEach(() => {
  agent?.cancelSelection();
  agent = null;
  document
    .querySelectorAll('[data-form-filler-picker]')
    .forEach((host) => host.remove());
  document.body.innerHTML = '';
});

describe('ContentAgent selection state', () => {
  it('starts idle, notifies listeners, and exposes serializable snapshots', () => {
    const states: ContentState[] = [];
    const instance = createAgent((state) => states.push(state));

    const initial = instance.getState();
    expect(initial).toEqual({ mode: 'idle', hasSelection: false });
    expect(Object.keys(initial).sort()).toEqual(['hasSelection', 'mode']);

    const selecting = instance.startSelection();
    expect(selecting).toEqual({ mode: 'selecting', hasSelection: false });
    expect(document.querySelector('[data-form-filler-picker]')).not.toBeNull();

    const form = document.querySelector('#signup') as HTMLElement;
    let pageClicks = 0;
    form.addEventListener('click', () => {
      pageClicks += 1;
    });
    const click = pageClick(form);
    expect(click.defaultPrevented).toBe(true);
    expect(pageClicks).toBe(0);

    const selected = instance.getState();
    expect(selected).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });
    expect(Object.keys(selected).sort()).toEqual([
      'hasSelection',
      'mode',
      'selectionLabel',
    ]);
    expect(JSON.parse(JSON.stringify(selected))).toEqual(selected);
    expect(document.querySelector('[data-form-filler-picker]')).toBeNull();
    expect(states.map((state) => state.mode)).toEqual(['selecting', 'idle']);
    expect(states[1].selectionLabel).toBe('form#signup');
  });

  it('replaces the stored target when another region is selected', () => {
    const instance = createAgent();
    const form = document.querySelector('#signup') as HTMLElement;
    const section = document.querySelector('#second') as HTMLElement;

    expect(selectTarget(instance, form).selectionLabel).toBe('form#signup');
    const replaced = selectTarget(instance, section);
    expect(replaced).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'section#second',
    });

    document.body.innerHTML = '<div aria-label="Custom region"></div>';
    const labelled = document.querySelector('[aria-label]') as HTMLElement;
    expect(selectTarget(instance, labelled).selectionLabel).toBe('Custom region');
  });

  it('rejects duplicate selection starts while selection is active', () => {
    const instance = createAgent();
    instance.startSelection();

    const error = captureAppError(() => instance.startSelection());
    expect(error.code).toBe('busy');
    expect(error.message).toContain('already active');
    expect(instance.getState().mode).toBe('selecting');
    expect(document.querySelectorAll('[data-form-filler-picker]')).toHaveLength(1);

    expect(instance.cancelSelection().mode).toBe('idle');
    expect(document.querySelector('[data-form-filler-picker]')).toBeNull();
  });

  it('cancels selection with Escape or cancelSelection without changing the target', () => {
    const instance = createAgent();
    const form = document.querySelector('#signup') as HTMLElement;
    selectTarget(instance, form);

    instance.startSelection();
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(instance.getState()).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });
    expect(document.querySelector('[data-form-filler-picker]')).toBeNull();

    instance.startSelection();
    expect(instance.cancelSelection()).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });
    expect(instance.cancelSelection().mode).toBe('idle');
    expect(instance.getState().selectionLabel).toBe('form#signup');
  });

  it('reports disconnected targets as unselected and rejects fills until reselected', () => {
    const instance = createAgent();
    const form = document.querySelector('#signup') as HTMLElement;
    expect(selectTarget(instance, form).hasSelection).toBe(true);

    form.remove();

    const removedError = captureAppError(() => instance.startFill());
    expect(removedError.code).toBe('selection-invalid');
    expect(removedError.message).toContain('Select a region again');
    expect(requestFills).not.toHaveBeenCalled();

    expect(instance.getState()).toEqual({ mode: 'idle', hasSelection: false });
    const errorWithoutTarget = captureAppError(() => instance.startFill());
    expect(errorWithoutTarget.code).toBe('selection-invalid');
    expect(errorWithoutTarget.message).toContain('Select a region');
    expect(requestFills).not.toHaveBeenCalled();
  });

  it('rejects fills without a selected region or while selection is active', () => {
    const instance = createAgent();
    const noSelection = captureAppError(() => instance.startFill());
    expect(noSelection.code).toBe('selection-invalid');

    instance.startSelection();
    const duringSelection = captureAppError(() => instance.startFill());
    expect(duringSelection.code).toBe('busy');
    expect(duringSelection.message).toContain('selection');
    expect(instance.getState().mode).toBe('selecting');
    expect(requestFills).not.toHaveBeenCalled();
  });

  it('locks selection and fill starts while a fill is in progress', async () => {
    const instance = createAgent();
    document.body.innerHTML = `
      <form id="fill-form"><input id="email" name="email" placeholder="Email" /></form>
    `;
    const form = document.querySelector('#fill-form') as HTMLElement;
    selectTarget(instance, form);
    expect(instance.getState().mode).toBe('idle');

    const pending = deferred<ModelFillSuggestion[]>();
    requestFills.mockReturnValue(pending.promise);
    const filling = instance.startFill();
    expect(filling).toEqual({
      mode: 'filling',
      hasSelection: true,
      selectionLabel: 'form#fill-form',
    });

    await vi.waitFor(() => expect(requestFills).toHaveBeenCalledTimes(1));
    const duplicateFill = captureAppError(() => instance.startFill());
    expect(duplicateFill.code).toBe('busy');
    expect(duplicateFill.message).toContain('already in progress');
    const duringFill = captureAppError(() => instance.startSelection());
    expect(duringFill.code).toBe('busy');
    expect(duringFill.message).toContain('fill is in progress');
    expect(instance.getState().mode).toBe('filling');
    expect(requestFills).toHaveBeenCalledTimes(1);
    expect((document.querySelector('#email') as HTMLInputElement).value).toBe('');

    pending.resolve([]);
    await vi.waitFor(() => expect(instance.getState().mode).toBe('idle'));
  });
});
