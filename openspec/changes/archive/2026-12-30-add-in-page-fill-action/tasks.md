# Tasks

## 1. Background fill-readiness command

- [x] 1.1 Add a sanitized `getFillReadiness` background request/response contract and route it through `BackgroundRequestParser` and `MessageRouter`; implement `FillRequestService.getReadiness()` using active settings, profile lookup, and source-file existence (`SourceFileRepository.has`) returning `{ ready, missing }` without source text or secrets. Add tests for ready, missing source, missing model, both missing, stale active ids, and response sanitization; verify `npm run typecheck` and `npm test -- --run tests/background tests/shared` pass.
- [x] 1.2 Update background/options test harnesses and mocks for the extended `FillRequestService`/`MessageRouter` contracts, and verify the full background unit suite passes with `npm test -- --run tests/background`.

## 2. In-page selection action bar UI

- [x] 2.1 Implement `SelectionActionBar` as a closed Shadow DOM fixed overlay with Fill, Change region, and Dismiss buttons, an aria-live status/result region, disabled states, compact scrollable summary details, and `pointer-events: none` on the host; share summary title/count/issue formatting between the popup and action bar where practical. Add DOM tests for button callbacks, disabled states, status/result rendering, and non-layout-affecting host styles; verify `npm run typecheck` and targeted component tests pass.
- [x] 2.2 Add tests for partial/error/no-fields summary rendering and long skipped/rejected lists in the action bar, and verify `npm run lint` and component tests pass without exceeding the 300-line file limit.

## 3. ContentAgent action-bar lifecycle

- [x] 3.1 Integrate `SelectionActionBar` and `requestReadiness` into `ContentAgent`: show the bar after selection, hide it during picker selection, restore it on cancel, handle Dismiss without clearing the target, refresh readiness with stale-response protection, and hide/clear the bar when the selected target disconnects via a scoped `MutationObserver`. Add content-agent tests for these state transitions; verify `npm run typecheck` and `npm test -- --run tests/content` pass.
- [x] 3.2 Wire in-page Fill through `ContentAgent.startFill()`, disabling Fill/Change region while filling and rendering progress plus the resulting summary/error in the bar; verify popup-initiated fills update the visible bar and in-page fills preserve last summaries for popup reopen. Add tests for successful, partial, error, busy/duplicate, and disconnected-target cases; verify `npm test -- --run tests/content` passes.

## 4. Content entry, popup compatibility, and README

- [x] 4.1 Wire `ContentEntry` readiness requests to background `getFillReadiness` with response validation and failure fallback; update content-entry tests for readiness wiring, port broadcasts, and action-bar interactions, and add popup tests confirming in-page fills are reflected when the popup opens/reopens. Verify `npm test -- --run tests/content tests/popup` passes.
- [x] 4.2 Update README usage/smoke instructions to describe the post-selection in-page Fill, Change region, and Dismiss controls and missing-prerequisite guidance; verify documented labels match the action bar and README checks pass.

## 5. Integration and Firefox verification

- [x] 5.1 Run `npm run typecheck`, `npm run lint`, `npm test -- --run`, `npm run build`, and `npx web-ext lint --source-dir dist`; verify all pass, no source/test/smoke file exceeds 300 lines, and `dist/` contains a loadable extension.
- [x] 5.2 Run the documented Firefox smoke procedure with `web-ext run` covering popup-close after region selection, in-page Fill/Change region/Dismiss actions, missing-prerequisite guidance, partial/error result display, popup reopen summary sync, hidden/occluded/offscreen fill behavior, and no submission; record pass/fail evidence in the change workspace and fix any issues found.

## Workflow follow-up

- Archive the change after implementation and review are completed.
