import type {
  ContentMode,
  ContentState,
  FieldDescriptor,
  FillIssue,
  FillSummary,
  FilledField,
  ModelFillSuggestion,
} from '../shared/contracts';
import { AppError } from '../shared/errors';
import { ControlWriter } from './ControlWriter';
import { FieldExtractor } from './FieldExtractor';
import { FillPlanner } from './FillPlanner';
import { FillSummaryFactory } from './FillSummaryFactory';
import { RegionPicker } from './RegionPicker';
import {
  SelectionActionCoordinator,
  type RequestReadiness,
} from './SelectionActionCoordinator';

export type RequestFills = (
  fields: FieldDescriptor[],
) => Promise<ModelFillSuggestion[]>;

export interface ContentAgentOptions {
  document?: Document;
  extractor?: FieldExtractor;
  planner?: FillPlanner;
  writer?: ControlWriter;
  requestFills: RequestFills;
  requestReadiness?: RequestReadiness;
  onStateChange?: (state: ContentState) => void;
}

export type StateListener = (state: ContentState) => void;

export class ContentAgent {
  private readonly documentRef: Document;
  private readonly extractor: FieldExtractor;
  private readonly planner: FillPlanner;
  private readonly writer: ControlWriter;
  private readonly requestFills: RequestFills;
  private readonly summaries = new FillSummaryFactory();
  private readonly picker: RegionPicker;
  private readonly actions: SelectionActionCoordinator;
  private readonly listeners = new Set<StateListener>();
  private mode: ContentMode = 'idle';
  private target: Element | null = null;
  private lastSummary: FillSummary | undefined;

  constructor(options: ContentAgentOptions) {
    this.documentRef = options.document ?? document;
    this.extractor = options.extractor ?? new FieldExtractor();
    this.planner = options.planner ?? new FillPlanner();
    this.writer = options.writer ?? new ControlWriter();
    this.requestFills = options.requestFills;
    if (options.onStateChange) {
      this.listeners.add(options.onStateChange);
    }
    this.picker = new RegionPicker({
      document: this.documentRef,
      onSelect: (element) => this.handleTargetSelected(element),
      onCancel: () => this.handleSelectionCancelled(),
    });
    this.actions = new SelectionActionCoordinator({
      document: this.documentRef,
      requestReadiness: options.requestReadiness,
      onFill: () => this.handleBarFill(),
      onChangeRegion: () => this.handleBarChangeRegion(),
      onTargetDisconnected: () => this.handleTargetDisconnected(),
    });
  }

  onState(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): ContentState {
    this.dropDisconnectedTarget();
    const state: ContentState = {
      mode: this.mode,
      hasSelection: this.target !== null,
    };
    if (this.target) {
      state.selectionLabel = this.describeElement(this.target);
    }
    if (this.lastSummary) {
      state.lastSummary = this.lastSummary;
    }
    return state;
  }

  startSelection(): ContentState {
    if (this.mode !== 'idle') {
      const message =
        this.mode === 'selecting'
          ? 'Region selection is already active.'
          : 'Cannot select a region while a fill is in progress.';
      throw new AppError('busy', message);
    }
    this.picker.start();
    this.mode = 'selecting';
    this.actions.hide();
    this.emit();
    return this.getState();
  }

  cancelSelection(): ContentState {
    if (this.mode === 'selecting') {
      this.picker.stop();
      this.mode = 'idle';
      if (this.target) {
        this.actions.show(this.target, this.getState());
      }
      this.emit();
    }
    return this.getState();
  }

  startFill(): ContentState {
    if (this.mode !== 'idle') {
      const message =
        this.mode === 'selecting'
          ? 'Cancel or finish region selection before filling.'
          : 'A fill is already in progress.';
      throw new AppError('busy', message);
    }
    const target = this.requireConnectedTarget();
    this.mode = 'filling';
    this.lastSummary = undefined;
    this.emit();
    void Promise.resolve().then(() => this.runFill(target));
    return this.getState();
  }

  private async runFill(target: Element): Promise<void> {
    if (!target.isConnected) {
      this.target = null;
      this.completeFill(this.summaries.disconnected());
      return;
    }
    const snapshots = this.extractor.extract(target);
    if (snapshots.length === 0) {
      this.completeFill(this.summaries.noFields());
      return;
    }

    const descriptors = snapshots.map((snapshot) => snapshot.descriptor);
    let suggestions: unknown;
    try {
      suggestions = await this.requestFills(descriptors);
    } catch (error) {
      this.completeFill(this.summaries.error(error));
      return;
    }

    if (!target.isConnected) {
      this.target = null;
      this.completeFill(this.summaries.disconnected());
      return;
    }

    const plan = this.planner.plan(snapshots, suggestions);
    const filled: FilledField[] = [];
    const skipped: FillIssue[] = [];
    for (const item of plan.fills) {
      const check = this.extractor.checkSnapshot(item.snapshot, target);
      const label = item.snapshot.descriptor.label;
      if (!check.eligible) {
        skipped.push({
          fieldId: item.snapshot.fieldId,
          label,
          reason: check.reason ?? 'Control is no longer eligible.',
        });
        continue;
      }
      if (!this.writer.write(item.snapshot, item.value)) {
        skipped.push({
          fieldId: item.snapshot.fieldId,
          label,
          reason: 'Control could not be filled.',
        });
        continue;
      }
      filled.push({ fieldId: item.snapshot.fieldId, label });
    }
    this.completeFill(this.summaries.complete(filled, skipped, plan.rejected));
  }

  private completeFill(summary: FillSummary): void {
    this.lastSummary = summary;
    this.mode = 'idle';
    if (!this.target) {
      this.actions.hide();
    }
    this.emit();
  }

  private requireConnectedTarget(): Element {
    const target = this.target;
    if (!target) {
      throw new AppError('selection-invalid', 'Select a region on the page before filling.');
    }
    if (!target.isConnected) {
      this.target = null;
      this.actions.hide();
      this.emit();
      throw new AppError(
        'selection-invalid',
        'The selected region is no longer on the page. Select a region again.',
      );
    }
    return target;
  }

  private handleTargetSelected(element: Element): void {
    if (this.mode !== 'selecting') {
      return;
    }
    if (element.ownerDocument !== this.documentRef) {
      return;
    }
    this.target = element;
    this.mode = 'idle';
    this.actions.show(element, this.getState());
    this.emit();
  }

  private handleSelectionCancelled(): void {
    if (this.mode !== 'selecting') {
      return;
    }
    this.mode = 'idle';
    if (this.target) {
      this.actions.show(this.target, this.getState());
    }
    this.emit();
  }

  private handleTargetDisconnected(): void {
    if (!this.target) {
      return;
    }
    this.target = null;
    this.emit();
  }

  private handleBarFill(): void {
    try {
      this.startFill();
    } catch {
      this.actions.update(this.getState());
    }
  }

  private handleBarChangeRegion(): void {
    try {
      this.startSelection();
    } catch {
      this.actions.update(this.getState());
    }
  }

  private dropDisconnectedTarget(): void {
    if (this.target && !this.target.isConnected) {
      this.target = null;
      this.actions.hide();
    }
  }

  private describeElement(element: Element): string {
    const tag = element.tagName.toLowerCase();
    const id = element.getAttribute('id')?.trim();
    if (id) {
      return `${tag}#${id}`;
    }
    const ariaLabel = element.getAttribute('aria-label')?.trim();
    if (ariaLabel) {
      return ariaLabel;
    }
    return tag;
  }

  private emit(): void {
    const state = this.getState();
    this.actions.update(state);
    for (const listener of Array.from(this.listeners)) {
      listener(state);
    }
  }
}
