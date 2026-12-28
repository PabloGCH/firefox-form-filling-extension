import type { LayoutProbe } from './LayoutProbe';
import {
  hiddenResult,
  visibleResult,
  type VisibilityResult,
  type VisibilityRule,
} from './VisibilityRule';

export class ClipRule implements VisibilityRule {
  check(element: Element, probe: LayoutProbe): VisibilityResult {
    const control = probe.getRect(element);
    let left = control.x;
    let top = control.y;
    let right = control.x + control.width;
    let bottom = control.y + control.height;

    for (const ancestor of probe.getAncestors(element)) {
      const style = probe.getStyle(ancestor);
      const clipsX = style.overflowX === 'hidden' || style.overflowX === 'clip';
      const clipsY = style.overflowY === 'hidden' || style.overflowY === 'clip';
      if (!clipsX && !clipsY) {
        continue;
      }
      const rect = probe.getRect(ancestor);
      if (clipsX) {
        left = Math.max(left, rect.x);
        right = Math.min(right, rect.x + rect.width);
      }
      if (clipsY) {
        top = Math.max(top, rect.y);
        bottom = Math.min(bottom, rect.y + rect.height);
      }
      if (right <= left || bottom <= top) {
        return hiddenResult('Element is clipped by an overflow-hidden ancestor.');
      }
    }
    return visibleResult();
  }
}
