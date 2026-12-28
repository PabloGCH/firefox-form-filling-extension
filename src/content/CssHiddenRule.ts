import type { LayoutProbe } from './LayoutProbe';
import {
  hiddenResult,
  visibleResult,
  type VisibilityResult,
  type VisibilityRule,
} from './VisibilityRule';

export class CssHiddenRule implements VisibilityRule {
  check(element: Element, probe: LayoutProbe): VisibilityResult {
    if (element.hasAttribute('hidden')) {
      return hiddenResult('Element has the hidden attribute.');
    }

    const style = probe.getStyle(element);
    if (style.display === 'none') {
      return hiddenResult('Element is display: none.');
    }
    if (style.visibility === 'hidden' || style.visibility === 'collapse') {
      return hiddenResult(`Element is visibility: ${style.visibility}.`);
    }
    if (style.contentVisibility === 'hidden') {
      return hiddenResult('Element is content-visibility: hidden.');
    }

    let opacity = this.normalizeOpacity(style.opacity);
    for (const ancestor of probe.getAncestors(element)) {
      if (ancestor.hasAttribute('hidden')) {
        return hiddenResult('Ancestor has the hidden attribute.');
      }
      const ancestorStyle = probe.getStyle(ancestor);
      if (ancestorStyle.display === 'none') {
        return hiddenResult('Ancestor is display: none.');
      }
      if (ancestorStyle.contentVisibility === 'hidden') {
        return hiddenResult('Ancestor is content-visibility: hidden.');
      }
      opacity *= this.normalizeOpacity(ancestorStyle.opacity);
    }
    if (opacity <= 0) {
      return hiddenResult('Element is fully transparent.');
    }

    const rect = probe.getRect(element);
    if (rect.width <= 0 || rect.height <= 0) {
      return hiddenResult('Element has no rendered area.');
    }
    return visibleResult();
  }

  private normalizeOpacity(value: number): number {
    if (!Number.isFinite(value)) {
      return 1;
    }
    return Math.min(1, Math.max(0, value));
  }
}
