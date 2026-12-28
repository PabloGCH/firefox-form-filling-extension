# Tasks

## 1. Project scaffolding and build tooling

- [x] 1.1 Create `package.json`, strict `tsconfig.json`, ESLint config with `max-lines: 300`, and an initial `README.md` covering build/test/load commands and extension scope; verify `npm install` and `npm run lint` pass, a temporary 301-line source file fails lint, and the README commands match the package scripts.
- [x] 1.2 Add the Firefox Manifest V3 manifest (action popup, options page, background event page, permissions, gecko id), static popup/options HTML/CSS, esbuild config, and placeholder entries; verify `npm run build` emits `dist/manifest.json` plus background/content/popup/options bundles and `npx web-ext lint --source-dir dist` reports no errors.
- [x] 1.3 Configure Vitest with happy-dom and fake-indexeddb plus a smoke test; verify `npm test -- --run` passes and tests can access DOM and IndexedDB globals.

## 2. Shared contracts, validation, and storage foundation

- [x] 2.1 Implement typed shared contracts and error codes for profiles, descriptors, snapshots, suggestions, fill summaries, content state, and background/popup/content messages in `src/shared/contracts.ts` and `src/shared/errors.ts`; verify `npm run typecheck` passes and shared message unions cover every command used by the design.
- [x] 2.2 Implement `EndpointPolicy` and `ProfileValidator` with tests for Gemini/OpenAI-compatible requirements, loopback HTTP acceptance, remote HTTP rejection, non-HTTP schemes, and case-insensitive duplicate display names; verify `npm test -- --run` covers each branch.
- [x] 2.3 Implement `SourceFileValidator`, `SettingsRepository`, and the two-store IndexedDB `SourceFileRepository` with tests for extension/size/UTF-8 rejection, atomic metadata/content writes, lightweight listing, active id persistence, and resetting a missing active file; verify `npm test -- --run` passes with fake-indexeddb.
- [x] 2.4 Implement `PromptBuilder` and `ModelResponseParser` with tests proving the prompt includes source text and eligible descriptors but no existing values/full HTML, and the parser handles plain JSON, fenced JSON, invalid JSON, and malformed fill shapes; verify `npm test -- --run` passes.

## 3. Background services and model providers

- [x] 3.1 Implement `ProfileService` with mocked browser storage tests covering profile CRUD, secret separation from sanitized profiles, preserving a key on blank edit, requiring a key for Gemini, and clearing the active model on delete; verify tests assert no secret appears in sanitized responses and `npm test -- --run` passes.
- [x] 3.2 Implement the abstract `ModelProvider` fetch/timeout/error template plus `GeminiProvider` and `OpenAiCompatibleProvider` with fetch-mocked tests for endpoint URLs, Gemini key header, optional bearer auth, request payloads, response text extraction, timeout, HTTP/network errors, and absence of keys in errors; verify `npm test -- --run` passes.
- [x] 3.3 Implement `FillRequestService` and `ModelClientFactory` with tests for missing active source/model errors, source loading from IndexedDB, prompt/provider invocation, parsed fill suggestions, and typed provider failures; verify tests assert only the selected endpoint is called with source content and eligible descriptors.
- [x] 3.4 Implement the typed `MessageRouter` and background entry point wiring profile, bootstrap, and fill commands; verify background tests cover every command response, confirm popup/settings responses contain sanitized profile metadata, and run `npm test -- --run`.

## 4. Content visibility, extraction, and control adapters

- [x] 4.1 Define the `LayoutProbe` interface, implement `DomLayoutProbe` and `CssHiddenRule`, and add fake-probe tests for `[hidden]`, ancestor `display: none`, visibility override rules, `content-visibility: hidden`, cumulative canceling/zero opacity, and zero-size controls; verify `npm test -- --run` passes.
- [x] 4.2 Implement `ClipRule` and compose `VisibilityInspector`; add fake-probe tests for hidden/clip overflow clipping, scroll-reachable overflow containers, and offscreen below-the-fold controls remaining eligible; verify `npm test -- --run` passes.
- [x] 4.3 Implement `OcclusionRule` with sample-point hit testing and tests for fully covered controls, partially covered controls, controls with descendants in the hit stack, and offscreen controls bypassing viewport hit testing; verify `npm test -- --run` passes.
- [x] 4.4 Implement `FieldDescriptorFactory`, `FieldExtractor`, and `FieldAdapterRegistry` with DOM tests for supported/excluded control types, labels/options/constraints, radio grouping, unnamed radios, non-empty controls, disabled/readonly controls, and stable synthetic field ids; verify `npm test -- --run` passes.
- [x] 4.5 Implement the text, select, checkbox, and radio-group adapters plus `FieldValueValidator` with tests for emptiness rules and validation of numbers, dates, max length, select/radio option values, and boolean checkbox values; verify `npm test -- --run` passes.
- [x] 4.6 Implement `FillPlanner` with tests for valid suggestions, unknown ids, duplicate ids, malformed entries, rejected values reported with reasons, and valid suggestions still applied when others are invalid; verify `npm test -- --run` passes.
- [x] 4.7 Implement `ControlWriter` with DOM-event tests verifying native property writes, bubbling `input` and `change` events for text/select/checkbox/radio, plain value assignment without HTML injection, and no calls to `click`, `submit`, or `requestSubmit`; verify `npm test -- --run` passes.

## 5. Content agent and selection interaction

- [x] 5.1 Implement `PickerOverlay` (closed Shadow DOM, non-layout-affecting highlight, Cancel control) and `RegionPicker` (capture-phase pointer/click/keyboard handling) with DOM tests for highlight updates, click capture preventing default/propagation, Escape cancellation preserving a prior target, and Cancel control behavior; verify `npm test -- --run` passes.
- [x] 5.2 Implement `ContentAgent` page state and selection commands with tests for idle/selecting/filling modes, rejecting duplicate selection and fill starts, storing/replacing the target, cancel preserving the target, detected disconnected targets, and state snapshots consumed by the popup; verify `npm test -- --run` passes.
- [x] 5.3 Implement `ContentAgent` fill orchestration (extraction, background `generateFills` call, planning, apply-time rechecks, summary storage, error release) with mocked background tests for success, partial success, no eligible fields, background failure, stale controls, and duplicate fills; verify `npm test -- --run` passes and summaries persist in page state until a new fill starts.
- [x] 5.4 Wire the content entry point with a singleton initialization guard and popup port state broadcasts; verify tests cover re-injection not duplicating listeners and state changes reaching connected ports.

## 6. Popup UI

- [x] 6.1 Implement `PopupView` and `PopupController` bootstrap with mocked extension APIs for content-script injection, restricted-page error handling, port state subscription, loading background bootstrap data, and disabling all popup controls while selecting or filling; verify `npm test -- --run` passes.
- [x] 6.2 Add upload and source-file selection flows using the shared validator/repository/settings with tests for valid uploads selecting the new file, invalid uploads leaving files and selection unchanged, persisted selection restoration, missing-file fallback, and the no-files empty state; verify `npm test -- --run` passes and uploaded text never appears in content-script messages.
- [x] 6.3 Add model-profile selection to the popup with tests for persisting the active id, restoring it on reopen, disabled empty state with options link, and preventing fills when no profile exists; verify `npm test -- --run` passes.
- [x] 6.4 Wire Select Region, Fill, prerequisite messages, fill errors, and the result summary panel into the popup with tests for enablement rules, start-selection/start-fill messages, busy-state locking, partial-result rendering, and restored last summary; verify `npm test -- --run` passes.

## 7. Options UI

- [x] 7.1 Implement `OptionsView` and `OptionsController` profile list/add/edit/delete flows through background messages with tests for listing sanitized profiles, saving updates, duplicate-name errors, deleting the active profile, and never rendering or requesting stored API keys; verify `npm test -- --run` passes.
- [x] 7.2 Implement `ProfileForm` with provider-specific fields, field-level validation errors, masked key placeholder behavior, blank-key preservation on edit, and key replacement; verify tests cover Gemini/local/remote cases and `npm test -- --run` passes.
- [x] 7.3 Remove endpoint host-permission checks, access status, and the Grant Access action from the options and fill flows so saved local/remote profiles can send fill requests directly without permission gating; verify tests cover direct profile saves and fills.

## 8. Integration and packaging verification

- [x] 8.1 Run `npm run typecheck`, `npm run lint`, `npm test -- --run`, `npm run build`, and `npx web-ext lint --source-dir dist`; verify all pass, no source file exceeds 300 lines, and `dist/` contains a loadable extension.
- [x] 8.2 Add a manual smoke fixture page covering visible, CSS-hidden, occluded, offscreen, and form-submit controls plus a loopback mock OpenAI-compatible server; document the smoke procedure in `README.md` and verify the mock server returns valid fill JSON and the fixture includes every smoke case.
- [x] 8.3 Run the documented Firefox smoke procedure with `web-ext run`: configure the local mock model, upload/select a source file, select and cancel regions, fill a form containing hidden/covered/offscreen fields, confirm only eligible fields change, events fire, no submission occurs, and fill results/errors render; record pass/fail notes in the change workspace.

## Workflow follow-up

- Archive the change after implementation and review are complete.
