import type { FieldSnapshot } from './adapters/FieldAdapter';
import type { FieldControl } from './adapters/FieldAdapter';

type ValueControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export class ControlWriter {
  write(snapshot: FieldSnapshot, value: string | boolean): boolean {
    const kind = snapshot.descriptor.kind;
    if (kind === 'text' || kind === 'textarea' || kind === 'select') {
      const control = snapshot.elements[0];
      if (!control || typeof value !== 'string') {
        return false;
      }
      this.setNativeValue(control, value);
      this.dispatchEvents(control);
      return true;
    }

    if (kind === 'checkbox') {
      const control = snapshot.elements[0] as HTMLInputElement | undefined;
      if (!control || typeof value !== 'boolean') {
        return false;
      }
      this.setNativeChecked(control, value);
      this.dispatchEvents(control);
      return true;
    }

    if (kind === 'radio-group') {
      if (typeof value !== 'string') {
        return false;
      }
      const radio = snapshot.elements.find(
        (element): element is HTMLInputElement =>
          element.tagName === 'INPUT' && (element as HTMLInputElement).value === value,
      );
      if (!radio) {
        return false;
      }
      this.setNativeChecked(radio, true);
      this.dispatchEvents(radio);
      return true;
    }
    return false;
  }

  private setNativeValue(control: FieldControl, value: string): void {
    const prototype = this.prototypeFor(control);
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
    if (descriptor?.set) {
      descriptor.set.call(control, value);
    } else {
      (control as ValueControl).value = value;
    }
  }

  private setNativeChecked(control: HTMLInputElement, checked: boolean): void {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'checked');
    if (descriptor?.set) {
      descriptor.set.call(control, checked);
    } else {
      control.checked = checked;
    }
  }

  private prototypeFor(control: FieldControl): object {
    if (control.tagName === 'TEXTAREA') {
      return HTMLTextAreaElement.prototype;
    }
    if (control.tagName === 'SELECT') {
      return HTMLSelectElement.prototype;
    }
    return HTMLInputElement.prototype;
  }

  private dispatchEvents(element: HTMLElement): void {
    element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    element.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }
}
