import type { ContentState, FillReadiness } from '../shared/contracts';
import { SelectionActionBar, type SelectionActionBarState } from './SelectionActionBar';

export type RequestReadiness = () => Promise<FillReadiness>;

export interface SelectionActionCoordinatorOptions {
  document?: Document;
  requestReadiness?: RequestReadiness;
  onFill: () => void | Promise<void>;
  onChangeRegion: () => void | Promise<void>;
  onTargetDisconnected: () => void;
}

export class SelectionActionCoordinator {
  private readonly documentRef: Document;
  private readonly bar: SelectionActionBar;
  private readonly requestReadiness: RequestReadiness;
  private readonly onTargetDisconnected: () => void;
  private readiness: FillReadiness = { ready: false, missing: ['source', 'model'] };
  private checking = false;
  private readinessError: string | undefined;
  private token = 0;
  private visible = false;
  private observer: MutationObserver | null = null;
  private observedTarget: Element | null = null;
  private lastState: ContentState = { mode: 'idle', hasSelection: false };

  constructor(options: SelectionActionCoordinatorOptions) {
    this.documentRef = options.document ?? document;
    this.requestReadiness =
      options.requestReadiness ?? (() => Promise.resolve({ ready: true, missing: [] }));
    this.onTargetDisconnected = options.onTargetDisconnected;
    this.bar = new SelectionActionBar({
      document: this.documentRef,
      onFill: options.onFill,
      onChangeRegion: options.onChangeRegion,
      onDismiss: () => this.hide(),
    });
    this.documentRef.defaultView?.addEventListener('focus', () => {
      if (this.visible) {
        void this.refreshReadiness();
      }
    });
  }

  show(target: Element, state: ContentState): void {
    this.observedTarget = target;
    this.lastState = state;
    this.visible = true;
    this.checking = true;
    this.readinessError = undefined;
    this.observeTarget();
    this.bar.open(this.buildBarState());
    void this.refreshReadiness();
  }

  update(state: ContentState): void {
    this.lastState = state;
    if (this.visible) {
      this.render();
    }
  }

  hide(): void {
    this.visible = false;
    this.token += 1;
    this.observedTarget = null;
    this.observer?.disconnect();
    this.observer = null;
    this.bar.close();
  }

  private observeTarget(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (typeof MutationObserver === 'undefined') {
      return;
    }
    const root = this.documentRef.documentElement ?? this.documentRef;
    if (!root) {
      return;
    }
    this.observer = new MutationObserver(() => this.checkObservedTarget());
    this.observer.observe(root, { childList: true, subtree: true });
  }

  private checkObservedTarget(): void {
    if (this.observedTarget && !this.observedTarget.isConnected) {
      this.hide();
      this.onTargetDisconnected();
    }
  }

  private async refreshReadiness(): Promise<void> {
    const token = ++this.token;
    this.checking = true;
    this.readinessError = undefined;
    this.render();
    try {
      const readiness = await this.requestReadiness();
      if (token !== this.token || !this.visible) {
        return;
      }
      this.readiness = readiness;
      this.checking = false;
      this.render();
    } catch {
      if (token !== this.token || !this.visible) {
        return;
      }
      this.readiness = { ready: false, missing: [] };
      this.checking = false;
      this.readinessError = 'Could not check fill settings. Try again or open the popup.';
      this.render();
    }
  }

  private render(): void {
    if (this.visible) {
      this.bar.update(this.buildBarState());
    }
  }

  private buildBarState(): SelectionActionBarState {
    const filling = this.lastState.mode === 'filling';
    const fillEnabled =
      this.lastState.mode === 'idle' &&
      this.lastState.hasSelection &&
      !this.checking &&
      this.readinessError === undefined &&
      this.readiness.ready;
    return {
      checking: this.checking,
      fillEnabled,
      missing: this.readiness.missing,
      ...(this.readinessError ? { readinessError: this.readinessError } : {}),
      filling,
      ...(this.lastState.selectionLabel
        ? { selectionLabel: this.lastState.selectionLabel }
        : {}),
      ...(this.lastState.lastSummary ? { summary: this.lastState.lastSummary } : {}),
    };
  }
}
