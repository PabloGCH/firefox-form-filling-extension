import type { FillPrerequisite, FillSummary } from '../shared/contracts';
import { formatFillSummary } from '../shared/FillSummaryText';

export interface SelectionActionBarState {
  checking: boolean;
  fillEnabled: boolean;
  missing: FillPrerequisite[];
  readinessError?: string;
  filling: boolean;
  selectionLabel?: string;
  summary?: FillSummary;
}

export interface SelectionActionBarOptions {
  document?: Document;
  onFill?: () => void | Promise<void>;
  onChangeRegion?: () => void | Promise<void>;
  onDismiss?: () => void | Promise<void>;
}

export class SelectionActionBar {
  private readonly documentRef: Document;
  private readonly host: HTMLDivElement;
  private readonly bar: HTMLDivElement;
  private readonly title: HTMLParagraphElement;
  private readonly filled: HTMLParagraphElement;
  private readonly message: HTMLParagraphElement;
  private readonly skipped: HTMLUListElement;
  private readonly rejected: HTMLUListElement;
  private readonly fillButton: HTMLButtonElement;
  private readonly changeButton: HTMLButtonElement;
  private readonly dismissButton: HTMLButtonElement;
  private readonly details: HTMLDivElement;
  private opened = false;

  constructor(options: SelectionActionBarOptions = {}) {
    this.documentRef = options.document ?? document;
    this.host = this.documentRef.createElement('div');
    this.host.setAttribute('data-form-filler-action-bar', '');
    this.host.style.position = 'fixed';
    this.host.style.left = '50%';
    this.host.style.bottom = '16px';
    this.host.style.transform = 'translateX(-50%)';
    this.host.style.zIndex = '2147483647';
    this.host.style.pointerEvents = 'none';
    this.host.style.background = 'transparent';
    this.host.style.maxWidth = 'min(92vw, 560px)';

    const shadow = this.host.attachShadow({ mode: 'closed' });
    const style = this.documentRef.createElement('style');
    style.textContent = `
      .ff-action-bar { pointer-events: auto; box-sizing: border-box; display: grid; gap: 8px;
        padding: 10px 12px; border-radius: 8px; background: #1f2937; color: #f9fafb;
        box-shadow: 0 2px 10px rgba(0,0,0,0.35); font: 13px system-ui, sans-serif; max-width: 100%; }
      .ff-action-controls { display: flex; flex-wrap: wrap; gap: 8px; }
      .ff-action-controls button { font: inherit; padding: 5px 10px; border-radius: 5px;
        border: 1px solid #9ca3af; background: #374151; color: #f9fafb; cursor: pointer; }
      .ff-action-controls button.ff-action-fill { background: #2563eb; border-color: #2563eb; }
      .ff-action-controls button:disabled { opacity: 0.55; cursor: not-allowed; }
      .ff-action-text { margin: 0; }
      .ff-action-filled { margin: 0; font-weight: 600; }
      .ff-action-issues { margin: 4px 0 0; padding-left: 18px; max-height: 120px;
        overflow: auto; }
      [hidden] { display: none !important; }
    `;
    shadow.append(style);

    this.bar = this.documentRef.createElement('div');
    this.bar.className = 'ff-action-bar';
    this.bar.setAttribute('role', 'region');
    this.bar.setAttribute('aria-label', 'Form Filler actions');

    const status = this.documentRef.createElement('div');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    this.title = this.documentRef.createElement('p');
    this.title.className = 'ff-action-text';
    this.filled = this.documentRef.createElement('p');
    this.filled.className = 'ff-action-filled';
    this.message = this.documentRef.createElement('p');
    this.message.className = 'ff-action-text';
    this.details = this.documentRef.createElement('div');
    this.skipped = this.documentRef.createElement('ul');
    this.skipped.className = 'ff-action-issues';
    this.rejected = this.documentRef.createElement('ul');
    this.rejected.className = 'ff-action-issues';
    this.details.append(this.skipped, this.rejected);
    status.append(this.title, this.filled, this.message, this.details);

    const controls = this.documentRef.createElement('div');
    controls.className = 'ff-action-controls';
    this.fillButton = this.createButton('Fill', 'fill', 'ff-action-fill', options.onFill);
    this.changeButton = this.createButton(
      'Change region',
      'change-region',
      'ff-action-change',
      options.onChangeRegion,
    );
    this.dismissButton = this.createButton(
      'Dismiss',
      'dismiss',
      'ff-action-dismiss',
      options.onDismiss,
    );
    controls.append(this.fillButton, this.changeButton, this.dismissButton);

    this.bar.append(status, controls);
    shadow.append(this.bar);
  }

  get isOpen(): boolean {
    return this.opened;
  }

  open(state: SelectionActionBarState): void {
    if (!this.opened) {
      const parent = this.documentRef.documentElement ?? this.documentRef.body;
      parent?.append(this.host);
      this.opened = true;
    }
    this.update(state);
  }

  update(state: SelectionActionBarState): void {
    if (!this.opened) {
      return;
    }
    this.fillButton.disabled =
      state.checking ||
      state.filling ||
      state.readinessError !== undefined ||
      !state.fillEnabled;
    this.changeButton.disabled = state.filling;
    this.dismissButton.disabled = false;
    this.renderStatus(state);
  }

  close(): void {
    if (this.host.parentNode) {
      this.host.parentNode.removeChild(this.host);
    }
    this.opened = false;
  }

  private createButton(
    label: string,
    action: string,
    className: string,
    handler?: () => void | Promise<void>,
  ): HTMLButtonElement {
    const button = this.documentRef.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.className = className;
    button.dataset.action = action;
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      void handler?.();
    });
    return button;
  }

  private renderStatus(state: SelectionActionBarState): void {
    if (state.summary) {
      this.renderSummary(state.summary);
      return;
    }
    this.details.hidden = true;
    this.filled.hidden = true;
    this.filled.textContent = '';
    this.message.hidden = true;
    this.message.textContent = '';
    this.skipped.replaceChildren();
    this.rejected.replaceChildren();
    this.title.textContent = this.progressMessage(state);
  }

  private progressMessage(state: SelectionActionBarState): string {
    if (state.filling) {
      return 'Filling…';
    }
    if (state.checking) {
      return 'Checking fill requirements…';
    }
    if (state.readinessError) {
      return state.readinessError;
    }
    if (state.missing.length > 0) {
      const hasSource = state.missing.includes('source');
      const hasModel = state.missing.includes('model');
      if (hasSource && hasModel) {
        return 'Select a source file and model profile in Settings to fill.';
      }
      if (hasSource) {
        return 'Select a source file in Settings to fill.';
      }
      return 'Select a model profile in Settings to fill.';
    }
    const label = state.selectionLabel?.trim();
    return label ? `Region selected: ${label}` : 'Region selected.';
  }

  private renderSummary(summary: FillSummary): void {
    const formatted = formatFillSummary(summary);
    this.title.textContent = formatted.title;
    const showFilled = summary.status === 'success' || summary.status === 'partial';
    this.filled.hidden = !showFilled;
    this.filled.textContent = showFilled ? formatted.filled : '';
    this.message.hidden = !formatted.message;
    this.message.textContent = formatted.message ?? '';
    this.renderIssues(this.skipped, formatted.skipped);
    this.renderIssues(this.rejected, formatted.rejected);
    this.details.hidden =
      formatted.skipped.length === 0 && formatted.rejected.length === 0;
  }

  private renderIssues(list: HTMLUListElement, messages: string[]): void {
    const items = messages.map((message) => {
      const item = this.documentRef.createElement('li');
      item.textContent = message;
      return item;
    });
    list.replaceChildren(...items);
  }
}
