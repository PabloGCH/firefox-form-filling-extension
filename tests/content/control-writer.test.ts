import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import { ControlWriter } from '../../src/content/ControlWriter';
import type { FieldSnapshot } from '../../src/content/adapters/FieldAdapter';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

const writer = new ControlWriter();
let extractor: FieldExtractor;

beforeEach(() => {
  document.body.innerHTML = '';
  extractor = new FieldExtractor({ probe: new FakeLayoutProbe() });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function extractSnapshots(html: string): FieldSnapshot[] {
  document.body.innerHTML = html;
  return extractor.extract(document.body);
}

const mixedForm = `
  <form id="form">
    <input id="name" type="text">
    <textarea id="bio"></textarea>
    <select id="country">
      <option value="">Choose</option>
      <option value="CA">Canada</option>
      <option value="US">United States</option>
    </select>
    <input id="agree" type="checkbox">
    <fieldset>
      <legend>Contact</legend>
      <input id="email" type="radio" name="contact" value="email">
      <input id="phone" type="radio" name="contact" value="phone">
    </fieldset>
  </form>
`;

describe('ControlWriter native property writes and events', () => {
  it('writes text, textarea, select, checkbox, and radio values with bubbling input and change events', () => {
    const snapshots = extractSnapshots(mixedForm);
    const form = document.querySelector('#form')!;
    const observed: Array<{ type: string; targetId: string; bubbles: boolean }> = [];
    const record = (event: Event): void => {
      observed.push({
        type: event.type,
        targetId: (event.target as HTMLElement).id,
        bubbles: event.bubbles,
      });
    };
    form.addEventListener('input', record);
    form.addEventListener('change', record);
    document.addEventListener('input', record);
    document.addEventListener('change', record);

    expect(writer.write(snapshots[0], 'Ada Lovelace')).toBe(true);
    expect(writer.write(snapshots[1], 'Pioneer')).toBe(true);
    expect(writer.write(snapshots[2], 'CA')).toBe(true);
    expect(writer.write(snapshots[3], true)).toBe(true);
    expect(writer.write(snapshots[4], 'phone')).toBe(true);

    const name = document.querySelector('#name') as HTMLInputElement;
    const bio = document.querySelector('#bio') as HTMLTextAreaElement;
    const country = document.querySelector('#country') as HTMLSelectElement;
    const agree = document.querySelector('#agree') as HTMLInputElement;
    const email = document.querySelector('#email') as HTMLInputElement;
    const phone = document.querySelector('#phone') as HTMLInputElement;

    expect(name.value).toBe('Ada Lovelace');
    expect(bio.value).toBe('Pioneer');
    expect(country.value).toBe('CA');
    expect(country.selectedIndex).toBe(1);
    expect(agree.checked).toBe(true);
    expect(email.checked).toBe(false);
    expect(phone.checked).toBe(true);

    expect(observed).toEqual([
      { type: 'input', targetId: 'name', bubbles: true },
      { type: 'input', targetId: 'name', bubbles: true },
      { type: 'change', targetId: 'name', bubbles: true },
      { type: 'change', targetId: 'name', bubbles: true },
      { type: 'input', targetId: 'bio', bubbles: true },
      { type: 'input', targetId: 'bio', bubbles: true },
      { type: 'change', targetId: 'bio', bubbles: true },
      { type: 'change', targetId: 'bio', bubbles: true },
      { type: 'input', targetId: 'country', bubbles: true },
      { type: 'input', targetId: 'country', bubbles: true },
      { type: 'change', targetId: 'country', bubbles: true },
      { type: 'change', targetId: 'country', bubbles: true },
      { type: 'input', targetId: 'agree', bubbles: true },
      { type: 'input', targetId: 'agree', bubbles: true },
      { type: 'change', targetId: 'agree', bubbles: true },
      { type: 'change', targetId: 'agree', bubbles: true },
      { type: 'input', targetId: 'phone', bubbles: true },
      { type: 'input', targetId: 'phone', bubbles: true },
      { type: 'change', targetId: 'phone', bubbles: true },
      { type: 'change', targetId: 'phone', bubbles: true },
    ]);
  });

  it('uses prototype-native setters instead of instance-level overrides', () => {
    const snapshots = extractSnapshots(`
      <input id="name" type="text">
      <input id="agree" type="checkbox">
      <select id="country"><option value="">Choose</option><option value="CA">Canada</option></select>
    `);
    const name = document.querySelector('#name') as HTMLInputElement;
    const agree = document.querySelector('#agree') as HTMLInputElement;
    const country = document.querySelector('#country') as HTMLSelectElement;

    let valueSetterCalled = false;
    Object.defineProperty(name, 'value', {
      configurable: true,
      get: () => '',
      set: () => {
        valueSetterCalled = true;
      },
    });
    let checkedSetterCalled = false;
    Object.defineProperty(agree, 'checked', {
      configurable: true,
      get: () => false,
      set: () => {
        checkedSetterCalled = true;
      },
    });
    let selectSetterCalled = false;
    Object.defineProperty(country, 'value', {
      configurable: true,
      get: () => '',
      set: () => {
        selectSetterCalled = true;
      },
    });

    expect(writer.write(snapshots[0], 'Ada')).toBe(true);
    expect(writer.write(snapshots[1], true)).toBe(true);
    expect(writer.write(snapshots[2], 'CA')).toBe(true);
    expect(valueSetterCalled).toBe(false);
    expect(checkedSetterCalled).toBe(false);
    expect(selectSetterCalled).toBe(false);

    delete (name as unknown as Record<string, unknown>).value;
    delete (agree as unknown as Record<string, unknown>).checked;
    delete (country as unknown as Record<string, unknown>).value;
    expect(name.value).toBe('Ada');
    expect(agree.checked).toBe(true);
    expect(country.value).toBe('CA');
  });

  it('assigns plain text values without parsing HTML', () => {
    const snapshots = extractSnapshots(`
      <input id="name" type="text">
      <textarea id="bio"></textarea>
    `);
    const payload = '<img src=x onerror="window.injected=1"><b>bold</b>';
    writer.write(snapshots[0], payload);
    writer.write(snapshots[1], payload);

    const name = document.querySelector('#name') as HTMLInputElement;
    const bio = document.querySelector('#bio') as HTMLTextAreaElement;
    expect(name.value).toBe(payload);
    expect(bio.value).toBe(payload);
    expect(name.querySelector('img')).toBeNull();
    expect(bio.querySelector('b')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
    expect(name.innerHTML).toBe('');
    expect(bio.innerHTML).toBe('');
  });

  it('never clicks controls or submits forms while writing values', () => {
    const snapshots = extractSnapshots(`
      <form id="form">
        <input id="name" type="text">
        <input id="agree" type="checkbox">
        <fieldset>
          <legend>Contact</legend>
          <input id="email" type="radio" name="contact" value="email">
          <input id="phone" type="radio" name="contact" value="phone">
        </fieldset>
        <button id="submit" type="submit">Submit</button>
      </form>
    `);
    const form = document.querySelector('#form') as HTMLFormElement;
    const submitButton = document.querySelector('#submit') as HTMLButtonElement;
    const formSubmit = vi.spyOn(form, 'submit').mockImplementation(() => undefined);
    const requestSubmit = vi
      .spyOn(form, 'requestSubmit')
      .mockImplementation(() => undefined);
    const inputClick = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const submitClick = vi
      .spyOn(HTMLButtonElement.prototype, 'click')
      .mockImplementation(() => undefined);
    let submitEvents = 0;
    form.addEventListener('submit', () => {
      submitEvents += 1;
    });

    writer.write(snapshots[0], 'Ada');
    writer.write(snapshots[1], true);
    writer.write(snapshots[2], 'email');

    expect(formSubmit).not.toHaveBeenCalled();
    expect(requestSubmit).not.toHaveBeenCalled();
    expect(inputClick).not.toHaveBeenCalled();
    expect(submitClick).not.toHaveBeenCalled();
    expect(submitButton.click).not.toHaveBeenCalled();
    expect(submitEvents).toBe(0);
  });

  it('returns false for mismatched values or missing radio choices', () => {
    const snapshots = extractSnapshots(`
      <input id="name" type="text">
      <input id="agree" type="checkbox">
      <input id="yes" type="radio" value="yes">
    `);
    expect(writer.write(snapshots[0], true)).toBe(false);
    expect(writer.write(snapshots[1], 'yes')).toBe(false);
    expect(writer.write({ ...snapshots[1], descriptor: { ...snapshots[1].descriptor, kind: 'radio-group', options: [{ value: 'a', label: 'A' }] } }, 'missing')).toBe(false);
    expect(writer.write(snapshots[2], true)).toBe(true);
    expect((document.querySelector('#yes') as HTMLInputElement).checked).toBe(true);
  });
});
