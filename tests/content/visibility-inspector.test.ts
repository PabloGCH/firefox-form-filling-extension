import { beforeEach, describe, expect, it } from 'vitest';
import { ClipRule } from '../../src/content/ClipRule';
import { VisibilityInspector } from '../../src/content/VisibilityInspector';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

const clipRule = new ClipRule();
const inspector = new VisibilityInspector();
let probe: FakeLayoutProbe;
let container: HTMLElement;
let control: HTMLInputElement;

beforeEach(() => {
  document.body.innerHTML = '';
  container = document.createElement('div');
  control = document.createElement('input');
  container.append(control);
  document.body.append(container);
  probe = new FakeLayoutProbe();
  probe.setStyle(container, { display: 'block' });
  probe.setRect(container, { x: 0, y: 0, width: 100, height: 100 });
  probe.setRect(control, { x: 10, y: 10, width: 50, height: 20 });
});

describe('ClipRule', () => {
  it('excludes controls fully clipped by hidden or clip overflow ancestors', () => {
    probe.setStyle(container, { overflowX: 'hidden', overflowY: 'visible' });
    probe.setRect(control, { x: 150, y: 10, width: 50, height: 20 });
    let result = clipRule.check(control, probe);
    expect(result.visible).toBe(false);
    expect(result.reason).toContain('clipped');

    probe.setStyle(container, { overflowX: 'clip', overflowY: 'visible' });
    result = clipRule.check(control, probe);
    expect(result.visible).toBe(false);

    probe.setStyle(container, { overflowX: 'visible', overflowY: 'hidden' });
    probe.setRect(control, { x: 10, y: 120, width: 50, height: 20 });
    expect(clipRule.check(control, probe).visible).toBe(false);

    probe.setStyle(container, { overflowX: 'visible', overflowY: 'clip' });
    probe.setRect(container, { x: 0, y: 0, width: 100, height: 0 });
    probe.setRect(control, { x: 10, y: 10, width: 50, height: 20 });
    expect(clipRule.check(control, probe).visible).toBe(false);
  });

  it('keeps controls that partially intersect or lie within clipped ancestors', () => {
    probe.setStyle(container, { overflowX: 'hidden', overflowY: 'hidden' });
    probe.setRect(control, { x: 80, y: 10, width: 50, height: 20 });
    expect(clipRule.check(control, probe).visible).toBe(true);

    probe.setRect(control, { x: 100, y: 10, width: 50, height: 20 });
    expect(clipRule.check(control, probe).visible).toBe(false);

    probe.setRect(control, { x: 0, y: 0, width: 100, height: 100 });
    expect(clipRule.check(control, probe).visible).toBe(true);
  });

  it('treats auto and scroll overflow containers as scroll-reachable', () => {
    probe.setStyle(container, { overflowX: 'auto', overflowY: 'auto' });
    probe.setRect(control, { x: 500, y: 500, width: 50, height: 20 });
    expect(clipRule.check(control, probe).visible).toBe(true);

    probe.setStyle(container, { overflowX: 'scroll', overflowY: 'scroll' });
    expect(clipRule.check(control, probe).visible).toBe(true);

    probe.setStyle(container, { overflowX: 'visible', overflowY: 'visible' });
    expect(clipRule.check(control, probe).visible).toBe(true);
  });
});

describe('VisibilityInspector', () => {
  it('composes CSS-hidden and clipping rules', () => {
    expect(inspector.isVisible(control, probe)).toBe(true);

    probe.setStyle(control, { display: 'none' });
    expect(inspector.check(control, probe)).toMatchObject({
      visible: false,
      reason: expect.stringContaining('display'),
    });

    probe.setStyle(control, { display: 'block' });
    probe.setStyle(container, { overflowX: 'hidden' });
    probe.setRect(control, { x: 150, y: 10, width: 50, height: 20 });
    expect(inspector.isVisible(control, probe)).toBe(false);
  });

  it('keeps offscreen below-the-fold controls eligible', () => {
    probe.viewport = { x: 0, y: 0, width: 1000, height: 800 };
    probe.setRect(control, { x: 20, y: 5000, width: 100, height: 24 });
    expect(inspector.isVisible(control, probe)).toBe(true);

    probe.setStyle(container, { overflowY: 'auto' });
    probe.setRect(container, { x: 0, y: 4800, width: 200, height: 100 });
    probe.setRect(control, { x: 20, y: 5100, width: 100, height: 24 });
    expect(clipRule.check(control, probe).visible).toBe(true);
    expect(inspector.isVisible(control, probe)).toBe(true);
  });
});
