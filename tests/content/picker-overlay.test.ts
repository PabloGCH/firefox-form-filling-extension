import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PickerOverlay } from '../../src/content/PickerOverlay';

let capturedRoot: ShadowRoot | null = null;

function captureShadowRoots(): ShadowRoot {
  capturedRoot = null;
  const original = Element.prototype.attachShadow;
  vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (
    this: Element,
    init: ShadowRootInit,
  ) {
    const root = original.call(this, init);
    capturedRoot = root;
    return root;
  });
  return capturedRoot as unknown as ShadowRoot;
}

function currentRoot(): ShadowRoot {
  if (!capturedRoot) {
    throw new Error('No shadow root was captured.');
  }
  return capturedRoot;
}

function setRect(
  element: Element,
  left: number,
  top: number,
  width: number,
  height: number,
): void {
  element.getBoundingClientRect = () =>
    ({
      x: left,
      y: top,
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      toJSON: () => ({}),
    }) as DOMRect;
}

beforeEach(() => {
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.restoreAllMocks();
  document.querySelectorAll('[data-form-filler-picker]').forEach((host) => host.remove());
});

describe('PickerOverlay', () => {
  it('uses a closed shadow root, stays out of page layout, and closes from Cancel', () => {
    captureShadowRoots();
    const onCancel = vi.fn();
    const form = document.createElement('form');
    document.body.append(form);
    const bodyChildrenBefore = document.body.children.length;

    const overlay = new PickerOverlay({ document, onCancel });
    expect(overlay.isOpen).toBe(false);
    expect(document.querySelector('[data-form-filler-picker]')).toBeNull();

    overlay.open();
    const host = document.querySelector('[data-form-filler-picker]') as HTMLElement;
    expect(host).not.toBeNull();
    expect(overlay.isOpen).toBe(true);
    expect(host.parentElement).toBe(document.documentElement);
    expect(host.shadowRoot).toBeNull();
    expect(host.style.position).toBe('fixed');
    expect(host.style.pointerEvents).toBe('none');
    expect(host.style.zIndex).toBe('2147483647');
    expect(document.body.children.length).toBe(bodyChildrenBefore);
    expect(document.body.firstElementChild).toBe(form);

    const root = currentRoot();
    expect(root.host).toBe(host);
    expect(root.textContent).toContain('Click an element to select a region');
    const banner = root.querySelector('.ff-picker-banner') as HTMLElement;
    const cancel = root.querySelector('.ff-picker-cancel') as HTMLButtonElement;
    const highlight = root.querySelector('.ff-picker-highlight') as HTMLElement;
    expect(banner.style.pointerEvents).toBe('auto');
    expect(banner.style.position).toBe('fixed');
    expect(cancel.type).toBe('button');
    expect(cancel.textContent).toBe('Cancel');
    expect(cancel.style.pointerEvents).toBe('auto');
    expect(highlight.style.position).toBe('fixed');
    expect(highlight.style.pointerEvents).toBe('none');

    cancel.click();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(overlay.isOpen).toBe(false);
    expect(host.isConnected).toBe(false);

    overlay.open();
    expect(overlay.isOpen).toBe(true);
    expect(host.isConnected).toBe(true);
    overlay.open();
    expect(document.querySelectorAll('[data-form-filler-picker]')).toHaveLength(1);
  });

  it('updates and clears the fixed-position highlight rectangle', () => {
    captureShadowRoots();
    const overlay = new PickerOverlay({ document });
    const first = document.createElement('div');
    const second = document.createElement('div');
    document.body.append(first, second);
    setRect(first, 12, 34, 200, 50);
    setRect(second, 5, 6, 70, 80);

    overlay.open();
    const box = currentRoot().querySelector('.ff-picker-highlight') as HTMLElement;
    expect(box.style.display).toBe('none');

    overlay.highlight(first);
    expect(box.style.display).toBe('block');
    expect(box.style.left).toBe('12px');
    expect(box.style.top).toBe('34px');
    expect(box.style.width).toBe('200px');
    expect(box.style.height).toBe('50px');

    overlay.highlight(second);
    expect(box.style.left).toBe('5px');
    expect(box.style.top).toBe('6px');
    expect(box.style.width).toBe('70px');
    expect(box.style.height).toBe('80px');

    setRect(second, 99, 100, 20, 30);
    overlay.refreshHighlight();
    expect(box.style.left).toBe('99px');
    expect(box.style.top).toBe('100px');
    expect(box.style.width).toBe('20px');
    expect(box.style.height).toBe('30px');

    second.remove();
    overlay.refreshHighlight();
    expect(box.style.display).toBe('none');

    overlay.highlight(first);
    overlay.highlight(null);
    expect(box.style.display).toBe('none');
    overlay.close();
  });

  it('identifies events originating from inside its closed shadow tree', () => {
    captureShadowRoots();
    const overlay = new PickerOverlay({ document });
    overlay.open();
    const cancel = currentRoot().querySelector('.ff-picker-cancel') as HTMLButtonElement;
    const inside = new MouseEvent('click', { bubbles: true, composed: true, cancelable: true });
    cancel.dispatchEvent(inside);
    expect(overlay.ownsEvent(inside)).toBe(true);

    const outside = document.createElement('button');
    document.body.append(outside);
    const external = new MouseEvent('click', { bubbles: true, composed: true, cancelable: true });
    outside.dispatchEvent(external);
    expect(overlay.ownsEvent(external)).toBe(false);
    overlay.close();
  });
});
