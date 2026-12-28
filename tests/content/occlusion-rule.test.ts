import { beforeEach, describe, expect, it } from 'vitest';
import { OcclusionRule } from '../../src/content/OcclusionRule';
import { VisibilityInspector } from '../../src/content/VisibilityInspector';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

const rule = new OcclusionRule();
const inspector = new VisibilityInspector();
let probe: FakeLayoutProbe;
let overlay: HTMLElement;
let control: HTMLInputElement;

beforeEach(() => {
  document.body.innerHTML = '';
  overlay = document.createElement('div');
  control = document.createElement('input');
  document.body.append(control, overlay);
  probe = new FakeLayoutProbe();
  probe.setRect(control, { x: 10, y: 10, width: 100, height: 40 });
});

describe('OcclusionRule', () => {
  it('excludes controls fully covered by an unrelated top-painted element', () => {
    probe.setDefaultHitElements([overlay, control, document.body]);
    const result = rule.check(control, probe);
    expect(result.visible).toBe(false);
    expect(result.reason).toContain('occluded');
    expect(inspector.isVisible(control, probe)).toBe(false);
  });

  it('keeps controls when at least one sample point reaches the control', () => {
    probe.setDefaultHitElements([overlay, control, document.body]);
    probe.setHitStack(60, 30, [control, document.body]);
    expect(rule.check(control, probe).visible).toBe(true);

    probe.setHitStack(60, 30, [overlay, control, document.body]);
    expect(rule.check(control, probe).visible).toBe(false);
  });

  it('keeps controls when the top hit element is a descendant of the control', () => {
    const select = document.createElement('select');
    const option = document.createElement('option');
    select.append(option);
    document.body.append(select);
    probe.setRect(select, { x: 10, y: 10, width: 100, height: 40 });
    probe.setDefaultHitElements([option, select, document.body]);
    expect(rule.check(select, probe).visible).toBe(true);

    const wrapper = document.createElement('div');
    wrapper.append(select);
    probe.setDefaultHitElements([wrapper, select]);
    expect(rule.check(select, probe).visible).toBe(true);
  });

  it('bypasses viewport hit testing for offscreen controls', () => {
    probe.setDefaultHitElements([overlay]);
    probe.setRect(control, { x: 20, y: 5000, width: 100, height: 24 });
    expect(rule.check(control, probe).visible).toBe(true);
    expect(probe.hitTests).toHaveLength(0);

    probe.setRect(control, { x: 20, y: -200, width: 100, height: 24 });
    expect(rule.check(control, probe).visible).toBe(true);
    expect(probe.hitTests).toHaveLength(0);

    probe.setRect(control, { x: 2000, y: 20, width: 100, height: 24 });
    expect(rule.check(control, probe).visible).toBe(true);
    expect(probe.hitTests).toHaveLength(0);

    expect(inspector.isVisible(control, probe)).toBe(true);
  });

  it('samples only the portion of a control intersecting the viewport', () => {
    probe.viewport = { x: 0, y: 0, width: 100, height: 100 };
    probe.setRect(control, { x: 50, y: 90, width: 100, height: 40 });
    probe.setDefaultHitElements([control]);
    expect(rule.check(control, probe).visible).toBe(true);
    expect(probe.hitTests.length).toBeGreaterThan(0);
    for (const point of probe.hitTests) {
      expect(point.x).toBeGreaterThanOrEqual(50);
      expect(point.x).toBeLessThanOrEqual(100);
      expect(point.y).toBeGreaterThanOrEqual(90);
      expect(point.y).toBeLessThanOrEqual(100);
    }
  });

  it('treats missing hit information as not occluded', () => {
    probe.setDefaultHitElements([]);
    expect(rule.check(control, probe).visible).toBe(true);
  });
});
