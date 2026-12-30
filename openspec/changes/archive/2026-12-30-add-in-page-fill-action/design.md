# Design

## Context

See `proposal.md` for motivation and the `region-selection` and `form-filling` delta specs for required behavior.

Current relevant architecture:

- `PopupController` asks `ContentEntry` to `startSelection` and later `startFill`.
- `ContentAgent` owns selection/fill mode, the selected `target` element, and `lastSummary`; it owns `RegionPicker`/`PickerOverlay`, whose overlay is a closed Shadow DOM host with `pointer-events: none` and no layout impact.
- `ContentEntry` broadcasts `ContentState` to popup ports and provides content message handlers.
- Firefox closes the browser-action popup when the user clicks into the page to pick a region, so the popup cannot host the immediate Fill action.
- Background owns settings and profile/source metadata: active ids live in `browser.storage.local`, source metadata/content live in `browser.storage.session`, and `FillRequestService` owns model calls and prerequisite checks.
- Code files must stay at or below 300 lines; DOM components in this codebase use closed Shadow DOM and explicit classes.

## Goals / Non-Goals

**Goals:**

- Let users start Fill directly from the page immediately after selecting a region.
- Show clear missing-prerequisite guidance and fill progress/results in the page.
- Reuse the existing `ContentAgent.startFill()` flow so validation, rechecks, summaries, and no-submit behavior stay identical.
- Keep popup selection/state synchronization and last-summary restoration working unchanged.

**Non-Goals:**

- Keeping the Firefox browser-action popup open while clicking the page (browser limitation).
- Auto-filling immediately on region click without a Fill action.
- Moving the whole popup UI into a sidebar or extension window.
- Changing model providers, prompt content, field eligibility, or form submission behavior.
- Exposing source file text or API keys to content scripts.

## Decisions

### 1. In-page selection action bar component

- Add `SelectionActionBar` (e.g. `src/content/SelectionActionBar.ts`), a closed Shadow DOM overlay attached to `document.documentElement` with `pointer-events: none` on the host and interactive only on the bar/buttons, matching `PickerOverlay` isolation and non-layout-affecting behavior.
- Visual placement: compact fixed bar near the bottom of the viewport (max-width constrained, high z-index, scrollable summary area if needed) with a `data-form-filler-action-bar` host marker. It never changes page layout or DOM content outside the closed shadow host.
- Controls:
  - **Fill**: starts fill; disabled when prerequisites are missing or fill/selection is busy.
  - **Change region**: hides bar and invokes the existing `startSelection()`.
  - **Dismiss**: hides bar while keeping the selected target in `ContentAgent`.
  - Status/result region (`aria-live="polite"`) displays missing-prerequisite guidance, "Filling…", or the latest `FillSummary` with filled count/message and skipped/rejected labels/reasons.
- Reuse the same summary titles/count formatting as the popup (small shared formatter or equivalent wording) so both surfaces agree.
- Alternative considered: auto-fill immediately on region click. Rejected because it removes the user's explicit Fill confirmation and can trigger model requests unexpectedly.

### 2. Action-bar lifecycle in ContentAgent

- `ContentAgent` owns the bar's visibility and state alongside `target`, `mode`, and `lastSummary`:
  - `handleTargetSelected()` sets target, ends selecting mode, shows the bar, and requests readiness asynchronously; the bar renders in a checking/disabled state until the response arrives.
  - `startSelection()` hides the bar while the picker is active. `cancelSelection()` restores the bar if a previous target exists; choosing a new target replaces the bar's target and refreshes readiness.
  - `Dismiss` sets a transient hidden flag without clearing `target` or `lastSummary`; the popup still sees the selection. A later selection action or new target can show the bar again.
  - `startFill()` remains the single fill implementation: the bar's Fill callback calls it (catching busy/selection errors). During `mode === 'filling'`, Fill and Change region are disabled and status shows "Filling…"; after completion the bar re-enables controls and shows `lastSummary`.
  - Any fill started from the popup updates the same `ContentState` and therefore refreshes the visible bar through existing `agent.onState` listeners.
  - When the target disconnects/removes, hide the bar. Use a `MutationObserver` scoped to the document subtree while a target exists (or equivalent connection check on state updates) and clear the target through existing `dropDisconnectedTarget()`; disconnect the observer when no target remains.
- Stale readiness responses are ignored using a monotonic request token so rapid reselection cannot show outdated prerequisites.
- `getState()` remains the popup contract (`mode`, `hasSelection`, optional label/summary); no popup protocol break is required. In-page fill results flow through the same `lastSummary` already emitted to popup ports.

### 3. Lightweight fill-readiness background command

- Add a `getFillReadiness` background command returning sanitized readiness data:
  ```text
  { ready: boolean, missing: Array<'source' | 'model'> }
  ```
- Back it with `FillRequestService.getReadiness()` (using settings, profile existence, and source file existence via `SourceFileRepository.has`), returning only missing category flags—never source text, profile secrets, or file metadata.
- `ContentEntry` adapts `requestReadiness` to `browser.runtime.sendMessage({ type: 'getFillReadiness' })` with response validation; on request failure the bar shows Fill disabled with a generic prerequisite-check error message rather than enabling a request that must fail.
- Refresh readiness when the bar becomes visible, after canceling/re-selecting, and when the page window regains focus after a popup interaction; refresh failures are handled the same way.
- Alternative considered: let the content script call `getBootstrap` and inspect profiles/files. Rejected because it exposes more metadata than needed to page-side code and duplicates readiness logic already owned by background services.

### 4. Result display and prerequisites

- The in-page bar's result region renders `FillSummary`:
  - `success`: "Filled N control(s)."
  - `partial`: filled count plus skipped/rejected lists with reasons.
  - `error`: error message (e.g. model endpoint unreachable, missing active source/model).
  - `no-fields`: "No fillable fields."
- Missing prerequisite guidance maps `missing` categories to concise messages:
  - source: "Select a source file in Settings to fill."
  - model: "Select a model profile in Settings to fill."
  - both: "Select a source file and model profile in Settings to fill."
- Popup state/render code remains authoritative for popup interactions; the bar does not duplicate model/profile selectors. Users still use the popup/Settings to choose them.
- Fill summary details in the bar should be compact/scrollable; popup remains the place for the full details after reopening.

## Risks / Trade-offs

- [In-page overlay conflicts with host page styles/click targets] -> closed Shadow DOM, fixed positioning, `pointer-events: none` on host, interactive elements only, Dismiss action, high z-index; verify with real Firefox smoke test.
- [Prerequisite status becomes stale after Settings/popup changes] -> re-query on bar show, selection changes, and page window focus; ignore stale responses; background remains source of truth at fill time.
- [Bar remains visible for removed target] -> MutationObserver/connection checks hide the bar when target leaves the DOM or page navigates.
- [Long skipped/rejected summaries overwhelm the bar] -> constrain summary height with scrolling and preserve complete details in the popup summary.
- [Content script gains extra runtime message] -> local extension-only `getFillReadiness`; no network request and no source/secret payloads.

## Migration Plan

- Additive content-script/background behavior; no data storage or manifest permission migration required.
- Existing popup and selection/fill flows remain compatible; rollback is a normal source revert if the in-page bar causes page compatibility or UX issues.
