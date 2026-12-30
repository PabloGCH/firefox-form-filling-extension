import type {
  FieldDescriptor,
  FieldKind,
  FieldOption,
} from '../shared/contracts';
import type { FieldControl } from './adapters/FieldAdapter';
import { resolveNearbyLabel } from './NearbyLabelResolver';

export interface FieldDescriptorInput {
  fieldId: string;
  kind: FieldKind;
  elements: FieldControl[];
  inputType?: string;
  name?: string;
}

export class FieldDescriptorFactory {
  create(input: FieldDescriptorInput): FieldDescriptor {
    const representative = input.elements[0];
    if (!representative) {
      throw new Error('Cannot describe a field without controls.');
    }

    const descriptor: FieldDescriptor = {
      fieldId: input.fieldId,
      kind: input.kind,
      label:
        input.kind === 'radio-group'
          ? this.resolveGroupLabel(input.name ?? representative.getAttribute('name') ?? '', input.elements)
          : this.resolveLabel(representative),
      required: input.elements.some((element) => this.isRequired(element)),
    };

    const inputType = input.inputType ?? this.inputTypeOf(representative);
    if (inputType) {
      descriptor.inputType = inputType;
    }
    const name = this.nonEmpty(input.name ?? representative.getAttribute('name'));
    if (name) {
      descriptor.name = name;
    }
    if (input.kind === 'text' || input.kind === 'textarea') {
      const placeholder = this.nonEmpty(representative.getAttribute('placeholder'));
      if (placeholder) {
        descriptor.placeholder = placeholder;
      }
    }
    const autocomplete = this.nonEmpty(representative.getAttribute('autocomplete'));
    if (autocomplete) {
      descriptor.autocomplete = autocomplete;
    }

    const maxLength = this.lengthAttribute(representative, 'maxlength');
    if (maxLength !== undefined) {
      descriptor.maxLength = maxLength;
    }
    const minLength = this.lengthAttribute(representative, 'minlength');
    if (minLength !== undefined) {
      descriptor.minLength = minLength;
    }

    if (representative.tagName === 'INPUT') {
      this.copyAttribute(representative, 'min', descriptor, 'min');
      this.copyAttribute(representative, 'max', descriptor, 'max');
      this.copyAttribute(representative, 'step', descriptor, 'step');
      this.copyAttribute(representative, 'pattern', descriptor, 'pattern');
    }

    if (input.kind === 'select') {
      descriptor.options = this.selectOptions(representative as HTMLSelectElement);
    } else if (input.kind === 'radio-group') {
      descriptor.options = input.elements.map((element) =>
        this.radioOption(element as HTMLInputElement),
      );
    }
    return descriptor;
  }

  resolveLabel(control: FieldControl): string {
    const explicit = this.explicitLabel(control);
    if (explicit) {
      return explicit;
    }
    return this.nonEmpty(control.getAttribute('name')) ?? this.nonEmpty(control.getAttribute('id')) ?? '';
  }

  private explicitLabel(control: FieldControl): string {
    for (const label of this.associatedLabels(control)) {
      const text = this.labelText(label);
      if (text) {
        return text;
      }
    }
    const ariaLabel = this.nonEmpty(control.getAttribute('aria-label'));
    if (ariaLabel) {
      return ariaLabel;
    }
    const labelledBy = this.resolveLabelledBy(control);
    if (labelledBy) {
      return labelledBy;
    }
    const nearby = resolveNearbyLabel(control);
    if (nearby) {
      return nearby;
    }
    return this.nonEmpty(control.getAttribute('placeholder')) ?? '';
  }

  private resolveGroupLabel(groupName: string, elements: FieldControl[]): string {
    const first = elements[0];
    let current: Element | null = first?.parentElement ?? null;
    while (current) {
      if (current.tagName === 'FIELDSET') {
        const legend = Array.from(current.children).find((child) => child.tagName === 'LEGEND');
        const legendText = legend ? this.normalize(legend.textContent) : '';
        if (legendText) {
          return legendText;
        }
        const aria = this.ariaText(current);
        if (aria) {
          return aria;
        }
      } else if ((current.getAttribute('role') ?? '').toLowerCase() === 'radiogroup') {
        const aria = this.ariaText(current);
        if (aria) {
          return aria;
        }
      }
      current = current.parentElement;
    }
    return this.normalize(groupName) || (first ? this.resolveLabel(first) : '');
  }

  private ariaText(element: Element): string {
    const ariaLabel = this.nonEmpty(element.getAttribute('aria-label'));
    if (ariaLabel) {
      return ariaLabel;
    }
    return this.resolveLabelledBy(element);
  }

  private associatedLabels(control: FieldControl): HTMLLabelElement[] {
    const labels: HTMLLabelElement[] = [];
    const seen = new Set<HTMLLabelElement>();
    const add = (label: Element | null): void => {
      if (!label || label.tagName !== 'LABEL') {
        return;
      }
      const typed = label as HTMLLabelElement;
      if (!seen.has(typed)) {
        seen.add(typed);
        labels.push(typed);
      }
    };

    const nativeLabels = (control as HTMLInputElement).labels;
    if (nativeLabels) {
      for (const label of Array.from(nativeLabels)) {
        add(label);
      }
    }
    let parent = control.parentElement;
    while (parent) {
      if (parent.tagName === 'LABEL') {
        add(parent);
      }
      parent = parent.parentElement;
    }
    const id = control.getAttribute('id');
    if (id) {
      const candidates = control.ownerDocument.querySelectorAll('label[for]');
      for (const candidate of Array.from(candidates)) {
        if (candidate.getAttribute('for') === id) {
          add(candidate);
        }
      }
    }
    return labels;
  }

  private labelText(label: HTMLLabelElement): string {
    const clone = label.cloneNode(true) as HTMLElement;
    clone
      .querySelectorAll('input, select, textarea, button, script, style')
      .forEach((element) => element.remove());
    return this.normalize(clone.textContent);
  }

  private resolveLabelledBy(element: Element): string {
    const raw = element.getAttribute('aria-labelledby');
    if (!raw) {
      return '';
    }
    const parts: string[] = [];
    for (const id of raw.trim().split(/\s+/)) {
      if (!id) {
        continue;
      }
      const referenced = element.ownerDocument.getElementById(id);
      const text = referenced ? this.normalize(referenced.textContent) : '';
      if (text) {
        parts.push(text);
      }
    }
    return parts.join(' ');
  }

  private inputTypeOf(control: FieldControl): string | undefined {
    if (control.tagName !== 'INPUT') {
      return undefined;
    }
    const type = (control as HTMLInputElement).type.toLowerCase();
    return type || 'text';
  }

  private selectOptions(select: HTMLSelectElement): FieldOption[] {
    const options: FieldOption[] = [];
    for (const option of Array.from(select.options)) {
      if (option.disabled || option.value === '') {
        continue;
      }
      const label = this.normalize(option.label) || this.normalize(option.textContent) || option.value;
      options.push({ value: option.value, label });
    }
    return options;
  }

  private radioOption(radio: HTMLInputElement): FieldOption {
    const value = radio.value || 'on';
    const label =
      this.explicitLabel(radio) || this.nonEmpty(radio.getAttribute('id')) || value;
    return { value, label };
  }

  private lengthAttribute(element: Element, name: string): number | undefined {
    if (element.tagName !== 'INPUT' && element.tagName !== 'TEXTAREA') {
      return undefined;
    }
    const raw = element.getAttribute(name);
    if (raw === null) {
      return undefined;
    }
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return undefined;
    }
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : undefined;
  }

  private copyAttribute(
    element: Element,
    attribute: string,
    descriptor: FieldDescriptor,
    key: 'min' | 'max' | 'step' | 'pattern',
  ): void {
    const value = this.nonEmpty(element.getAttribute(attribute));
    if (value !== null) {
      descriptor[key] = value;
    }
  }

  private isRequired(element: FieldControl): boolean {
    return element.hasAttribute('required') || (element as HTMLInputElement).required === true;
  }

  private nonEmpty(value: string | null | undefined): string | null {
    if (typeof value !== 'string') {
      return null;
    }
    const normalized = value.replace(/\s+/g, ' ').trim();
    return normalized.length > 0 ? normalized : null;
  }

  private normalize(value: string | null | undefined): string {
    return value ? value.replace(/\s+/g, ' ').trim() : '';
  }
}
