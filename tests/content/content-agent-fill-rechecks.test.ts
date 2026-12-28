import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentAgent } from '../../src/content/ContentAgent';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import type { FieldDescriptor, ModelFillSuggestion } from '../../src/shared/contracts';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

let probe: FakeLayoutProbe;
let agent: ContentAgent;
let requestFills: ReturnType<typeof createFillsMock>;

function createFillsMock() {
  return vi.fn<(fields: FieldDescriptor[]) => Promise<ModelFillSuggestion[]>>();
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function selectRegion(selector: string): void {
  const target = document.querySelector(selector) as HTMLElement;
  agent.startSelection();
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

async function waitForIdle(): Promise<void> {
  await vi.waitFor(() => expect(agent.getState().mode).toBe('idle'));
}

beforeEach(() => {
  document.body.innerHTML = '';
  probe = new FakeLayoutProbe();
  requestFills = createFillsMock().mockResolvedValue([]);
  agent = new ContentAgent({
    document,
    extractor: new FieldExtractor({ probe }),
    requestFills,
  });
});

afterEach(() => {
  agent.cancelSelection();
  document
    .querySelectorAll('[data-form-filler-picker]')
    .forEach((host) => host.remove());
});

describe('ContentAgent apply-time rechecks', () => {
  it('skips controls removed, hidden, filled, disabled, or moved out of the region', async () => {
    document.body.innerHTML = `
      <form id="region">
        <input id="removed" placeholder="Removed field">
        <input id="hidden" placeholder="Hidden field">
        <input id="prefilled" placeholder="Prefilled field">
        <input id="disabled" placeholder="Disabled field">
        <input id="moved" placeholder="Moved field">
        <input id="valid" placeholder="Valid field">
      </form>
    `;
    const pending = createDeferred<ModelFillSuggestion[]>();
    requestFills.mockReturnValueOnce(pending.promise);
    selectRegion('#region');
    agent.startFill();
    await vi.waitFor(() => expect(requestFills).toHaveBeenCalledTimes(1));

    document.querySelector('#removed')?.remove();
    probe.setStyle(document.querySelector('#hidden') as HTMLElement, {
      display: 'none',
    });
    (document.querySelector('#prefilled') as HTMLInputElement).value = 'Taken';
    (document.querySelector('#disabled') as HTMLInputElement).disabled = true;
    document.body.append(document.querySelector('#moved') as HTMLElement);

    pending.resolve([
      { fieldId: 'f1', value: 'Removed value' },
      { fieldId: 'f2', value: 'Hidden value' },
      { fieldId: 'f3', value: 'Prefilled value' },
      { fieldId: 'f4', value: 'Disabled value' },
      { fieldId: 'f5', value: 'Moved value' },
      { fieldId: 'f6', value: 'Ada Lovelace' },
    ]);
    await waitForIdle();

    expect((document.querySelector('#hidden') as HTMLInputElement).value).toBe('');
    expect((document.querySelector('#prefilled') as HTMLInputElement).value).toBe(
      'Taken',
    );
    expect((document.querySelector('#disabled') as HTMLInputElement).value).toBe('');
    expect((document.querySelector('#moved') as HTMLInputElement).value).toBe('');
    expect((document.querySelector('#valid') as HTMLInputElement).value).toBe(
      'Ada Lovelace',
    );
    const summary = agent.getState().lastSummary;
    expect(summary?.status).toBe('partial');
    expect(summary?.filled).toEqual([{ fieldId: 'f6', label: 'Valid field' }]);
    expect(summary?.rejected).toEqual([]);
    expect(summary?.skipped).toHaveLength(5);
    expect(summary?.skipped.map((issue) => issue.fieldId)).toEqual([
      'f1',
      'f2',
      'f3',
      'f4',
      'f5',
    ]);
    expect(summary?.skipped[0].reason).toMatch(/no longer connected/i);
    expect(summary?.skipped[1].reason).toMatch(/no longer visible/i);
    expect(summary?.skipped[2].reason).toMatch(/already has a value/i);
    expect(summary?.skipped[3].reason).toMatch(/disabled or read-only/i);
    expect(summary?.skipped[4].reason).toMatch(/inside the selected region/i);
  });

  it('rechecks emptiness immediately before each write after page events', async () => {
    document.body.innerHTML = `
      <form id="form">
        <input id="first" placeholder="First field">
        <input id="second" placeholder="Second field">
      </form>
    `;
    const first = document.querySelector('#first') as HTMLInputElement;
    const second = document.querySelector('#second') as HTMLInputElement;
    first.addEventListener('input', () => {
      second.value = 'Changed by page script';
    });
    requestFills.mockResolvedValueOnce([
      { fieldId: 'f1', value: 'Ada Lovelace' },
      { fieldId: 'f2', value: 'Grace Hopper' },
    ]);
    selectRegion('#form');

    agent.startFill();
    await waitForIdle();

    expect(first.value).toBe('Ada Lovelace');
    expect(second.value).toBe('Changed by page script');
    const summary = agent.getState().lastSummary;
    expect(summary?.status).toBe('partial');
    expect(summary?.filled).toEqual([{ fieldId: 'f1', label: 'First field' }]);
    expect(summary?.skipped).toEqual([
      {
        fieldId: 'f2',
        label: 'Second field',
        reason: expect.stringMatching(/already has a value/i),
      },
    ]);
  });

  it('fails without writes when the selected region is removed during the request', async () => {
    document.body.innerHTML = `
      <form id="region"><input id="name" placeholder="Name"></form>
    `;
    const region = document.querySelector('#region') as HTMLElement;
    const pending = createDeferred<ModelFillSuggestion[]>();
    requestFills.mockReturnValueOnce(pending.promise);
    selectRegion('#region');
    agent.startFill();
    await vi.waitFor(() => expect(requestFills).toHaveBeenCalledTimes(1));

    region.remove();
    pending.resolve([{ fieldId: 'f1', value: 'Ada Lovelace' }]);
    await waitForIdle();

    const state = agent.getState();
    expect(state.mode).toBe('idle');
    expect(state.hasSelection).toBe(false);
    expect(state.selectionLabel).toBeUndefined();
    expect(state.lastSummary).toMatchObject({
      status: 'error',
      filled: [],
      skipped: [],
      rejected: [],
      message: expect.stringMatching(/Select a region again/i),
    });
  });
});
