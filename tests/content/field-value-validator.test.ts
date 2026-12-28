import { describe, expect, it } from 'vitest';
import { FieldValueValidator } from '../../src/content/FieldValueValidator';
import type { FieldDescriptor } from '../../src/shared/contracts';

const validator = new FieldValueValidator();

function field(overrides: Partial<FieldDescriptor> = {}): FieldDescriptor {
  return {
    fieldId: 'f1',
    kind: 'text',
    inputType: 'text',
    label: 'Field',
    required: false,
    ...overrides,
  };
}

function valid(value: string | boolean) {
  return { valid: true, value };
}

function invalid(reasonPart: string) {
  return { valid: false, reason: expect.stringMatching(new RegExp(reasonPart, 'i')) };
}

describe('FieldValueValidator text values', () => {
  it('requires strings and enforces length and pattern constraints', () => {
    expect(validator.validate(field(), 'Ada Lovelace')).toEqual(valid('Ada Lovelace'));
    expect(validator.validate(field(), 42)).toEqual(invalid('string'));
    expect(validator.validate(field(), true)).toEqual(invalid('string'));
    expect(validator.validate(field(), undefined)).toEqual(invalid('string'));
    expect(validator.validate(field(), '')).toEqual(invalid('empty'));

    const bounded = field({ maxLength: 5, minLength: 2, pattern: '[A-Za-z ]+' });
    expect(validator.validate(bounded, 'Ada')).toEqual(valid('Ada'));
    expect(validator.validate(bounded, 'A')).toEqual(invalid('minimum length'));
    expect(validator.validate(bounded, 'Ada Lovelace')).toEqual(invalid('maximum length'));
    expect(validator.validate(bounded, 'Ada1')).toEqual(invalid('pattern'));

    const textarea = field({ kind: 'textarea', inputType: undefined, maxLength: 3 });
    expect(validator.validate(textarea, 'notes')).toEqual(invalid('maximum length'));
    expect(validator.validate(textarea, 'not')).toEqual(valid('not'));
    expect(validator.validate(textarea, 7)).toEqual(invalid('string'));
  });

  it('treats an invalid pattern as non-blocking', () => {
    const malformed = field({ pattern: '(' });
    expect(validator.validate(malformed, 'value')).toEqual(valid('value'));
  });
});

describe('FieldValueValidator number and date values', () => {
  it('validates numeric format, min/max bounds, and step alignment', () => {
    const number = field({
      inputType: 'number',
      min: '1',
      max: '10',
      step: '0.5',
    });
    for (const value of ['1', '1.5', '9.5', '10', '+2', '2.50']) {
      expect(validator.validate(number, value)).toEqual(valid(value));
    }
    for (const value of ['abc', 'NaN', 'Infinity', '1e309', ' 2']) {
      expect(validator.validate(number, value)).toEqual(invalid('number'));
    }
    expect(validator.validate(number, '')).toEqual(invalid('empty'));
    expect(validator.validate(number, '0.5')).toEqual(invalid('at least 1'));
    expect(validator.validate(number, '10.5')).toEqual(invalid('at most 10'));
    expect(validator.validate(number, '1.25')).toEqual(invalid('step'));
    expect(validator.validate(number, 5)).toEqual(invalid('string'));

    const anyStep = field({ inputType: 'number', step: 'any', min: '0' });
    expect(validator.validate(anyStep, '0.123')).toEqual(valid('0.123'));

    const implicitBase = field({ inputType: 'number', step: '2' });
    expect(validator.validate(implicitBase, '3')).toEqual(invalid('step'));
    expect(validator.validate(implicitBase, '4')).toEqual(valid('4'));
  });

  it('validates calendar dates and date bounds including leap years', () => {
    const date = field({
      inputType: 'date',
      min: '2024-01-01',
      max: '2024-12-31',
    });
    for (const value of ['2024-01-01', '2024-02-29', '2024-12-31']) {
      expect(validator.validate(date, value)).toEqual(valid(value));
    }
    for (const value of [
      'not-a-date',
      '2024-1-1',
      '2024-13-01',
      '2024-04-31',
      '2025-02-29',
      '2024-02-30',
      '1900-02-29',
    ]) {
      expect(validator.validate(date, value)).toEqual(invalid('date'));
    }
    expect(validator.validate(date, '')).toEqual(invalid('empty'));
    expect(validator.validate(date, '2023-12-31')).toEqual(invalid('on or after'));
    expect(validator.validate(date, '2025-01-01')).toEqual(invalid('on or before'));
    expect(validator.validate(field({ inputType: 'date' }), '2000-02-29')).toEqual(
      valid('2000-02-29'),
    );
    expect(validator.validate(date, 20240101)).toEqual(invalid('string'));
  });

  it('validates time, datetime, month, week, email, and URL input formats', () => {
    expect(validator.validate(field({ inputType: 'time' }), '14:30')).toEqual(valid('14:30'));
    expect(validator.validate(field({ inputType: 'time' }), '14:30:15')).toEqual(
      valid('14:30:15'),
    );
    expect(validator.validate(field({ inputType: 'time' }), '24:00')).toEqual(
      invalid('time'),
    );
    const window = field({ inputType: 'time', min: '09:00', max: '17:00' });
    expect(validator.validate(window, '08:59')).toEqual(invalid('at or after'));
    expect(validator.validate(window, '17:01')).toEqual(invalid('at or before'));

    expect(
      validator.validate(field({ inputType: 'datetime-local' }), '2024-02-29T10:15'),
    ).toEqual(valid('2024-02-29T10:15'));
    expect(
      validator.validate(field({ inputType: 'datetime-local' }), '2024-02-30T10:15'),
    ).toEqual(invalid('date and time'));

    expect(validator.validate(field({ inputType: 'month' }), '2024-12')).toEqual(
      valid('2024-12'),
    );
    expect(validator.validate(field({ inputType: 'month' }), '2024-13')).toEqual(
      invalid('month'),
    );
    expect(validator.validate(field({ inputType: 'week' }), '2024-W53')).toEqual(
      valid('2024-W53'),
    );
    expect(validator.validate(field({ inputType: 'week' }), '2024-W54')).toEqual(
      invalid('week'),
    );

    expect(validator.validate(field({ inputType: 'email' }), 'ada@example.com')).toEqual(
      valid('ada@example.com'),
    );
    expect(validator.validate(field({ inputType: 'email' }), 'ada example.com')).toEqual(
      invalid('email'),
    );
    expect(
      validator.validate(field({ inputType: 'url' }), 'https://example.com/form'),
    ).toEqual(valid('https://example.com/form'));
    expect(validator.validate(field({ inputType: 'url' }), 'not a url')).toEqual(
      invalid('URL'),
    );
  });
});

describe('FieldValueValidator choice and checkbox values', () => {
  const options = [
    { value: 'CA', label: 'Canada' },
    { value: 'US', label: 'United States' },
  ];

  it('requires select and radio-group values to match available option values', () => {
    const select = field({ kind: 'select', inputType: undefined, options });
    expect(validator.validate(select, 'CA')).toEqual(valid('CA'));
    for (const value of ['MX', 'ca', 'Canada', '', 1, true, null]) {
      expect(validator.validate(select, value)).toEqual(invalid('Value'));
    }
    const radio = field({ kind: 'radio-group', inputType: 'radio', options });
    expect(validator.validate(radio, 'US')).toEqual(valid('US'));
    expect(validator.validate(radio, 'MX')).toEqual(invalid('Value'));
    expect(validator.validate(radio, false)).toEqual(invalid('string'));

    const emptyOptions = field({ kind: 'select', inputType: undefined, options: [] });
    expect(validator.validate(emptyOptions, 'CA')).toEqual(invalid('Value'));
    expect(validator.validate(field({ kind: 'select', inputType: undefined }), 'CA')).toEqual(
      invalid('Value'),
    );
  });

  it('requires boolean values for checkboxes only', () => {
    const checkbox = field({ kind: 'checkbox', inputType: 'checkbox' });
    expect(validator.validate(checkbox, true)).toEqual(valid(true));
    expect(validator.validate(checkbox, false)).toEqual(valid(false));
    for (const value of ['true', 'false', 1, 0, null, undefined, {}]) {
      expect(validator.validate(checkbox, value)).toEqual(invalid('boolean'));
    }
    const standaloneRadio = field({ kind: 'checkbox', inputType: 'radio' });
    expect(validator.validate(standaloneRadio, true)).toEqual(valid(true));
    expect(validator.validate(standaloneRadio, 'yes')).toEqual(invalid('boolean'));
  });
});
