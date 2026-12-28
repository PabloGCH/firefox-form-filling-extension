import type { FieldKind } from '../../shared/contracts';
import type { FieldAdapter, FieldControl } from './FieldAdapter';

export class RadioGroupAdapter implements FieldAdapter {
  readonly kinds: readonly FieldKind[] = ['radio-group'];

  matches(element: Element): boolean {
    return (
      element.tagName === 'INPUT' &&
      ((element as HTMLInputElement).type || '').toLowerCase() === 'radio'
    );
  }

  getKind(): FieldKind {
    return 'radio-group';
  }

  isEmpty(elements: FieldControl[]): boolean {
    return elements.every((element) => !(element as HTMLInputElement).checked);
  }
}
