export interface LayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProbeStyle {
  display: string;
  visibility: string;
  opacity: number;
  contentVisibility: string;
  overflowX: string;
  overflowY: string;
}

export interface LayoutProbe {
  getStyle(element: Element): ProbeStyle;
  getRect(element: Element): LayoutRect;
  getAncestors(element: Element): Element[];
  getViewport(): LayoutRect;
  elementsFromPoint(x: number, y: number): Element[];
}
