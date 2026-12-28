import { describe, expect, it } from 'vitest';
import { DomLayoutProbe } from '../../src/content/DomLayoutProbe';

describe('DomLayoutProbe', () => {
  it('reads computed styles, rects, ancestor chains, and viewport size from the DOM', () => {
    document.body.innerHTML = `
      <div id="outer">
        <div id="middle"><input id="field" /></div>
      </div>
    `;
    const probe = new DomLayoutProbe(document);
    const field = document.querySelector('#field') as HTMLInputElement;
    field.style.display = 'inline-block';
    field.style.visibility = 'hidden';
    field.style.opacity = '0.25';
    field.style.setProperty('content-visibility', 'hidden');
    field.style.overflow = 'hidden';

    const style = probe.getStyle(field);
    expect(style.display).toBe('inline-block');
    expect(style.visibility).toBe('hidden');
    expect(style.opacity).toBe(0.25);
    expect(style.contentVisibility).toBe('hidden');
    expect(style.overflowX).toBe('hidden');
    expect(style.overflowY).toBe('hidden');

    const rect = probe.getRect(field);
    const nativeRect = field.getBoundingClientRect();
    expect(rect).toEqual({
      x: nativeRect.x,
      y: nativeRect.y,
      width: nativeRect.width,
      height: nativeRect.height,
    });

    expect(
      probe.getAncestors(field).map((element) => element.id || element.tagName.toLowerCase()),
    ).toEqual(['middle', 'outer', 'body', 'html']);
    const viewport = probe.getViewport();
    expect(viewport.x).toBe(0);
    expect(viewport.y).toBe(0);
    expect(viewport.width).toBe(window.innerWidth);
    expect(viewport.height).toBe(window.innerHeight);
    expect(Array.isArray(probe.elementsFromPoint(1, 1))).toBe(true);
  });
});
