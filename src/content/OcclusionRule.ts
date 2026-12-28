import type { LayoutProbe, LayoutRect } from './LayoutProbe';
import {
  hiddenResult,
  visibleResult,
  type VisibilityResult,
  type VisibilityRule,
} from './VisibilityRule';

export class OcclusionRule implements VisibilityRule {
  check(element: Element, probe: LayoutProbe): VisibilityResult {
    const visibleArea = this.intersect(probe.getRect(element), probe.getViewport());
    if (!visibleArea) {
      return visibleResult();
    }

    for (const point of this.samplePoints(visibleArea)) {
      const stack = probe.elementsFromPoint(point.x, point.y);
      if (stack.length === 0 || this.isRelated(stack[0], element)) {
        return visibleResult();
      }
    }
    return hiddenResult('Element is occluded by another element.');
  }

  private intersect(rect: LayoutRect, viewport: LayoutRect): LayoutRect | null {
    const left = Math.max(rect.x, viewport.x);
    const top = Math.max(rect.y, viewport.y);
    const right = Math.min(rect.x + rect.width, viewport.x + viewport.width);
    const bottom = Math.min(rect.y + rect.height, viewport.y + viewport.height);
    if (right <= left || bottom <= top) {
      return null;
    }
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  private samplePoints(rect: LayoutRect): Array<{ x: number; y: number }> {
    const left = rect.x;
    const top = rect.y;
    const right = rect.x + rect.width;
    const bottom = rect.y + rect.height;
    const centerX = left + rect.width / 2;
    const centerY = top + rect.height / 2;
    const insetX = rect.width * 0.2;
    const insetY = rect.height * 0.2;
    return [
      { x: centerX, y: centerY },
      { x: left + insetX, y: top + insetY },
      { x: right - insetX, y: top + insetY },
      { x: left + insetX, y: bottom - insetY },
      { x: right - insetX, y: bottom - insetY },
      { x: centerX, y: top + insetY },
      { x: centerX, y: bottom - insetY },
      { x: left + insetX, y: centerY },
      { x: right - insetX, y: centerY },
    ];
  }

  private isRelated(top: Element, control: Element): boolean {
    return top === control || control.contains(top) || top.contains(control);
  }
}
