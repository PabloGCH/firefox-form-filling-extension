import type { FieldControl } from './adapters/FieldAdapter';

export function resolveNearbyLabel(control: FieldControl): string {
  const documentRef = control.ownerDocument;
  let container = control.parentElement;
  while (container && container !== documentRef.documentElement) {
    const controls = Array.from(
      container.querySelectorAll('input, select, textarea'),
    ).filter(isLabelableControl);
    if (controls.length > 1) {
      return '';
    }
    if (controls.length === 1) {
      for (const element of Array.from(container.querySelectorAll('label'))) {
        const label = element as HTMLLabelElement;
        if (belongsToAnotherElement(label, control) || isHiddenLabel(label)) {
          continue;
        }
        const text = labelText(label);
        if (text) {
          return text;
        }
      }
    }
    container = container.parentElement;
  }
  return '';
}

function isLabelableControl(element: Element): boolean {
  if (element.tagName === 'SELECT' || element.tagName === 'TEXTAREA') {
    return true;
  }
  if (element.tagName !== 'INPUT') {
    return false;
  }
  const type = (element.getAttribute('type') ?? 'text').trim().toLowerCase();
  return type !== 'hidden';
}

function belongsToAnotherElement(label: HTMLLabelElement, control: FieldControl): boolean {
  const targetId = label.getAttribute('for');
  if (!targetId) {
    return false;
  }
  const target = label.ownerDocument.getElementById(targetId);
  return target !== null && target !== control;
}

function isHiddenLabel(label: Element): boolean {
  return label.closest('[hidden], [aria-hidden="true"]') !== null;
}

function labelText(label: HTMLLabelElement): string {
  const clone = label.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll('input, select, textarea, button, script, style')
    .forEach((element) => element.remove());
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
}
