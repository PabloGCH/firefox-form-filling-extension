import { ClipRule } from './ClipRule';
import { CssHiddenRule } from './CssHiddenRule';
import type { LayoutProbe } from './LayoutProbe';
import { OcclusionRule } from './OcclusionRule';
import {
  visibleResult,
  type VisibilityResult,
  type VisibilityRule,
} from './VisibilityRule';

export class VisibilityInspector {
  private readonly rules: VisibilityRule[];

  constructor(
    rules: VisibilityRule[] = [new CssHiddenRule(), new ClipRule(), new OcclusionRule()],
  ) {
    this.rules = rules;
  }

  check(element: Element, probe: LayoutProbe): VisibilityResult {
    for (const rule of this.rules) {
      const result = rule.check(element, probe);
      if (!result.visible) {
        return result;
      }
    }
    return visibleResult();
  }

  isVisible(element: Element, probe: LayoutProbe): boolean {
    return this.check(element, probe).visible;
  }
}
