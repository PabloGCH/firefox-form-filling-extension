import type { FieldKind, FieldSnapshotBase } from '../../shared/contracts';

export type FieldControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export interface FieldAdapter {
  readonly kinds: readonly FieldKind[];
  matches(element: Element): boolean;
  getKind(element: FieldControl): FieldKind;
  isEmpty(elements: FieldControl[]): boolean;
}

export interface FieldSnapshot extends FieldSnapshotBase {
  elements: FieldControl[];
  adapter: FieldAdapter;
}
