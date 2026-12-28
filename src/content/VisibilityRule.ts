import type { LayoutProbe } from './LayoutProbe';

export interface VisibilityResult {
  visible: boolean;
  reason?: string;
}

export interface VisibilityRule {
  check(element: Element, probe: LayoutProbe): VisibilityResult;
}

export function visibleResult(): VisibilityResult {
  return { visible: true };
}

export function hiddenResult(reason: string): VisibilityResult {
  return { visible: false, reason };
}
