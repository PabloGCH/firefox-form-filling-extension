import { beforeEach, describe, expect, it } from 'vitest';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import { FillPlanner } from '../../src/content/FillPlanner';
import type { FieldSnapshot } from '../../src/content/adapters/FieldAdapter';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

const planner = new FillPlanner();
let extractor: FieldExtractor;

beforeEach(() => {
  document.body.innerHTML = '';
  extractor = new FieldExtractor({ probe: new FakeLayoutProbe() });
});

function extractSnapshots(html: string): FieldSnapshot[] {
  document.body.innerHTML = html;
  return extractor.extract(document.body);
}

const basicForm = `
  <input id="name" name="name" placeholder="Full name">
  <textarea id="bio" name="bio" placeholder="Bio"></textarea>
  <select id="country" name="country">
    <option value="">Choose</option>
    <option value="CA">Canada</option>
    <option value="US">United States</option>
  </select>
  <input id="agree" type="checkbox" name="agree" aria-label="Agree">
  <fieldset>
    <legend>Contact method</legend>
    <input id="email" type="radio" name="contact" value="email">
    <input id="phone" type="radio" name="contact" value="phone">
  </fieldset>
`;

describe('FillPlanner valid suggestions', () => {
  it('accepts validated values for text, textarea, select, checkbox, and radio groups', () => {
    const snapshots = extractSnapshots(basicForm);
    const plan = planner.plan(snapshots, [
      { fieldId: 'f1', value: 'Ada Lovelace' },
      { fieldId: 'f2', value: 'Pioneer of computing' },
      { fieldId: 'f3', value: 'CA' },
      { fieldId: 'f4', value: true },
      { fieldId: 'f5', value: 'email' },
    ]);

    expect(plan.rejected).toEqual([]);
    expect(plan.fills.map((fill) => fill.snapshot.fieldId)).toEqual([
      'f1',
      'f2',
      'f3',
      'f4',
      'f5',
    ]);
    expect(plan.fills.map((fill) => fill.value)).toEqual([
      'Ada Lovelace',
      'Pioneer of computing',
      'CA',
      true,
      'email',
    ]);
    expect(plan.fills[0].snapshot.descriptor.label).toBe('Full name');
    expect(plan.fills[4].snapshot.descriptor.kind).toBe('radio-group');

    const booleanPlan = planner.plan(snapshots, [{ fieldId: 'f4', value: false }]);
    expect(booleanPlan.rejected).toEqual([]);
    expect(booleanPlan.fills).toHaveLength(1);
    expect(booleanPlan.fills[0].value).toBe(false);
  });
});

describe('FillPlanner rejected suggestions', () => {
  it('rejects unknown field identifiers while keeping valid suggestions', () => {
    const snapshots = extractSnapshots('<input id="name" placeholder="Full name">');
    const plan = planner.plan(snapshots, [
      { fieldId: 'f1', value: 'Ada' },
      { fieldId: 'f99', value: 'Nope' },
    ]);

    expect(plan.fills.map((fill) => fill.snapshot.fieldId)).toEqual(['f1']);
    expect(plan.fills[0].value).toBe('Ada');
    expect(plan.rejected).toEqual([
      {
        fieldId: 'f99',
        label: 'f99',
        reason: expect.stringContaining('Unknown field identifier'),
      },
    ]);
  });

  it('rejects every duplicate suggestion for a field while keeping other fields', () => {
    const snapshots = extractSnapshots(`
      <input id="first" placeholder="First">
      <input id="second" placeholder="Second">
    `);
    const plan = planner.plan(snapshots, [
      { fieldId: 'f1', value: 'Ada' },
      { fieldId: 'f1', value: 'Grace' },
      { fieldId: 'f2', value: 'Lovelace' },
    ]);

    expect(plan.fills.map((fill) => fill.snapshot.fieldId)).toEqual(['f2']);
    expect(plan.fills[0].value).toBe('Lovelace');
    expect(plan.rejected).toEqual([
      {
        fieldId: 'f1',
        label: 'First',
        reason: expect.stringContaining('Duplicate'),
      },
      {
        fieldId: 'f1',
        label: 'First',
        reason: expect.stringContaining('Duplicate'),
      },
    ]);
  });

  it('rejects malformed entries and non-array collections without throwing', () => {
    const snapshots = extractSnapshots('<input id="name" placeholder="Name">');
    const malformed = planner.plan(snapshots, [
      null,
      'text',
      [],
      {},
      { fieldId: 42, value: 'Ada' },
      { fieldId: '  ', value: 'Ada' },
      { fieldId: 'f1' },
      { fieldId: 'f1', value: undefined },
    ]);

    expect(malformed.fills).toEqual([]);
    expect(malformed.rejected).toHaveLength(8);
    expect(malformed.rejected[0].reason).toContain('object');
    expect(malformed.rejected[1].reason).toContain('object');
    expect(malformed.rejected[2].reason).toContain('object');
    expect(malformed.rejected[3].reason).toContain('field identifier');
    expect(malformed.rejected[4].reason).toContain('field identifier');
    expect(malformed.rejected[5].reason).toContain('field identifier');
    expect(malformed.rejected[6]).toMatchObject({
      fieldId: 'f1',
      label: 'Name',
      reason: expect.stringContaining('missing a value'),
    });
    expect(malformed.rejected[7].reason).toContain('missing a value');

    const mixed = planner.plan(snapshots, [null, { fieldId: 'f1', value: 'Ada' }]);
    expect(mixed.fills.map((fill) => fill.value)).toEqual(['Ada']);
    expect(mixed.rejected).toHaveLength(1);
    expect(mixed.rejected[0]).toMatchObject({
      label: 'Suggestion',
      reason: expect.stringContaining('object'),
    });

    const nonArray = planner.plan(snapshots, { fieldId: 'f1', value: 'Ada' });
    expect(nonArray).toEqual({
      fills: [],
      rejected: [
        {
          label: 'Model suggestions',
          reason: expect.stringContaining('array'),
        },
      ],
    });
  });

  it('reports validation failures with labels and reasons while applying valid fills', () => {
    const snapshots = extractSnapshots(`
      <input id="age" type="number" min="1" max="10" step="0.5" placeholder="Age">
      <input id="date" type="date" min="2024-01-01" max="2024-12-31" placeholder="Date">
      <input id="short" maxlength="5" placeholder="Short">
      <select id="country" name="country">
        <option value="">Choose</option>
        <option value="CA">Canada</option>
        <option value="US">United States</option>
      </select>
      <fieldset>
        <legend>Contact</legend>
        <input type="radio" name="contact" value="email">
        <input type="radio" name="contact" value="phone">
      </fieldset>
      <input id="agree" type="checkbox" name="agree" aria-label="Agree">
      <input id="valid" maxlength="20" placeholder="Valid">
    `);
    const plan = planner.plan(snapshots, [
      { fieldId: 'f1', value: '11' },
      { fieldId: 'f2', value: '2024-02-30' },
      { fieldId: 'f3', value: 'toolong' },
      { fieldId: 'f4', value: 'MX' },
      { fieldId: 'f5', value: 'fax' },
      { fieldId: 'f6', value: 'yes' },
      { fieldId: 'f7', value: 'Ada' },
    ]);

    expect(plan.fills.map((fill) => fill.snapshot.fieldId)).toEqual(['f7']);
    expect(plan.fills[0].value).toBe('Ada');
    expect(plan.rejected.map((issue) => issue.fieldId)).toEqual([
      'f1',
      'f2',
      'f3',
      'f4',
      'f5',
      'f6',
    ]);
    expect(plan.rejected.map((issue) => issue.label)).toEqual([
      'Age',
      'Date',
      'Short',
      'country',
      'Contact',
      'Agree',
    ]);
    expect(plan.rejected[0].reason).toContain('at most 10');
    expect(plan.rejected[1].reason).toContain('valid date');
    expect(plan.rejected[2].reason).toContain('maximum length');
    expect(plan.rejected[3].reason).toContain('not an available option');
    expect(plan.rejected[4].reason).toContain('not an available option');
    expect(plan.rejected[5].reason).toContain('boolean');
  });
});
