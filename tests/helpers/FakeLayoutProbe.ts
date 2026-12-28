import type {
  LayoutProbe,
  LayoutRect,
  ProbeStyle,
} from '../../src/content/LayoutProbe';

const DEFAULT_STYLE: ProbeStyle = {
  display: 'block',
  visibility: 'visible',
  opacity: 1,
  contentVisibility: 'visible',
  overflowX: 'visible',
  overflowY: 'visible',
};

const DEFAULT_RECT: LayoutRect = { x: 0, y: 0, width: 100, height: 20 };

export class FakeLayoutProbe implements LayoutProbe {
  viewport: LayoutRect = { x: 0, y: 0, width: 1000, height: 800 };
  readonly hitTests: Array<{ x: number; y: number }> = [];
  private readonly styles = new Map<Element, ProbeStyle>();
  private readonly rects = new Map<Element, LayoutRect>();
  private readonly hitLayers = new Map<string, Element[]>();
  private defaultHitElements: Element[] = [];

  setStyle(element: Element, overrides: Partial<ProbeStyle>): void {
    const current = this.styles.get(element) ?? { ...DEFAULT_STYLE };
    this.styles.set(element, { ...current, ...overrides });
  }

  setRect(element: Element, rect: Partial<LayoutRect>): void {
    const current = this.rects.get(element) ?? { ...DEFAULT_RECT };
    this.rects.set(element, { ...current, ...rect });
  }

  setHitStack(x: number, y: number, elements: Element[]): void {
    this.hitLayers.set(`${x},${y}`, elements);
  }

  setDefaultHitElements(elements: Element[]): void {
    this.defaultHitElements = elements;
  }

  getStyle(element: Element): ProbeStyle {
    return this.styles.get(element) ?? { ...DEFAULT_STYLE };
  }

  getRect(element: Element): LayoutRect {
    return this.rects.get(element) ?? { ...DEFAULT_RECT };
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
    return { ...this.viewport };
  }

  elementsFromPoint(x: number, y: number): Element[] {
    this.hitTests.push({ x, y });
    return this.hitLayers.get(`${x},${y}`) ?? this.defaultHitElements;
  }
}
