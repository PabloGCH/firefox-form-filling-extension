import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SelectionActionBar,
  type SelectionActionBarState,
} from '../../src/content/SelectionActionBar';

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

function root(): ShadowRoot {
  if (!capturedRoot) {
    throw new Error('No shadow root captured.');
  }
  return capturedRoot;
}

function baseState(overrides: Partial<SelectionActionBarState> = {}): SelectionActionBarState {
  return {
    checking: false,
    fillEnabled: true,
    missing: [],
    filling: false,
    selectionLabel: 'form#signup',
    ...overrides,
  };
}

function button(action: string): HTMLButtonElement {
  return root().querySelector(`[data-action="${action}"]`) as HTMLButtonElement;
}

beforeEach(() => {
  document.body.innerHTML = '<form id="signup"></form>';
  captureShadowRoots();
});

afterEach(() => {
  vi.restoreAllMocks();
  document.querySelectorAll('[data-form-filler-action-bar]').forEach((host) => host.remove());
});

describe('SelectionActionBar', () => {
  it('renders a closed Shadow DOM overlay without affecting page layout', () => {
    const onFill = vi.fn();
    const onChangeRegion = vi.fn();
    const onDismiss = vi.fn();
    const bar = new SelectionActionBar({ document, onFill, onChangeRegion, onDismiss });
    expect(bar.isOpen).toBe(false);
    expect(document.querySelector('[data-form-filler-action-bar]')).toBeNull();
    expect(document.body.children).toHaveLength(1);

    bar.open(baseState());
    const host = document.querySelector('[data-form-filler-action-bar]') as HTMLElement;
    expect(bar.isOpen).toBe(true);
    expect(host.parentElement).toBe(document.documentElement);
    expect(host.shadowRoot).toBeNull();
    expect(host.style.position).toBe('fixed');
    expect(host.style.pointerEvents).toBe('none');
    expect(host.style.zIndex).toBe('2147483647');
    expect(document.body.children).toHaveLength(1);

    const region = root().querySelector('.ff-action-bar') as HTMLElement;
    expect(region.getAttribute('role')).toBe('region');
    expect(root().textContent).toContain('pointer-events: auto');
    expect(button('fill').textContent).toBe('Fill');
    expect(button('change-region').textContent).toBe('Change region');
    expect(button('dismiss').textContent).toBe('Dismiss');
    const status = root().querySelector('[role="status"]') as HTMLElement;
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toContain('Region selected: form#signup');

    button('fill').click();
    button('change-region').click();
    button('dismiss').click();
    expect(onFill).toHaveBeenCalledTimes(1);
    expect(onChangeRegion).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    bar.close();
    expect(bar.isOpen).toBe(false);
    expect(host.isConnected).toBe(false);
    bar.open(baseState());
    bar.open(baseState());
    expect(document.querySelectorAll('[data-form-filler-action-bar]')).toHaveLength(1);
  });

  it('disables actions according to checking, readiness, and filling states', () => {
    const bar = new SelectionActionBar({ document });
    bar.open(baseState({ checking: true, fillEnabled: false }));
    expect(button('fill').disabled).toBe(true);
    expect(button('change-region').disabled).toBe(false);
    expect(button('dismiss').disabled).toBe(false);
    expect(root().textContent).toContain('Checking fill requirements');

    bar.update(baseState({ fillEnabled: false, missing: ['source'] }));
    expect(button('fill').disabled).toBe(true);
    expect(root().textContent).toContain('Select a source file in Settings to fill.');

    bar.update(baseState({ fillEnabled: false, missing: ['model'] }));
    expect(root().textContent).toContain('Select a model profile in Settings to fill.');

    bar.update(baseState({ fillEnabled: false, missing: ['source', 'model'] }));
    expect(root().textContent).toContain(
      'Select a source file and model profile in Settings to fill.',
    );

    bar.update(baseState({ readinessError: 'Could not check fill settings.' }));
    expect(button('fill').disabled).toBe(true);
    expect(root().textContent).toContain('Could not check fill settings.');

    bar.update(baseState({ filling: true }));
    expect(root().textContent).toContain('Filling…');
    expect(button('fill').disabled).toBe(true);
    expect(button('change-region').disabled).toBe(true);
    expect(button('dismiss').disabled).toBe(false);

    bar.update(baseState());
    expect(button('fill').disabled).toBe(false);
    expect(button('change-region').disabled).toBe(false);
    expect(root().textContent).toContain('Region selected: form#signup');
  });

  it('renders a successful fill summary', () => {
    const bar = new SelectionActionBar({ document });
    bar.open(
      baseState({
        summary: {
          status: 'success',
          filled: [
            { fieldId: 'f1', label: 'Name' },
            { fieldId: 'f2', label: 'Email' },
          ],
          skipped: [],
          rejected: [],
          finishedAt: 1,
        },
      }),
    );

    expect(root().textContent).toContain('Fill complete');
    expect(root().textContent).toContain('2 controls filled.');
    expect(root().querySelector('.ff-action-issues')).not.toBeNull();
    expect((root().querySelector('.ff-action-filled') as HTMLElement).hidden).toBe(false);
  });

  it('renders one-case singular fill count', () => {
    const bar = new SelectionActionBar({ document });
    bar.open(
      baseState({
        summary: {
          status: 'success',
          filled: [{ fieldId: 'f1', label: 'Name' }],
          skipped: [],
          rejected: [],
          finishedAt: 1,
        },
      }),
    );
    expect(root().textContent).toContain('1 control filled.');
  });

  it('renders partial fill summaries with filled count and skipped/rejected reasons', () => {
    const bar = new SelectionActionBar({ document });
    bar.open(
      baseState({
        summary: {
          status: 'partial',
          filled: [
            { fieldId: 'f1', label: 'First name' },
            { fieldId: 'f2', label: 'Email' },
          ],
          skipped: [
            { fieldId: 'f3', label: 'Hidden field', reason: 'Control is no longer visible.' },
          ],
          rejected: [
            { fieldId: 'f4', label: 'Country', reason: 'Value is not an available option.' },
          ],
          finishedAt: 2,
        },
      }),
    );

    expect(root().textContent).toContain('Fill partially completed');
    expect(root().textContent).toContain('2 controls filled.');
    const skipped = Array.from(root().querySelectorAll('.ff-action-issues')[0].children);
    const rejected = Array.from(root().querySelectorAll('.ff-action-issues')[1].children);
    expect(skipped.map((item) => item.textContent)).toEqual([
      'Skipped: Hidden field — Control is no longer visible.',
    ]);
    expect(rejected.map((item) => item.textContent)).toEqual([
      'Rejected: Country — Value is not an available option.',
    ]);
  });

  it('renders error and no-fields summaries without filled-count rows', () => {
    const bar = new SelectionActionBar({ document });
    bar.open(
      baseState({
        summary: {
          status: 'error',
          filled: [],
          skipped: [],
          rejected: [],
          message: 'Could not reach the model endpoint.',
          finishedAt: 1,
        },
      }),
    );
    expect(root().textContent).toContain('Fill failed');
    expect(root().textContent).toContain('Could not reach the model endpoint.');
    expect((root().querySelector('.ff-action-filled') as HTMLElement).hidden).toBe(true);
    expect((root().querySelector('.ff-action-text') as HTMLElement).textContent).toBe(
      'Fill failed',
    );

    bar.update(
      baseState({
        summary: {
          status: 'no-fields',
          filled: [],
          skipped: [],
          rejected: [],
          finishedAt: 2,
        },
      }),
    );
    expect(root().textContent).toContain('No fillable fields');
    expect(root().textContent).not.toContain('0 controls filled.');
  });

  it('keeps long skipped/rejected lists in a scrollable summary area', () => {
    const skipped = Array.from({ length: 30 }, (_, index) => ({
      fieldId: `s${index}`,
      label: `Skipped ${index}`,
      reason: 'Not eligible.',
    }));
    const rejected = Array.from({ length: 25 }, (_, index) => ({
      fieldId: `r${index}`,
      label: `Rejected ${index}`,
      reason: 'Invalid value.',
    }));
    const bar = new SelectionActionBar({ document });
    bar.open(
      baseState({
        summary: {
          status: 'partial',
          filled: [{ fieldId: 'f1', label: 'Name' }],
          skipped,
          rejected,
          finishedAt: 3,
        },
      }),
    );

    expect(root().querySelectorAll('.ff-action-issues')[0].children).toHaveLength(30);
    expect(root().querySelectorAll('.ff-action-issues')[1].children).toHaveLength(25);
    expect(root().querySelector('style')?.textContent).toContain('max-height: 120px');
    expect(root().querySelector('style')?.textContent).toContain('overflow: auto');
  });
});
