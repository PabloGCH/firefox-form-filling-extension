import { beforeEach, describe, expect, it } from 'vitest';
import { FieldDescriptorFactory } from '../../src/content/FieldDescriptorFactory';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

let probe: FakeLayoutProbe;
let extractor: FieldExtractor;

beforeEach(() => {
  document.body.innerHTML = '';
  probe = new FakeLayoutProbe();
  extractor = new FieldExtractor({ probe });
});

describe('FieldDescriptorFactory labels, options, and constraints', () => {
  it('extracts labels by precedence and copies constraints without current values', () => {
    document.body.innerHTML = `
      <label>Full name <input id="wrapped" name="fullName" required maxlength="40" minlength="2" autocomplete="name" placeholder="Jane"></label>
      <label for="email">Email address</label>
      <input id="email" type="email" name="email">
      <input id="aria" type="tel" aria-label="Phone number" placeholder="555">
      <span id="street-label">Street address</span>
      <input id="by" aria-labelledby="street-label">
      <input id="ph" placeholder="City">
      <input id="named" name="zipCode">
      <input id="onlyId">
      <input id="number" type="number" min="1" max="10" step="0.5" pattern="[0-9]+">
      <select id="country" name="country" required autocomplete="country">
        <option value="">Choose</option>
        <option value="CA">Canada</option>
        <option value="US" disabled>United States</option>
      </select>
    `;

    const snapshots = extractor.extract(document.body);
    const descriptors = snapshots.map((snapshot) => snapshot.descriptor);

    expect(descriptors.map((descriptor) => descriptor.label)).toEqual([
      'Full name',
      'Email address',
      'Phone number',
      'Street address',
      'City',
      'zipCode',
      'onlyId',
      'number',
      'country',
    ]);
    expect(descriptors[0]).toEqual({
      fieldId: 'f1',
      kind: 'text',
      inputType: 'text',
      name: 'fullName',
      placeholder: 'Jane',
      autocomplete: 'name',
      label: 'Full name',
      required: true,
      maxLength: 40,
      minLength: 2,
    });
    expect(descriptors[1]).toMatchObject({
      fieldId: 'f2',
      inputType: 'email',
      name: 'email',
      required: false,
    });
    expect(descriptors[2].label).toBe('Phone number');
    expect(descriptors[2].placeholder).toBe('555');
    expect(descriptors[3].label).toBe('Street address');
    expect(descriptors[4].label).toBe('City');
    expect(descriptors[5].label).toBe('zipCode');
    expect(descriptors[6].label).toBe('onlyId');
    expect(descriptors[7]).toMatchObject({
      inputType: 'number',
      min: '1',
      max: '10',
      step: '0.5',
      pattern: '[0-9]+',
    });
    expect(descriptors[8]).toMatchObject({
      fieldId: 'f9',
      kind: 'select',
      name: 'country',
      autocomplete: 'country',
      required: true,
      options: [{ value: 'CA', label: 'Canada' }],
    });
    expect(descriptors[8].inputType).toBeUndefined();
  });

  it('does not include current values, HTML, or unrelated attributes', () => {
    document.body.innerHTML =
      '<input id="secret" name="token" value="top-secret-value" class="hidden-style">';
    const control = document.querySelector('#secret') as HTMLInputElement;
    const factory = new FieldDescriptorFactory();
    const descriptor = factory.create({
      fieldId: 'f1',
      kind: 'text',
      elements: [control],
    });

    expect(descriptor).toEqual({
      fieldId: 'f1',
      kind: 'text',
      inputType: 'text',
      name: 'token',
      label: 'token',
      required: false,
    });
    const serialized = JSON.stringify(descriptor);
    expect(serialized).not.toContain('top-secret-value');
    expect(serialized).not.toContain('hidden-style');
    expect(serialized).not.toContain('<input');
  });

  it('resolves radio group labels from fieldsets and radiogroup ARIA containers', () => {
    document.body.innerHTML = `
      <fieldset>
        <legend>Shipping speed</legend>
        <label><input type="radio" name="speed" value="standard">Standard</label>
        <label><input type="radio" name="speed" value="express">Express</label>
      </fieldset>
      <div role="radiogroup" aria-label="Billing period">
        <input type="radio" name="period" value="monthly" aria-label="Monthly">
        <input type="radio" name="period" value="yearly" aria-label="Yearly">
      </div>
      <input type="radio" name="unnamed-group" value="a">
      <input type="radio" name="unnamed-group" value="b">
    `;

    const descriptors = extractor.extract(document.body).map((snapshot) => snapshot.descriptor);
    expect(descriptors.map((descriptor) => descriptor.label)).toEqual([
      'Shipping speed',
      'Billing period',
      'unnamed-group',
    ]);
    expect(descriptors[0].options).toEqual([
      { value: 'standard', label: 'Standard' },
      { value: 'express', label: 'Express' },
    ]);
    expect(descriptors[1].options).toEqual([
      { value: 'monthly', label: 'Monthly' },
      { value: 'yearly', label: 'Yearly' },
    ]);
    expect(descriptors[2].options).toEqual([
      { value: 'a', label: 'a' },
      { value: 'b', label: 'b' },
    ]);
  });

  it('handles empty and malformed optional attributes safely', () => {
    document.body.innerHTML = `
      <input id="empty" maxlength="-2" minlength="abc" placeholder="   " autocomplete="" aria-label=" ">
      <input id="labelled" aria-labelledby="missing blank-label" placeholder="ignored">
      <span id="blank-label">   </span>
      <select id="empty-select"><option value="">Pick</option></select>
    `;

    const descriptors = extractor.extract(document.body).map((snapshot) => snapshot.descriptor);
    expect(descriptors[0]).toEqual({
      fieldId: 'f1',
      kind: 'text',
      inputType: 'text',
      label: 'empty',
      required: false,
    });
    expect(descriptors[1].label).toBe('ignored');
    expect(descriptors[2]).toMatchObject({
      fieldId: 'f3',
      kind: 'select',
      label: 'empty-select',
      required: false,
      options: [],
    });
  });
});

describe('nearby visible label fallback', () => {
  it('resolves distinct question labels for the reported questionnaire markup', () => {
    document.body.innerHTML = `
      <div class="question">
        <label for="answers.0.answer">1. Tenes experiencia profesional con React y/o Angular?</label>
        <p>Campo obligatorio</p>
        <textarea placeholder="Ingresa tu respuesta..." maxlength="1000"></textarea>
        <input type="hidden" name="answers.0.question_id" value="hidden-question-id">
      </div>
      <div class="question">
        <label for="answers.1.answer">2. Cuál es tu perfil principal?

          1) Backend (Java/Spring)
          2) Frontend (React/Angular)
          3) Full Stack equilibrado</label>
        <textarea placeholder="Ingresa tu respuesta..." maxlength="1000"></textarea>
        <input type="hidden" name="answers.1.question_id" value="hidden-question-id-2">
      </div>
      <div class="question">
        <label for="answers.2.answer">3. Trabajaste con Spring desarrollando APIs REST?</label>
        <textarea placeholder="Ingresa tu respuesta..." maxlength="1000"></textarea>
      </div>
    `;

    const descriptors = extractor.extract(document.body).map((snapshot) => snapshot.descriptor);

    expect(descriptors.map((descriptor) => descriptor.kind)).toEqual([
      'textarea',
      'textarea',
      'textarea',
    ]);
    expect(descriptors.map((descriptor) => descriptor.label)).toEqual([
      '1. Tenes experiencia profesional con React y/o Angular?',
      '2. Cuál es tu perfil principal? 1) Backend (Java/Spring) 2) Frontend (React/Angular) 3) Full Stack equilibrado',
      '3. Trabajaste con Spring desarrollando APIs REST?',
    ]);
    expect(descriptors.map((descriptor) => descriptor.placeholder)).toEqual([
      'Ingresa tu respuesta...',
      'Ingresa tu respuesta...',
      'Ingresa tu respuesta...',
    ]);
    expect(descriptors.every((descriptor) => descriptor.maxLength === 1000)).toBe(true);
    expect(JSON.stringify(descriptors)).not.toContain('hidden-question-id');
    expect(descriptors.map((descriptor) => descriptor.label)).not.toContain('Campo obligatorio');
  });

  it('does not guess a label when the container holds multiple controls', () => {
    document.body.innerHTML = `
      <div class="group">
        <label>Ambiguous group label</label>
        <input placeholder="Fallback one">
        <input placeholder="Fallback two">
      </div>
    `;

    const descriptors = extractor.extract(document.body).map((snapshot) => snapshot.descriptor);
    expect(descriptors.map((descriptor) => descriptor.label)).toEqual([
      'Fallback one',
      'Fallback two',
    ]);
  });

  it('keeps standard label associations ahead of a nearby label', () => {
    document.body.innerHTML = `
      <div class="wrapper">
        <label for="missing-target">Nearby unrelated label</label>
        <label for="email-field">Email address</label>
        <input id="email-field" name="email" placeholder="Enter email">
      </div>
    `;

    const descriptors = extractor.extract(document.body).map((snapshot) => snapshot.descriptor);
    expect(descriptors[0].label).toBe('Email address');
  });

  it('does not reassign a label whose for points to another existing element', () => {
    document.body.innerHTML = `
      <div class="wrapper">
        <label for="other">Other field</label>
        <span id="other"></span>
        <input placeholder="Own placeholder">
      </div>
    `;

    const descriptors = extractor.extract(document.body).map((snapshot) => snapshot.descriptor);
    expect(descriptors[0].label).toBe('Own placeholder');
  });

  it('ignores hidden nearby labels and keeps placeholder fallback', () => {
    document.body.innerHTML = `
      <div class="wrapper">
        <label hidden>Hidden label</label>
        <label aria-hidden="true">Aria hidden label</label>
        <textarea placeholder="Visible placeholder"></textarea>
      </div>
    `;

    const descriptors = extractor.extract(document.body).map((snapshot) => snapshot.descriptor);
    expect(descriptors[0].label).toBe('Visible placeholder');
  });
});
