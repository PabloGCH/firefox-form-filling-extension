import { beforeEach, describe, expect, it } from 'vitest';
import { CssHiddenRule } from '../../src/content/CssHiddenRule';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

const rule = new CssHiddenRule();
let probe: FakeLayoutProbe;
let root: HTMLElement;
let container: HTMLElement;
let control: HTMLInputElement;

beforeEach(() => {
  document.body.innerHTML = '';
  root = document.createElement('div');
  container = document.createElement('div');
  control = document.createElement('input');
  container.append(control);
  root.append(container);
  document.body.append(root);
  probe = new FakeLayoutProbe();
});

function visible(element: Element = control): boolean {
  return rule.check(element, probe).visible;
}

describe('CssHiddenRule', () => {
  it('excludes controls with the hidden attribute on themselves or an ancestor', () => {
    expect(visible()).toBe(true);

    control.setAttribute('hidden', '');
    let result = rule.check(control, probe);
    expect(result.visible).toBe(false);
    expect(result.reason).toContain('hidden attribute');

    control.removeAttribute('hidden');
    container.setAttribute('hidden', '');
    result = rule.check(control, probe);
    expect(result.visible).toBe(false);
    expect(result.reason).toContain('hidden attribute');
  });

  it('excludes display: none on the control or an ancestor while ignoring visible overrides', () => {
    probe.setStyle(control, { display: 'none' });
    expect(visible()).toBe(false);

    probe.setStyle(control, { display: 'inline-block' });
    probe.setStyle(container, { display: 'none' });
    expect(visible()).toBe(false);

    probe.setStyle(container, { display: 'block' });
    expect(visible()).toBe(true);
  });

  it('uses the control computed visibility so a descendant can override hidden ancestors', () => {
    probe.setStyle(control, { visibility: 'hidden' });
    expect(visible()).toBe(false);

    probe.setStyle(control, { visibility: 'collapse' });
    expect(visible()).toBe(false);

    probe.setStyle(control, { visibility: 'visible' });
    probe.setStyle(container, { visibility: 'hidden' });
    probe.setStyle(root, { visibility: 'collapse' });
    expect(visible()).toBe(true);
  });

  it('excludes content-visibility: hidden on the control or an ancestor', () => {
    probe.setStyle(control, { contentVisibility: 'hidden' });
    expect(visible()).toBe(false);

    probe.setStyle(control, { contentVisibility: 'auto' });
    probe.setStyle(container, { contentVisibility: 'hidden' });
    expect(visible()).toBe(false);

    probe.setStyle(container, { contentVisibility: 'visible' });
    expect(visible()).toBe(true);
  });

  it('multiplies opacity across the control and ancestors and excludes zero', () => {
    probe.setStyle(control, { opacity: 0 });
    expect(visible()).toBe(false);

    probe.setStyle(control, { opacity: 1 });
    probe.setStyle(container, { opacity: 0 });
    expect(visible()).toBe(false);

    probe.setStyle(container, { opacity: 0.5 });
    probe.setStyle(root, { opacity: 0.5 });
    probe.setStyle(control, { opacity: 0.5 });
    let result = rule.check(control, probe);
    expect(result.visible).toBe(true);

    probe.setStyle(root, { opacity: 0 });
    result = rule.check(control, probe);
    expect(result.visible).toBe(false);
    expect(result.reason).toContain('transparent');
  });

  it('excludes zero-size controls', () => {
    probe.setRect(control, { width: 0, height: 20 });
    expect(visible()).toBe(false);

    probe.setRect(control, { width: 20, height: 0 });
    expect(visible()).toBe(false);

    probe.setRect(control, { width: 20, height: 20 });
    expect(visible()).toBe(true);
  });
});
