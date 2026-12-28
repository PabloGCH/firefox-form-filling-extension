import { PickerOverlay } from './PickerOverlay';

export interface RegionPickerOptions {
  document?: Document;
  overlay?: PickerOverlay;
  onSelect?: (element: Element) => void;
  onCancel?: () => void;
}

export class RegionPicker {
  private readonly documentRef: Document;
  private readonly windowRef: Window;
  private readonly overlay: PickerOverlay;
  private readonly onSelect?: (element: Element) => void;
  private readonly onCancel?: () => void;
  private active = false;
  private hovered: Element | null = null;

  constructor(options: RegionPickerOptions = {}) {
    this.documentRef = options.document ?? document;
    this.windowRef = this.documentRef.defaultView ?? window;
    this.onSelect = options.onSelect;
    this.onCancel = options.onCancel;
    this.overlay =
      options.overlay ??
      new PickerOverlay({
        document: this.documentRef,
        onCancel: () => this.cancel(),
      });
  }

  get isActive(): boolean {
    return this.active;
  }

  start(): void {
    if (this.active) {
      return;
    }
    this.active = true;
    this.hovered = null;
    this.overlay.open();
    this.documentRef.addEventListener('pointermove', this.handlePointerMove, true);
    this.documentRef.addEventListener('click', this.handleClick, true);
    this.documentRef.addEventListener('keydown', this.handleKeyDown, true);
    this.documentRef.addEventListener('scroll', this.handleViewportChange, true);
    this.windowRef.addEventListener('scroll', this.handleViewportChange, true);
    this.windowRef.addEventListener('resize', this.handleViewportChange);
  }

  stop(): void {
    if (!this.active) {
      return;
    }
    this.active = false;
    this.removeListeners();
    this.overlay.close();
    this.hovered = null;
  }

  cancel(): void {
    if (!this.active) {
      return;
    }
    this.stop();
    this.onCancel?.();
  }

  private removeListeners(): void {
    this.documentRef.removeEventListener('pointermove', this.handlePointerMove, true);
    this.documentRef.removeEventListener('click', this.handleClick, true);
    this.documentRef.removeEventListener('keydown', this.handleKeyDown, true);
    this.documentRef.removeEventListener('scroll', this.handleViewportChange, true);
    this.windowRef.removeEventListener('scroll', this.handleViewportChange, true);
    this.windowRef.removeEventListener('resize', this.handleViewportChange);
  }

  private readonly handlePointerMove = (event: Event): void => {
    if (!this.active || this.overlay.ownsEvent(event)) {
      return;
    }
    const target = this.elementFromEvent(event);
    if (!target) {
      return;
    }
    this.hovered = target;
    this.overlay.highlight(target);
  };

  private readonly handleClick = (event: MouseEvent): void => {
    if (!this.active || this.overlay.ownsEvent(event)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    const target = this.elementFromEvent(event);
    if (!target) {
      return;
    }
    this.stop();
    this.onSelect?.(target);
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.active) {
      return;
    }
    if (event.key !== 'Escape' && event.key !== 'Esc') {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    this.cancel();
  };

  private readonly handleViewportChange = (): void => {
    if (!this.active) {
      return;
    }
    if (!this.hovered || !this.hovered.isConnected) {
      this.hovered = null;
      this.overlay.highlight(null);
      return;
    }
    this.overlay.refreshHighlight();
  };

  private elementFromEvent(event: Event): Element | null {
    const target = event.target;
    if (!target || typeof target !== 'object' || (target as Node).nodeType !== 1) {
      return null;
    }
    const element = target as Element;
    if (element.ownerDocument !== this.documentRef) {
      return null;
    }
    return element;
  }
}
