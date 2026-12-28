import type { FieldAdapter, FieldControl, FieldSnapshot } from './adapters/FieldAdapter';
import { CheckboxControlAdapter } from './adapters/CheckboxControlAdapter';
import { RadioGroupAdapter } from './adapters/RadioGroupAdapter';
import { DomLayoutProbe } from './DomLayoutProbe';
import { FieldAdapterRegistry } from './FieldAdapterRegistry';
import { FieldDescriptorFactory } from './FieldDescriptorFactory';
import type { LayoutProbe } from './LayoutProbe';
import { VisibilityInspector } from './VisibilityInspector';

export interface FieldExtractorOptions {
  registry?: FieldAdapterRegistry;
  probe?: LayoutProbe;
  inspector?: VisibilityInspector;
  descriptorFactory?: FieldDescriptorFactory;
}

export interface FieldSnapshotCheck {
  eligible: boolean;
  reason?: string;
}

export class FieldExtractor {
  private readonly registry: FieldAdapterRegistry;
  private readonly probe: LayoutProbe;
  private readonly inspector: VisibilityInspector;
  private readonly descriptorFactory: FieldDescriptorFactory;

  constructor(options: FieldExtractorOptions = {}) {
    this.registry = options.registry ?? new FieldAdapterRegistry();
    this.probe = options.probe ?? new DomLayoutProbe();
    this.inspector = options.inspector ?? new VisibilityInspector();
    this.descriptorFactory = options.descriptorFactory ?? new FieldDescriptorFactory();
  }

  extract(root: Element): FieldSnapshot[] {
    const controls = this.collectControls(root);
    const namedRadios = this.collectNamedRadios(controls);
    const processedGroups = new Set<string>();
    const snapshots: FieldSnapshot[] = [];

    for (const control of controls) {
      if (this.isRadio(control)) {
        const groupName = control.name;
        if (groupName.trim() !== '') {
          if (processedGroups.has(groupName)) {
            continue;
          }
          processedGroups.add(groupName);
          const snapshot = this.buildRadioGroupSnapshot(
            groupName,
            namedRadios.get(groupName) ?? [control],
            snapshots.length + 1,
          );
          if (snapshot) {
            snapshots.push(snapshot);
          }
          continue;
        }
        const standaloneAdapter =
          this.registry.findByKind('checkbox') ?? new CheckboxControlAdapter();
        const snapshot = this.buildSingleSnapshot(
          control,
          standaloneAdapter,
          snapshots.length + 1,
          'radio',
          true,
        );
        if (snapshot) {
          snapshots.push(snapshot);
        }
        continue;
      }

      const adapter = this.registry.findForElement(control);
      if (!adapter) {
        continue;
      }
      const snapshot = this.buildSingleSnapshot(control, adapter, snapshots.length + 1);
      if (snapshot) {
        snapshots.push(snapshot);
      }
    }
    return snapshots;
  }

  checkSnapshot(snapshot: FieldSnapshot, root: Element): FieldSnapshotCheck {
    if (!root.isConnected) {
      return {
        eligible: false,
        reason: 'The selected region is no longer on the page. Select a region again.',
      };
    }
    for (const control of snapshot.elements) {
      if (!control.isConnected) {
        return {
          eligible: false,
          reason: 'Control is no longer connected to the page.',
        };
      }
      if (!root.contains(control)) {
        return {
          eligible: false,
          reason: 'Control is no longer inside the selected region.',
        };
      }
      if (this.isDisabled(control) || this.isReadonly(control)) {
        return { eligible: false, reason: 'Control is disabled or read-only.' };
      }
      if (!this.isVisible(control)) {
        return { eligible: false, reason: 'Control is no longer visible.' };
      }
    }
    if (!snapshot.adapter.isEmpty(snapshot.elements)) {
      return { eligible: false, reason: 'Control already has a value.' };
    }
    return { eligible: true };
  }

  private collectControls(root: Element): FieldControl[] {
    const controls: FieldControl[] = [];
    if (this.isControlElement(root)) {
      controls.push(root);
    }
    for (const element of Array.from(root.querySelectorAll('input, textarea, select'))) {
      if (this.isControlElement(element)) {
        controls.push(element);
      }
    }
    return controls;
  }

  private collectNamedRadios(controls: FieldControl[]): Map<string, HTMLInputElement[]> {
    const groups = new Map<string, HTMLInputElement[]>();
    for (const control of controls) {
      if (!this.isRadio(control)) {
        continue;
      }
      const name = control.name;
      if (name.trim() === '') {
        continue;
      }
      const group = groups.get(name);
      if (group) {
        group.push(control);
      } else {
        groups.set(name, [control]);
      }
    }
    return groups;
  }

  private buildSingleSnapshot(
    control: FieldControl,
    adapter: FieldAdapter,
    index: number,
    inputTypeOverride?: string,
    skipMatchCheck = false,
  ): FieldSnapshot | null {
    if (!this.isControlEligible(control, adapter, [control], skipMatchCheck)) {
      return null;
    }
    const fieldId = `f${index}`;
    const kind = adapter.getKind(control);
    const inputType = inputTypeOverride ?? this.inputTypeFor(control);
    const descriptor = this.descriptorFactory.create({
      fieldId,
      kind,
      elements: [control],
      ...(inputType ? { inputType } : {}),
    });
    return { fieldId, descriptor, elements: [control], adapter };
  }

  private buildRadioGroupSnapshot(
    groupName: string,
    group: HTMLInputElement[],
    index: number,
  ): FieldSnapshot | null {
    if (group.some((radio) => radio.checked)) {
      return null;
    }
    const eligible = group.filter(
      (radio) => !this.isDisabled(radio) && !this.isReadonly(radio) && this.isVisible(radio),
    );
    if (eligible.length === 0) {
      return null;
    }
    const adapter = this.registry.findByKind('radio-group') ?? new RadioGroupAdapter();
    if (!adapter.matches(eligible[0])) {
      return null;
    }
    const fieldId = `f${index}`;
    const descriptor = this.descriptorFactory.create({
      fieldId,
      kind: 'radio-group',
      elements: eligible,
      inputType: 'radio',
      name: groupName,
    });
    return { fieldId, descriptor, elements: eligible, adapter };
  }

  private isControlEligible(
    control: FieldControl,
    adapter: FieldAdapter,
    elements: FieldControl[],
    skipMatchCheck = false,
  ): boolean {
    if (!skipMatchCheck && !adapter.matches(control)) {
      return false;
    }
    if (this.isDisabled(control) || this.isReadonly(control)) {
      return false;
    }
    if (!adapter.isEmpty(elements)) {
      return false;
    }
    return this.isVisible(control);
  }

  private isVisible(element: Element): boolean {
    return this.inspector.isVisible(element, this.probe);
  }

  private isDisabled(control: FieldControl): boolean {
    if (control.disabled || control.hasAttribute('disabled')) {
      return true;
    }
    let current = control.parentElement;
    while (current) {
      if (current.tagName === 'FIELDSET' && (current as HTMLFieldSetElement).disabled) {
        const legend = Array.from(current.children).find((child) => child.tagName === 'LEGEND');
        if (!legend || !legend.contains(control)) {
          return true;
        }
      }
      current = current.parentElement;
    }
    return false;
  }

  private isReadonly(control: FieldControl): boolean {
    const maybeReadonly = control as unknown as { readOnly?: boolean };
    return control.hasAttribute('readonly') || maybeReadonly.readOnly === true;
  }

  private inputTypeFor(control: FieldControl): string | undefined {
    if (control.tagName === 'INPUT') {
      const type = (control as HTMLInputElement).type.toLowerCase();
      return type || 'text';
    }
    return undefined;
  }

  private isRadio(control: FieldControl): control is HTMLInputElement {
    return (
      control.tagName === 'INPUT' && (control as HTMLInputElement).type.toLowerCase() === 'radio'
    );
  }

  private isControlElement(element: Element): element is FieldControl {
    return (
      element.tagName === 'INPUT' ||
      element.tagName === 'TEXTAREA' ||
      element.tagName === 'SELECT'
    );
  }
}
