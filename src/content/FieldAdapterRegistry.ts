import type { FieldKind } from '../shared/contracts';
import { CheckboxControlAdapter } from './adapters/CheckboxControlAdapter';
import type { FieldAdapter } from './adapters/FieldAdapter';
import { RadioGroupAdapter } from './adapters/RadioGroupAdapter';
import { SelectControlAdapter } from './adapters/SelectControlAdapter';
import { TextControlAdapter } from './adapters/TextControlAdapter';

export class FieldAdapterRegistry {
  private readonly adapters: FieldAdapter[];

  constructor(
    adapters: FieldAdapter[] = [
      new TextControlAdapter(),
      new SelectControlAdapter(),
      new CheckboxControlAdapter(),
      new RadioGroupAdapter(),
    ],
  ) {
    this.adapters = adapters;
  }

  findForElement(element: Element): FieldAdapter | null {
    for (const adapter of this.adapters) {
      if (adapter.matches(element)) {
        return adapter;
      }
    }
    return null;
  }

  findByKind(kind: FieldKind): FieldAdapter | null {
    for (const adapter of this.adapters) {
      if (adapter.kinds.includes(kind)) {
        return adapter;
      }
    }
    return null;
  }
}
