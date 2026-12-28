import { beforeEach, describe, expect, it } from 'vitest';
import { CheckboxControlAdapter } from '../../src/content/adapters/CheckboxControlAdapter';
import { RadioGroupAdapter } from '../../src/content/adapters/RadioGroupAdapter';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

let probe: FakeLayoutProbe;
let extractor: FieldExtractor;

beforeEach(() => {
  document.body.innerHTML = '';
  probe = new FakeLayoutProbe();
  extractor = new FieldExtractor({ probe });
});

function setup(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body;
}

describe('FieldExtractor control eligibility', () => {
  it('includes only empty supported controls and preserves document order with sequential ids', () => {
    const root = setup(`
      <form>
        <input id="text" type="text" name="fullName">
        <textarea id="notes" name="notes"></textarea>
        <select id="country" name="country">
          <option value="">Choose</option>
          <option value="CA">Canada</option>
        </select>
        <input id="agree" type="checkbox" name="agree">
        <input id="existing" type="text" value="keep">
        <input id="spaces" type="text" value=" ">
        <input id="disabled" type="text" disabled>
        <fieldset disabled><input id="fieldset-child" type="text"></fieldset>
        <input id="readonly" type="text" readonly>
        <input id="password" type="password">
        <input id="file" type="file">
        <input id="hidden" type="hidden">
        <input id="button" type="button">
        <input id="submit" type="submit">
        <input id="reset" type="reset">
        <input id="image" type="image">
        <input id="range" type="range">
        <input id="color" type="color">
        <select id="multi" multiple><option value="a">A</option></select>
        <div id="editable" contenteditable="true">direct editable</div>
        <input id="checked" type="checkbox" checked>
        <select id="preselected">
          <option value="a">A</option>
          <option value="b" selected>B</option>
        </select>
      </form>
    `);

    const snapshots = extractor.extract(root);
    expect(snapshots.map((snapshot) => snapshot.fieldId)).toEqual(['f1', 'f2', 'f3', 'f4']);
    expect(snapshots.map((snapshot) => snapshot.descriptor.kind)).toEqual([
      'text',
      'textarea',
      'select',
      'checkbox',
    ]);
    expect(snapshots.map((snapshot) => snapshot.descriptor.name)).toEqual([
      'fullName',
      'notes',
      'country',
      'agree',
    ]);
    for (const snapshot of snapshots) {
      expect(snapshot.elements).toHaveLength(1);
    }
    expect(snapshots[0].descriptor.kind).toBe('text');
    expect(snapshots[1].elements[0]).toBe(document.querySelector('#notes'));
    expect(snapshots[2].elements[0]).toBe(document.querySelector('#country'));
    expect(snapshots[3].adapter).toBeInstanceOf(CheckboxControlAdapter);
  });

  it('supports text-like input types and a selected control as the extraction root', () => {
    setup(`
      <input id="email" type="email">
      <input id="number" type="number">
      <input id="date" type="date">
      <input id="time" type="time">
      <input id="url" type="url">
    `);
    expect(extractor.extract(document.body).map((s) => s.descriptor.inputType)).toEqual([
      'email',
      'number',
      'date',
      'time',
      'url',
    ]);

    const single = document.querySelector('#number') as HTMLInputElement;
    const snapshots = extractor.extract(single);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].fieldId).toBe('f1');
    expect(snapshots[0].elements).toEqual([single]);
  });
});

describe('FieldExtractor radio handling', () => {
  it('groups named radios, filters hidden/disabled options, and uses the fieldset legend', () => {
    setup(`
      <fieldset>
        <legend>Contact method</legend>
        <label><input id="r-email" type="radio" name="contact" value="email">Email</label>
        <label><input id="r-phone" type="radio" name="contact" value="phone">Phone</label>
        <label><input id="r-hidden" type="radio" name="contact" value="hidden">Hidden</label>
        <label><input id="r-disabled" type="radio" name="contact" value="disabled" disabled>Off</label>
      </fieldset>
    `);
    probe.setStyle(document.querySelector('#r-hidden')!, { display: 'none' });

    const snapshots = extractor.extract(document.body);
    expect(snapshots).toHaveLength(1);
    const snapshot = snapshots[0];
    expect(snapshot.fieldId).toBe('f1');
    expect(snapshot.adapter).toBeInstanceOf(RadioGroupAdapter);
    expect(snapshot.elements.map((element) => element.id)).toEqual(['r-email', 'r-phone']);
    expect(snapshot.descriptor).toMatchObject({
      fieldId: 'f1',
      kind: 'radio-group',
      inputType: 'radio',
      name: 'contact',
      label: 'Contact method',
      required: false,
      options: [
        { value: 'email', label: 'Email' },
        { value: 'phone', label: 'Phone' },
      ],
    });
  });

  it('skips a named radio group when any member is already checked, consuming no id', () => {
    setup(`
      <fieldset>
        <legend>Choice</legend>
        <input id="checked-radio" type="radio" name="choice" value="a" checked>
        <input id="unchecked-radio" type="radio" name="choice" value="b">
      </fieldset>
      <input id="after" type="text" name="after">
    `);

    const snapshots = extractor.extract(document.body);
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0].fieldId).toBe('f1');
    expect(snapshots[0].descriptor.name).toBe('after');
  });

  it('skips named groups with no eligible radios without consuming an id', () => {
    setup(`
      <input id="before" type="text" name="before">
      <input id="a" type="radio" name="invisible" value="a" disabled>
      <input id="b" type="radio" name="invisible" value="b">
      <input id="after" type="text" name="after">
    `);
    probe.setStyle(document.querySelector('#b')!, { display: 'none' });

    const snapshots = extractor.extract(document.body);
    expect(snapshots.map((snapshot) => snapshot.fieldId)).toEqual(['f1', 'f2']);
    expect(snapshots.map((snapshot) => snapshot.descriptor.name)).toEqual(['before', 'after']);
  });

  it('treats unnamed radios as standalone boolean fields using the checkbox adapter', () => {
    setup(`
      <input id="yes" type="radio" value="yes">
      <input id="no" type="radio" value="no">
      <input id="already" type="radio" value="already" checked>
      <input id="agree" type="checkbox" name="agree">
    `);

    const snapshots = extractor.extract(document.body);
    expect(snapshots.map((snapshot) => snapshot.fieldId)).toEqual(['f1', 'f2', 'f3']);
    expect(snapshots[0].adapter).toBeInstanceOf(CheckboxControlAdapter);
    expect(snapshots[0].descriptor).toMatchObject({
      fieldId: 'f1',
      kind: 'checkbox',
      inputType: 'radio',
      label: 'yes',
      required: false,
    });
    expect(snapshots[0].descriptor.options).toBeUndefined();
    expect(snapshots[0].elements).toEqual([document.querySelector('#yes')]);
    expect(snapshots[1].descriptor.inputType).toBe('radio');
    expect(snapshots[2].descriptor).toMatchObject({
      fieldId: 'f3',
      kind: 'checkbox',
      inputType: 'checkbox',
      name: 'agree',
    });
  });
});

describe('FieldExtractor visibility integration', () => {
  it('excludes hidden and occluded controls while keeping offscreen controls eligible', () => {
    setup(`
      <input id="hidden-attr" type="text" hidden>
      <input id="display-none" type="text">
      <input id="visible" type="text">
      <input id="occluded" type="text">
      <input id="offscreen" type="text">
      <div id="overlay"></div>
    `);
    const displayNone = document.querySelector('#display-none')!;
    const visible = document.querySelector('#visible')!;
    const occluded = document.querySelector('#occluded')!;
    const offscreen = document.querySelector('#offscreen')!;
    const overlay = document.querySelector('#overlay')!;
    probe.setStyle(displayNone, { display: 'none' });
    probe.setRect(visible, { x: 10, y: 10, width: 100, height: 20 });
    probe.setRect(occluded, { x: 10, y: 50, width: 100, height: 20 });
    probe.setRect(offscreen, { x: 10, y: 5000, width: 100, height: 20 });
    probe.setDefaultHitElements([overlay, document.body]);
    probe.setHitStack(60, 20, [visible, document.body]);

    const snapshots = extractor.extract(document.body);
    expect(snapshots.map((snapshot) => snapshot.elements[0].id)).toEqual([
      'visible',
      'offscreen',
    ]);
    expect(snapshots.map((snapshot) => snapshot.fieldId)).toEqual(['f1', 'f2']);
  });
});
