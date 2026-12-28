export interface PickerOverlayOptions {
  document?: Document;
  onCancel?: () => void;
}

export class PickerOverlay {
  private readonly documentRef: Document;
  private readonly host: HTMLDivElement;
  private readonly shadow: ShadowRoot;
  private readonly highlightBox: HTMLDivElement;
  private readonly cancelHandler?: () => void;
  private opened = false;
  private currentTarget: Element | null = null;

  constructor(options: PickerOverlayOptions = {}) {
    this.documentRef = options.document ?? document;
    this.cancelHandler = options.onCancel;

    this.host = this.documentRef.createElement('div');
    this.host.setAttribute('data-form-filler-picker', '');
    this.setHostStyles();

    this.shadow = this.host.attachShadow({ mode: 'closed' });
    const style = this.documentRef.createElement('style');
    style.textContent = `
      .ff-picker-highlight { position: fixed; box-sizing: border-box; }
      .ff-picker-banner { position: fixed; box-sizing: border-box; }
      .ff-picker-cancel { cursor: pointer; }
    `;
    this.shadow.append(style);

    this.highlightBox = this.documentRef.createElement('div');
    this.highlightBox.className = 'ff-picker-highlight';
    this.setHighlightStyles();

    const banner = this.documentRef.createElement('div');
    banner.className = 'ff-picker-banner';
    banner.style.position = 'fixed';
    banner.style.top = '12px';
    banner.style.left = '50%';
    banner.style.transform = 'translateX(-50%)';
    banner.style.zIndex = '2147483647';
    banner.style.display = 'flex';
    banner.style.alignItems = 'center';
    banner.style.gap = '10px';
    banner.style.padding = '8px 12px';
    banner.style.borderRadius = '6px';
    banner.style.background = '#1f2937';
    banner.style.color = '#f9fafb';
    banner.style.font = '13px system-ui, sans-serif';
    banner.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.35)';
    banner.style.pointerEvents = 'auto';

    const message = this.documentRef.createElement('span');
    message.textContent = 'Click an element to select a region. Press Escape to cancel.';
    banner.append(message);

    const cancelButton = this.documentRef.createElement('button');
    cancelButton.type = 'button';
    cancelButton.className = 'ff-picker-cancel';
    cancelButton.textContent = 'Cancel';
    cancelButton.style.pointerEvents = 'auto';
    cancelButton.style.cursor = 'pointer';
    cancelButton.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      this.cancelHandler?.();
    });
    banner.append(cancelButton);

    this.shadow.append(this.highlightBox, banner);
  }

  get isOpen(): boolean {
    return this.opened;
  }

  open(): void {
    if (this.opened) {
      return;
    }
    const parent = this.documentRef.documentElement ?? this.documentRef.body;
    parent?.append(this.host);
    this.opened = true;
    this.clearHighlight();
  }

  close(): void {
    if (this.host.parentNode) {
      this.host.parentNode.removeChild(this.host);
    }
    this.opened = false;
    this.clearHighlight();
  }

  highlight(element: Element | null): void {
    this.currentTarget = element;
    if (!element) {
      this.hideHighlight();
      return;
    }
    this.positionHighlight(element);
  }

  refreshHighlight(): void {
    if (!this.currentTarget || !this.currentTarget.isConnected) {
      this.clearHighlight();
      return;
    }
    this.positionHighlight(this.currentTarget);
  }

  ownsEvent(event: Event): boolean {
    if (typeof event.composedPath === 'function' && event.composedPath().includes(this.host)) {
      return true;
    }
    const target = event.target;
    if (!target || typeof target !== 'object') {
      return false;
    }
    const node = target as Node;
    if (node === this.host || this.host.contains(node)) {
      return true;
    }
    if (typeof node.getRootNode === 'function') {
      let root: Node | null = node.getRootNode();
      while (root) {
        if (root === this.shadow) {
          return true;
        }
        if (root.nodeType !== 11) {
          break;
        }
        const shadowRoot = root as ShadowRoot;
        if (shadowRoot.host === this.host) {
          return true;
        }
        root =
          typeof shadowRoot.host?.getRootNode === 'function'
            ? shadowRoot.host.getRootNode()
            : null;
      }
    }
    return false;
  }

  private setHostStyles(): void {
    this.host.style.position = 'fixed';
    this.host.style.top = '0';
    this.host.style.left = '0';
    this.host.style.width = '100vw';
    this.host.style.height = '100vh';
    this.host.style.zIndex = '2147483647';
    this.host.style.pointerEvents = 'none';
    this.host.style.background = 'transparent';
  }

  private setHighlightStyles(): void {
    this.highlightBox.style.position = 'fixed';
    this.highlightBox.style.boxSizing = 'border-box';
    this.highlightBox.style.border = '2px solid #2563eb';
    this.highlightBox.style.background = 'rgba(37, 99, 235, 0.12)';
    this.highlightBox.style.boxShadow = '0 0 0 1px rgba(255, 255, 255, 0.8)';
    this.highlightBox.style.pointerEvents = 'none';
    this.highlightBox.style.zIndex = '2147483646';
    this.highlightBox.style.display = 'none';
  }

  private positionHighlight(element: Element): void {
    const rect = element.getBoundingClientRect();
    this.highlightBox.style.display = 'block';
    this.highlightBox.style.left = `${rect.left}px`;
    this.highlightBox.style.top = `${rect.top}px`;
    this.highlightBox.style.width = `${rect.width}px`;
    this.highlightBox.style.height = `${rect.height}px`;
  }

  private clearHighlight(): void {
    this.currentTarget = null;
    this.hideHighlight();
  }

  private hideHighlight(): void {
    this.highlightBox.style.display = 'none';
  }
}
