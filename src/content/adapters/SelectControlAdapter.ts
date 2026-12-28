import type { FieldKind } from '../../shared/contracts';
import type { FieldAdapter, FieldControl } from './FieldAdapter';

export class SelectControlAdapter implements FieldAdapter {
  readonly kinds: readonly FieldKind[] = ['select'];

  matches(element: Element): boolean {
    return element.tagName === 'SELECT' && !(element as HTMLSelectElement).multiple;
  }

  getKind(): FieldKind {
    return 'select';
  }

  isEmpty(elements: FieldControl[]): boolean {
    const select = elements[0] as HTMLSelectElement | undefined;
    if (!select) {
      return true;
    }
    return select.selectedIndex < 0 || select.value === '';
  }
}
