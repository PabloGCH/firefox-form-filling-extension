import { beforeEach, describe, expect, it } from 'vitest';
import { CheckboxControlAdapter } from '../../src/content/adapters/CheckboxControlAdapter';
import { RadioGroupAdapter } from '../../src/content/adapters/RadioGroupAdapter';
import { SelectControlAdapter } from '../../src/content/adapters/SelectControlAdapter';
import { TextControlAdapter } from '../../src/content/adapters/TextControlAdapter';
import { FieldAdapterRegistry } from '../../src/content/FieldAdapterRegistry';

const textAdapter = new TextControlAdapter();
const selectAdapter = new SelectControlAdapter();
const checkboxAdapter = new CheckboxControlAdapter();
const radioAdapter = new RadioGroupAdapter();

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('TextControlAdapter', () => {
  it('matches text-like inputs and textareas and rejects excluded input types', () => {
    const supported = ['text', 'email', 'url', 'tel', 'search', 'number', 'date', 'time'];
    for (const type of supported) {
      const input = document.createElement('input');
      input.type = type;
      expect(textAdapter.matches(input)).toBe(true);
      expect(textAdapter.getKind(input)).toBe('text');
    }
    const textarea = document.createElement('textarea');
    expect(textAdapter.matches(textarea)).toBe(true);
    expect(textAdapter.getKind(textarea)).toBe('textarea');

    const excluded = ['password', 'file', 'hidden', 'button', 'submit', 'reset', 'image', 'range', 'color', 'checkbox', 'radio'];
    for (const type of excluded) {
      const input = document.createElement('input');
      input.type = type;
      expect(textAdapter.matches(input)).toBe(false);
    }
    expect(textAdapter.matches(document.createElement('select'))).toBe(false);
    expect(textAdapter.matches(document.createElement('div'))).toBe(false);
  });

  it('treats only empty strings as empty text values', () => {
    const input = document.createElement('input');
    input.value = '';
    expect(textAdapter.isEmpty([input])).toBe(true);
    input.value = ' ';
    expect(textAdapter.isEmpty([input])).toBe(false);
    input.value = 'hello';
    expect(textAdapter.isEmpty([input])).toBe(false);

    const textarea = document.createElement('textarea');
    expect(textAdapter.isEmpty([textarea])).toBe(true);
    textarea.value = 'notes';
    expect(textAdapter.isEmpty([textarea])).toBe(false);
    expect(textAdapter.isEmpty([])).toBe(true);
  });
});

describe('SelectControlAdapter', () => {
  it('matches only single-select controls and treats placeholder selections as empty', () => {
    const select = document.createElement('select');
    expect(selectAdapter.matches(select)).toBe(true);
    expect(selectAdapter.getKind()).toBe('select');

    const multiple = document.createElement('select');
    multiple.multiple = true;
    expect(selectAdapter.matches(multiple)).toBe(false);
    expect(selectAdapter.matches(document.createElement('input'))).toBe(false);

    expect(selectAdapter.isEmpty([select])).toBe(true);
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Choose';
    select.append(placeholder);
    expect(selectAdapter.isEmpty([select])).toBe(true);

    const country = document.createElement('option');
    country.value = 'CA';
    country.textContent = 'Canada';
    select.append(country);
    select.value = 'CA';
    expect(selectAdapter.isEmpty([select])).toBe(false);
    select.selectedIndex = -1;
    expect(selectAdapter.isEmpty([select])).toBe(true);
    expect(selectAdapter.isEmpty([])).toBe(true);
  });
});

describe('CheckboxControlAdapter', () => {
  it('matches checkboxes and treats only unchecked controls as empty', () => {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    expect(checkboxAdapter.matches(checkbox)).toBe(true);
    expect(checkboxAdapter.getKind()).toBe('checkbox');
    expect(checkboxAdapter.matches(document.createElement('input'))).toBe(false);

    checkbox.checked = false;
    expect(checkboxAdapter.isEmpty([checkbox])).toBe(true);
    checkbox.checked = true;
    expect(checkboxAdapter.isEmpty([checkbox])).toBe(false);
    expect(checkboxAdapter.isEmpty([])).toBe(true);
  });
});

describe('RadioGroupAdapter', () => {
  it('matches radios and treats a group as empty only when no radio is checked', () => {
    const first = document.createElement('input');
    first.type = 'radio';
    const second = document.createElement('input');
    second.type = 'radio';
    expect(radioAdapter.matches(first)).toBe(true);
    expect(radioAdapter.getKind()).toBe('radio-group');
    expect(radioAdapter.matches(document.createElement('input'))).toBe(false);

    expect(radioAdapter.isEmpty([first, second])).toBe(true);
    second.checked = true;
    expect(radioAdapter.isEmpty([first, second])).toBe(false);
    second.checked = false;
    expect(radioAdapter.isEmpty([first, second])).toBe(true);
    expect(radioAdapter.isEmpty([])).toBe(true);
  });
});

describe('FieldAdapterRegistry', () => {
  it('finds adapters by element and by kind', () => {
    const registry = new FieldAdapterRegistry();
    const text = document.createElement('input');
    text.type = 'text';
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    const radio = document.createElement('input');
    radio.type = 'radio';
    const password = document.createElement('input');
    password.type = 'password';

    expect(registry.findForElement(text)).toBeInstanceOf(TextControlAdapter);
    expect(registry.findForElement(textarea)).toBeInstanceOf(TextControlAdapter);
    expect(registry.findForElement(select)).toBeInstanceOf(SelectControlAdapter);
    expect(registry.findForElement(checkbox)).toBeInstanceOf(CheckboxControlAdapter);
    expect(registry.findForElement(radio)).toBeInstanceOf(RadioGroupAdapter);
    expect(registry.findForElement(password)).toBeNull();
    expect(registry.findForElement(document.createElement('div'))).toBeNull();

    expect(registry.findByKind('text')).toBeInstanceOf(TextControlAdapter);
    expect(registry.findByKind('textarea')).toBeInstanceOf(TextControlAdapter);
    expect(registry.findByKind('select')).toBeInstanceOf(SelectControlAdapter);
    expect(registry.findByKind('checkbox')).toBeInstanceOf(CheckboxControlAdapter);
    expect(registry.findByKind('radio-group')).toBeInstanceOf(RadioGroupAdapter);
  });
});
