import type { FieldKind } from '../../shared/contracts';
import type { FieldAdapter, FieldControl } from './FieldAdapter';

const TEXT_INPUT_TYPES = new Set([
  'text',
  'email',
  'url',
  'tel',
  'search',
  'number',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
]);

export class TextControlAdapter implements FieldAdapter {
  readonly kinds: readonly FieldKind[] = ['text', 'textarea'];

  matches(element: Element): boolean {
    if (element.tagName === 'TEXTAREA') {
      return true;
    }
    if (element.tagName !== 'INPUT') {
      return false;
    }
    const type = ((element as HTMLInputElement).type || 'text').toLowerCase();
    return TEXT_INPUT_TYPES.has(type);
  }

  getKind(element: FieldControl): FieldKind {
    return element.tagName === 'TEXTAREA' ? 'textarea' : 'text';
  }

  isEmpty(elements: FieldControl[]): boolean {
    const control = elements[0] as HTMLInputElement | HTMLTextAreaElement | undefined;
    return !control || control.value === '';
  }
}
