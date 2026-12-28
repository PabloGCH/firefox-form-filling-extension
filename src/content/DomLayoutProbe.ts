import type { LayoutProbe, LayoutRect, ProbeStyle } from './LayoutProbe';

export class DomLayoutProbe implements LayoutProbe {
  constructor(private readonly documentRef: Document = document) {}

  getStyle(element: Element): ProbeStyle {
    const view = this.documentRef.defaultView ?? window;
    const style = view.getComputedStyle(element);
    return {
      display: style.display || '',
      visibility: style.visibility || 'visible',
      opacity: this.parseOpacity(style.opacity),
      contentVisibility: style.getPropertyValue('content-visibility') || '',
      overflowX: style.overflowX || style.overflow || 'visible',
      overflowY: style.overflowY || style.overflow || 'visible',
    };
  }

  getRect(element: Element): LayoutRect {
    const rect = element.getBoundingClientRect();
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  }

  getAncestors(element: Element): Element[] {
    const ancestors: Element[] = [];
    let current = element.parentElement;
    while (current) {
      ancestors.push(current);
      current = current.parentElement;
    }
    return ancestors;
  }

  getViewport(): LayoutRect {
    const view = this.documentRef.defaultView ?? window;
    return { x: 0, y: 0, width: view.innerWidth, height: view.innerHeight };
  }

  elementsFromPoint(x: number, y: number): Element[] {
    if (typeof this.documentRef.elementsFromPoint !== 'function') {
      return [];
    }
    return Array.from(this.documentRef.elementsFromPoint(x, y));
  }

  private parseOpacity(value: string): number {
    if (!value) {
      return 1;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 1;
  }
}
