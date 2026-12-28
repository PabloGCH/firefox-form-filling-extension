import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentAgent } from '../../src/content/ContentAgent';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import type { FieldDescriptor, ModelFillSuggestion } from '../../src/shared/contracts';
import { AppError } from '../../src/shared/errors';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

let probe: FakeLayoutProbe;
let agent: ContentAgent;
let requestFills: ReturnType<typeof createFillsMock>;

function createFillsMock() {
  return vi.fn<(fields: FieldDescriptor[]) => Promise<ModelFillSuggestion[]>>();
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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

describe('ContentAgent fill application', () => {
  it('fills validated suggestions from descriptors only and stores a success summary', async () => {
    document.body.innerHTML = `
      <form id="form">
        <input id="name" name="fullName" placeholder="Full name">
        <select id="country" name="country">
          <option value="">Choose</option>
          <option value="CA">Canada</option>
        </select>
        <input id="agree" type="checkbox" name="agree" aria-label="Agree">
        <fieldset>
          <legend>Contact</legend>
          <input id="email" type="radio" name="contact" value="email">
          <input id="phone" type="radio" name="contact" value="phone">
        </fieldset>
        <input id="existing" name="existing" value="keep-me">
      </form>
    `;
    const form = document.querySelector('#form') as HTMLFormElement;
    const submit = vi.spyOn(form, 'submit').mockImplementation(() => undefined);
    const requestSubmit = vi
      .spyOn(form, 'requestSubmit')
      .mockImplementation(() => undefined);
    requestFills.mockResolvedValueOnce([
      { fieldId: 'f1', value: 'Ada Lovelace' },
      { fieldId: 'f2', value: 'CA' },
      { fieldId: 'f3', value: true },
      { fieldId: 'f4', value: 'phone' },
    ]);
    selectRegion('#form');

    const accepted = agent.startFill();
    expect(accepted).toEqual({
      mode: 'filling',
      hasSelection: true,
      selectionLabel: 'form#form',
    });
    await waitForIdle();

    expect(requestFills).toHaveBeenCalledTimes(1);
    const sentFields = requestFills.mock.calls[0][0];
    expect(sentFields.map((field) => field.fieldId)).toEqual(['f1', 'f2', 'f3', 'f4']);
    expect(sentFields[0]).toMatchObject({
      fieldId: 'f1',
      kind: 'text',
      label: 'Full name',
    });
    expect(sentFields[1].options).toEqual([{ value: 'CA', label: 'Canada' }]);
    const serializedFields = JSON.stringify(sentFields);
    expect(serializedFields).not.toContain('keep-me');
    expect(serializedFields).not.toContain('<input');
    expect(serializedFields).not.toContain('Ada Lovelace');

    expect((document.querySelector('#name') as HTMLInputElement).value).toBe(
      'Ada Lovelace',
    );
    expect((document.querySelector('#country') as HTMLSelectElement).value).toBe(
      'CA',
    );
    expect((document.querySelector('#agree') as HTMLInputElement).checked).toBe(true);
    expect((document.querySelector('#phone') as HTMLInputElement).checked).toBe(true);
    expect((document.querySelector('#email') as HTMLInputElement).checked).toBe(false);
    expect((document.querySelector('#existing') as HTMLInputElement).value).toBe(
      'keep-me',
    );
    expect(submit).not.toHaveBeenCalled();
    expect(requestSubmit).not.toHaveBeenCalled();

    const state = agent.getState();
    expect(state.mode).toBe('idle');
    expect(state.hasSelection).toBe(true);
    expect(state.lastSummary).toMatchObject({
      status: 'success',
      filled: [
        { fieldId: 'f1', label: 'Full name' },
        { fieldId: 'f2', label: 'country' },
        { fieldId: 'f3', label: 'Agree' },
        { fieldId: 'f4', label: 'Contact' },
      ],
      skipped: [],
      rejected: [],
    });
    expect(state.lastSummary?.message).toBeUndefined();
    expect(typeof state.lastSummary?.finishedAt).toBe('number');
  });

  it('reports partial success with hidden controls skipped and invalid values rejected', async () => {
    document.body.innerHTML = `
      <form id="form">
        <input id="hidden" placeholder="Hidden later">
        <select id="country" name="country">
          <option value="">Choose</option>
          <option value="CA">Canada</option>
          <option value="US">United States</option>
        </select>
        <input id="name" placeholder="Name">
        <textarea id="notes" placeholder="Notes"></textarea>
      </form>
    `;
    const pending = createDeferred<ModelFillSuggestion[]>();
    requestFills.mockReturnValueOnce(pending.promise);
    selectRegion('#form');
    agent.startFill();
    await vi.waitFor(() => expect(requestFills).toHaveBeenCalledTimes(1));

    probe.setStyle(document.querySelector('#hidden') as HTMLElement, {
      display: 'none',
    });
    pending.resolve([
      { fieldId: 'f1', value: 'Hidden value' },
      { fieldId: 'f2', value: 'MX' },
      { fieldId: 'f3', value: 'Ada Lovelace' },
      { fieldId: 'f4', value: 'Pioneer notes' },
    ]);
    await waitForIdle();

    expect((document.querySelector('#hidden') as HTMLInputElement).value).toBe('');
    expect((document.querySelector('#country') as HTMLSelectElement).value).toBe('');
    expect((document.querySelector('#name') as HTMLInputElement).value).toBe(
      'Ada Lovelace',
    );
    expect((document.querySelector('#notes') as HTMLTextAreaElement).value).toBe(
      'Pioneer notes',
    );
    const summary = agent.getState().lastSummary;
    expect(summary?.status).toBe('partial');
    expect(summary?.filled).toEqual([
      { fieldId: 'f3', label: 'Name' },
      { fieldId: 'f4', label: 'Notes' },
    ]);
    expect(summary?.skipped).toEqual([
      {
        fieldId: 'f1',
        label: 'Hidden later',
        reason: expect.stringMatching(/no longer visible/i),
      },
    ]);
    expect(summary?.rejected).toEqual([
      {
        fieldId: 'f2',
        label: 'country',
        reason: expect.stringMatching(/not an available option/i),
      },
    ]);
  });

  it('finishes with a no-fields summary without calling the model', async () => {
    document.body.innerHTML = `
      <form id="form">
        <input id="existing" value="keep-me">
        <input id="password" type="password" name="password">
        <input id="disabled" placeholder="Disabled" disabled>
        <input id="hidden" placeholder="Hidden">
      </form>
    `;
    probe.setStyle(document.querySelector('#hidden') as HTMLElement, {
      display: 'none',
    });
    selectRegion('#form');

    const accepted = agent.startFill();
    expect(accepted.mode).toBe('filling');
    expect(accepted.lastSummary).toBeUndefined();
    await waitForIdle();

    expect(requestFills).not.toHaveBeenCalled();
    expect((document.querySelector('#existing') as HTMLInputElement).value).toBe(
      'keep-me',
    );
    const state = agent.getState();
    expect(state.mode).toBe('idle');
    expect(state.lastSummary).toMatchObject({
      status: 'no-fields',
      filled: [],
      skipped: [],
      rejected: [],
    });
    expect(state.lastSummary?.message).toMatch(/no fillable fields/i);
    expect(typeof state.lastSummary?.finishedAt).toBe('number');
  });

  it('releases the tab after background failure and clears the previous summary on retry', async () => {
    document.body.innerHTML = `
      <form id="form"><input id="name" placeholder="Name"></form>
    `;
    requestFills.mockRejectedValueOnce(
      new AppError('network', 'The model endpoint is unreachable.'),
    );
    selectRegion('#form');

    agent.startFill();
    await waitForIdle();
    const input = document.querySelector('#name') as HTMLInputElement;
    expect(input.value).toBe('');
    const failedState = agent.getState();
    expect(failedState.mode).toBe('idle');
    expect(failedState.lastSummary).toMatchObject({
      status: 'error',
      filled: [],
      skipped: [],
      rejected: [],
      message: 'The model endpoint is unreachable.',
    });
    expect(agent.getState().lastSummary).toEqual(failedState.lastSummary);

    const pending = createDeferred<ModelFillSuggestion[]>();
    requestFills.mockReturnValueOnce(pending.promise);
    const retryState = agent.startFill();
    expect(retryState.mode).toBe('filling');
    expect(retryState.lastSummary).toBeUndefined();
    await vi.waitFor(() => expect(requestFills).toHaveBeenCalledTimes(2));

    const duplicate = captureAppError(() => agent.startFill());
    expect(duplicate.code).toBe('busy');
    expect(duplicate.message).toContain('already in progress');
    expect(requestFills).toHaveBeenCalledTimes(2);

    pending.resolve([{ fieldId: 'f1', value: 'Ada Lovelace' }]);
    await waitForIdle();
    expect(input.value).toBe('Ada Lovelace');
    const summary = agent.getState().lastSummary;
    expect(summary?.status).toBe('success');
    expect(summary?.filled).toEqual([{ fieldId: 'f1', label: 'Name' }]);
    expect(agent.getState().lastSummary).toEqual(summary);
  });
});
