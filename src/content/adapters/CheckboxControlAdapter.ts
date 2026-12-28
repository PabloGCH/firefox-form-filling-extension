import type { FieldKind } from '../../shared/contracts';
import type { FieldAdapter, FieldControl } from './FieldAdapter';

export class CheckboxControlAdapter implements FieldAdapter {
  readonly kinds: readonly FieldKind[] = ['checkbox'];

  matches(element: Element): boolean {
    return (
      element.tagName === 'INPUT' &&
      ((element as HTMLInputElement).type || '').toLowerCase() === 'checkbox'
    );
  }

  getKind(): FieldKind {
    return 'checkbox';
  }

  isEmpty(elements: FieldControl[]): boolean {
    const checkbox = elements[0] as HTMLInputElement | undefined;
    return !checkbox || !checkbox.checked;
  }
}
