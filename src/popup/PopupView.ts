import type {
  ContentState,
  FillIssue,
  FillSummary,
  ModelProfile,
  SourceFileMetadata,
} from '../shared/contracts';

export interface PopupRenderState {
  files: SourceFileMetadata[];
  activeSourceId: string | null;
  profiles: ModelProfile[];
  activeModelId: string | null;
  content: ContentState;
  busy: boolean;
  statusText: string;
  statusIsError: boolean;
  sourceEmptyMessage: string | null;
  modelEmptyMessage: string | null;
  showModelOptionsLink: boolean;
  prerequisite: string | null;
  canSelectSource: boolean;
  canSelectModel: boolean;
  canSelectRegion: boolean;
  canFill: boolean;
}

export interface PopupViewHandlers {
  onSourceChange(sourceId: string | null): void | Promise<void>;
  onModelChange(modelId: string | null): void | Promise<void>;
  onSelectRegion(): void | Promise<void>;
  onFill(): void | Promise<void>;
  onOpenOptions(): void | Promise<void>;
}

function requireElement<T extends HTMLElement>(root: Document, id: string): T {
  const element = root.getElementById(id);
  if (!element) {
    throw new Error(`Missing popup element #${id}.`);
  }
  return element as T;
}

export class PopupView {
  private readonly controls: HTMLFieldSetElement;
  private readonly status: HTMLParagraphElement;
  private readonly sourceSelect: HTMLSelectElement;
  private readonly sourceEmpty: HTMLParagraphElement;
  private readonly modelSelect: HTMLSelectElement;
  private readonly modelEmpty: HTMLParagraphElement;
  private readonly modelEmptyText: HTMLElement;
  private readonly modelOptionsLink: HTMLAnchorElement;
  private readonly selectRegionButton: HTMLButtonElement;
  private readonly fillButton: HTMLButtonElement;
  private readonly prerequisite: HTMLParagraphElement;
  private readonly optionsLink: HTMLAnchorElement;
  private readonly result: HTMLElement;
  private readonly resultTitle: HTMLElement;
  private readonly resultFilled: HTMLElement;
  private readonly resultMessage: HTMLElement;
  private readonly resultSkipped: HTMLUListElement;
  private readonly resultRejected: HTMLUListElement;

  constructor(root: Document = document) {
    this.controls = requireElement(root, 'controls');
    this.status = requireElement(root, 'status');
    this.sourceSelect = requireElement(root, 'source-select');
    this.sourceEmpty = requireElement(root, 'source-empty');
    this.modelSelect = requireElement(root, 'model-select');
    this.modelEmpty = requireElement(root, 'model-empty');
    this.modelEmptyText = requireElement(root, 'model-empty-text');
    this.modelOptionsLink = requireElement(root, 'model-options-link');
    this.selectRegionButton = requireElement(root, 'select-region');
    this.fillButton = requireElement(root, 'fill');
    this.prerequisite = requireElement(root, 'prerequisite');
    this.optionsLink = requireElement(root, 'options-link');
    this.result = requireElement(root, 'result');
    this.resultTitle = requireElement(root, 'result-title');
    this.resultFilled = requireElement(root, 'result-filled');
    this.resultMessage = requireElement(root, 'result-message');
    this.resultSkipped = requireElement(root, 'result-skipped');
    this.resultRejected = requireElement(root, 'result-rejected');
  }

  bind(handlers: Partial<PopupViewHandlers>): void {
    this.sourceSelect.addEventListener('change', () => {
      void handlers.onSourceChange?.(this.sourceSelect.value || null);
    });
    this.modelSelect.addEventListener('change', () => {
      void handlers.onModelChange?.(this.modelSelect.value || null);
    });
    this.selectRegionButton.addEventListener('click', () => {
      void handlers.onSelectRegion?.();
    });
    this.fillButton.addEventListener('click', () => {
      void handlers.onFill?.();
    });
    const openOptions = (event: Event): void => {
      event.preventDefault();
      void handlers.onOpenOptions?.();
    };
    this.optionsLink.addEventListener('click', openOptions);
    this.modelOptionsLink.addEventListener('click', openOptions);
  }

  render(state: PopupRenderState): void {
    this.renderFiles(state.files, state.activeSourceId);
    this.renderModels(state.profiles, state.activeModelId);

    this.controls.disabled = state.busy;
    this.sourceSelect.disabled = !state.canSelectSource;
    this.modelSelect.disabled = !state.canSelectModel;
    this.selectRegionButton.disabled = !state.canSelectRegion;
    this.fillButton.disabled = !state.canFill;

    this.status.textContent = state.statusText;
    this.status.classList.toggle('error', state.statusIsError);

    this.sourceEmpty.hidden = state.sourceEmptyMessage === null;
    this.sourceEmpty.textContent = state.sourceEmptyMessage ?? '';

    this.modelEmpty.hidden = state.modelEmptyMessage === null;
    this.modelEmptyText.textContent = state.modelEmptyMessage ?? '';
    this.modelOptionsLink.hidden = !state.showModelOptionsLink;

    this.prerequisite.hidden = state.prerequisite === null;
    this.prerequisite.textContent = state.prerequisite ?? '';

    this.renderSummary(state.content.lastSummary);
  }

  private renderFiles(files: SourceFileMetadata[], activeSourceId: string | null): void {
    const options = [
      this.createOption('', files.length === 0 ? 'No source files' : 'Select source file'),
    ];
    for (const file of files) {
      options.push(this.createOption(file.id, file.name));
    }
    this.sourceSelect.replaceChildren(...options);
    const validActive =
      activeSourceId !== null && files.some((file) => file.id === activeSourceId);
    this.sourceSelect.value = validActive ? activeSourceId : '';
  }

  private renderModels(profiles: ModelProfile[], activeModelId: string | null): void {
    const options = [
      this.createOption('', profiles.length === 0 ? 'No models configured' : 'Select model'),
    ];
    for (const profile of profiles) {
      options.push(this.createOption(profile.id, profile.name));
    }
    this.modelSelect.replaceChildren(...options);
    const validActive =
      activeModelId !== null && profiles.some((profile) => profile.id === activeModelId);
    this.modelSelect.value = validActive ? activeModelId : '';
  }

  private createOption(value: string, label: string): HTMLOptionElement {
    const option = this.modelSelect.ownerDocument.createElement('option');
    option.value = value;
    option.textContent = label;
    return option;
  }

  private renderSummary(summary: FillSummary | undefined): void {
    this.result.hidden = !summary;
    if (!summary) {
      this.resultTitle.textContent = 'Fill result';
      this.resultFilled.textContent = '';
      this.resultMessage.hidden = true;
      this.resultMessage.textContent = '';
      this.resultSkipped.replaceChildren();
      this.resultRejected.replaceChildren();
      return;
    }
    const titles: Record<FillSummary['status'], string> = {
      success: 'Fill complete',
      partial: 'Fill partially completed',
      error: 'Fill failed',
      'no-fields': 'No fillable fields',
    };
    this.resultTitle.textContent = titles[summary.status];
    const count = summary.filled.length;
    this.resultFilled.textContent = `${count} control${count === 1 ? '' : 's'} filled.`;
    this.resultMessage.hidden = !summary.message;
    this.resultMessage.textContent = summary.message ?? '';
    this.renderIssues(this.resultSkipped, 'Skipped', summary.skipped);
    this.renderIssues(this.resultRejected, 'Rejected', summary.rejected);
  }

  private renderIssues(
    list: HTMLUListElement,
    heading: string,
    issues: FillIssue[],
  ): void {
    const documentRef = this.result.ownerDocument;
    const items = issues.map((issue) => {
      const item = documentRef.createElement('li');
      const label = issue.label.trim();
      item.textContent = label
        ? `${heading}: ${label} — ${issue.reason}`
        : `${heading}: ${issue.reason}`;
      return item;
    });
    list.replaceChildren(...items);
  }
}
