import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PickerOverlay } from '../../src/content/PickerOverlay';
import { RegionPicker } from '../../src/content/RegionPicker';

let root: ShadowRoot | null = null;

function captureShadow(): ShadowRoot {
  root = null;
  const original = Element.prototype.attachShadow;
  vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (
    this: Element,
    init: ShadowRootInit,
  ) {
    const shadow = original.call(this, init);
    root = shadow;
    return shadow;
  });
  return root as unknown as ShadowRoot;
}

function shadow(): ShadowRoot {
  if (!root) {
    throw new Error('No shadow root was captured.');
  }
  return root;
}

function setRect(element: Element, left: number, top: number, width: number, height: number): void {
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

function pointerMove(target: Element): void {
  target.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, cancelable: true }));
}

function pageClick(target: Element): MouseEvent {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.restoreAllMocks();
  document.querySelectorAll('[data-form-filler-picker]').forEach((host) => host.remove());
});

describe('RegionPicker highlighting', () => {
  it('updates the highlight on pointer moves, resize, and scroll', () => {
    captureShadow();
    const first = document.createElement('form');
    const second = document.createElement('section');
    document.body.append(first, second);
    setRect(first, 10, 20, 300, 200);
    setRect(second, 15, 25, 100, 50);
    const picker = new RegionPicker({ document });
    const box = shadow().querySelector('.ff-picker-highlight') as HTMLElement;

    picker.start();
    expect(picker.isActive).toBe(true);
    expect(document.querySelector('[data-form-filler-picker]')).not.toBeNull();

    pointerMove(first);
    expect(box.style.display).toBe('block');
    expect(box.style.left).toBe('10px');
    expect(box.style.top).toBe('20px');
    expect(box.style.width).toBe('300px');
    expect(box.style.height).toBe('200px');

    pointerMove(second);
    expect(box.style.left).toBe('15px');
    expect(box.style.top).toBe('25px');
    expect(box.style.width).toBe('100px');
    expect(box.style.height).toBe('50px');

    setRect(second, 44, 55, 120, 60);
    window.dispatchEvent(new Event('resize'));
    expect(box.style.left).toBe('44px');
    expect(box.style.top).toBe('55px');
    expect(box.style.width).toBe('120px');
    expect(box.style.height).toBe('60px');

    setRect(second, 70, 80, 90, 40);
    window.dispatchEvent(new Event('scroll'));
    expect(box.style.left).toBe('70px');
    expect(box.style.top).toBe('80px');
    expect(box.style.width).toBe('90px');
    expect(box.style.height).toBe('40px');

    second.remove();
    window.dispatchEvent(new Event('resize'));
    expect(box.style.display).toBe('none');
    picker.stop();
  });

  it('ignores pointer movement over the picker controls', () => {
    captureShadow();
    const target = document.createElement('form');
    document.body.append(target);
    setRect(target, 1, 2, 3, 4);
    const picker = new RegionPicker({ document });
    const box = shadow().querySelector('.ff-picker-highlight') as HTMLElement;
    const cancel = shadow().querySelector('.ff-picker-cancel') as HTMLButtonElement;

    picker.start();
    pointerMove(target);
    expect(box.style.left).toBe('1px');
    pointerMove(cancel);
    expect(box.style.left).toBe('1px');
    expect(box.style.display).toBe('block');
    picker.stop();
  });
});

describe('RegionPicker selection and cancellation', () => {
  it('captures clicks, prevents default and propagation, selects the element, and removes listeners', () => {
    captureShadow();
    const form = document.createElement('form');
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Submit';
    form.append(submit);
    const input = document.createElement('input');
    form.append(input);
    document.body.append(form);

    const onSelect = vi.fn();
    const onCancel = vi.fn();
    const picker = new RegionPicker({ document, onSelect, onCancel });
    const formSubmit = vi.spyOn(form, 'submit').mockImplementation(() => undefined);
    const requestSubmit = vi.spyOn(form, 'requestSubmit').mockImplementation(() => undefined);
    let submitClicks = 0;
    let formClicks = 0;
    submit.addEventListener('click', () => {
      submitClicks += 1;
    });
    form.addEventListener('click', () => {
      formClicks += 1;
    });

    picker.start();
    const event = pageClick(submit);
    expect(event.defaultPrevented).toBe(true);
    expect(submitClicks).toBe(0);
    expect(formClicks).toBe(0);
    expect(formSubmit).not.toHaveBeenCalled();
    expect(requestSubmit).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(submit);
    expect(onCancel).not.toHaveBeenCalled();
    expect(picker.isActive).toBe(false);
    expect(document.querySelector('[data-form-filler-picker]')).toBeNull();

    let inputClicks = 0;
    input.addEventListener('click', () => {
      inputClicks += 1;
    });
    const laterClick = pageClick(input);
    expect(laterClick.defaultPrevented).toBe(false);
    expect(inputClicks).toBe(1);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('cancels with Escape and preserves the previously selected target', () => {
    captureShadow();
    const form = document.createElement('form');
    const other = document.createElement('div');
    document.body.append(form, other);
    let selected: Element | null = null;
    const onSelect = vi.fn((element: Element) => {
      selected = element;
    });
    const onCancel = vi.fn();
    const picker = new RegionPicker({ document, onSelect, onCancel });

    picker.start();
    pageClick(form);
    expect(selected).toBe(form);

    picker.start();
    expect(picker.isActive).toBe(true);
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(escape);

    expect(escape.defaultPrevented).toBe(true);
    expect(picker.isActive).toBe(false);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(selected).toBe(form);
    expect(document.querySelector('[data-form-filler-picker]')).toBeNull();

    const afterCancel = pageClick(other);
    expect(afterCancel.defaultPrevented).toBe(false);
    expect(selected).toBe(form);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('ends selection from the Cancel control without changing the selected target', () => {
    captureShadow();
    const form = document.createElement('form');
    form.textContent = 'Existing target';
    const clicked = document.createElement('button');
    document.body.append(form, clicked);
    let selected: Element | null = form;
    const onSelect = vi.fn((element: Element) => {
      selected = element;
    });
    const onCancel = vi.fn();
    const picker = new RegionPicker({ document, onSelect, onCancel });
    let pageClicks = 0;
    document.addEventListener('click', () => {
      pageClicks += 1;
    });
    const cancel = shadow().querySelector('.ff-picker-cancel') as HTMLButtonElement;

    picker.start();
    const event = pageClick(cancel);

    expect(event.defaultPrevented).toBe(true);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    expect(selected).toBe(form);
    expect(picker.isActive).toBe(false);
    expect(document.querySelector('[data-form-filler-picker]')).toBeNull();
    expect(pageClicks).toBe(0);

    let clickedCount = 0;
    clicked.addEventListener('click', () => {
      clickedCount += 1;
    });
    const normal = pageClick(clicked);
    expect(normal.defaultPrevented).toBe(false);
    expect(clickedCount).toBe(1);
    expect(selected).toBe(form);
  });
});

describe('RegionPicker inactive state', () => {
  it('does not highlight or intercept when not started and guards duplicate starts', () => {
    captureShadow();
    const form = document.createElement('form');
    document.body.append(form);
    const onSelect = vi.fn();
    const picker = new RegionPicker({ document, onSelect });
    const box = shadow().querySelector('.ff-picker-highlight') as HTMLElement;

    pointerMove(form);
    expect(box.style.display).toBe('none');
    const click = pageClick(form);
    expect(click.defaultPrevented).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();

    picker.start();
    picker.start();
    expect(document.querySelectorAll('[data-form-filler-picker]')).toHaveLength(1);
    pointerMove(form);
    expect(box.style.display).toBe('block');
    pageClick(form);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('accepts an injected PickerOverlay instance', () => {
    captureShadow();
    const overlay = new PickerOverlay({ document });
    const onSelect = vi.fn();
    const picker = new RegionPicker({ document, overlay, onSelect });
    picker.start();
    expect(overlay.isOpen).toBe(true);
    const form = document.createElement('form');
    document.body.append(form);
    pageClick(form);
    expect(overlay.isOpen).toBe(false);
    expect(onSelect).toHaveBeenCalledWith(form);
  });
});
