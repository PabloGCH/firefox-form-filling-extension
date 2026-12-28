# Tasks

## 1. Profile editor cleanup

- [x] 1.1 Remove the Add model profile button, keep the profile editor permanently visible, rename Cancel to Reset, and add a global `[hidden]` CSS rule so panel visibility respects the attribute; update `OptionsView`, `OptionsController`, `ProfileForm`, options HTML/CSS, and options tests so saving, resetting, and deleting an edited profile return the editor to a blank add state while visible. Verify `npm run typecheck` and `npm test -- --run tests/options/profile-form.test.ts tests/options/options-profiles.test.ts tests/options/options-validation.test.ts` pass.
- [x] 1.2 Update README Settings instructions to describe the always-visible profile editor and Reset control, and verify documented labels match the options page.

## 2. JSON model profile import

- [x] 2.1 Add background/shared profile import parsing and validation for the JSON bundle format (`activeModel`, `models`, provider `openai` alias, `model`, optional `apiKey`), all-or-nothing validation, same-name replacement preserving unrelated profiles, active-model selection, and an `importProfiles` background command that commits profiles, secrets, and settings atomically; add tests covering valid import, provider aliases, replacement, preserved unrelated profiles, duplicate/invalid/insecure/unknown-active rejection, missing key clearing, and secret-free errors/responses. Verify `npm run typecheck` and `npm test -- --run tests/background tests/shared` pass.
- [x] 2.2 Add the Settings **Import profiles** button and `.json` file input, validate extension/size/UTF-8 before reading, send decoded content to background `importProfiles`, refresh bootstrap, reset the editor, and display success or field-path errors without rendering keys; add options tests covering success, malformed/oversized/non-UTF-8 files, duplicate-name replacement, active-model update, and DOM/status secret absence. Verify `npm test -- --run tests/options` passes.
- [x] 2.3 Document the JSON profile file format and replacement/activation semantics in README using a placeholder key, and verify the documented fields match the import parser tests.

## 3. Session-scoped source storage and background commands

- [x] 3.1 Replace the IndexedDB source repository with a `browser.storage.session`-backed repository (metadata and content written together), update background storage wiring and `SourceFileRepository`/FillRequestService consumers, and add background `saveSourceFile`/`deleteSourceFile` commands with validation, active-source clearing, and quota/storage error handling; update shared/background tests to use session storage. Verify `npm run typecheck` and `npm test -- --run tests/shared tests/background` pass.
- [x] 3.2 Add storage/session tests covering persistence across popup reopen with the same session storage, clearing when a new empty session storage replaces it (browser restart/extension reload), delete of active and non-active files, single-write metadata/content storage, and source text absence from bootstrap and content-script messages. Verify the targeted tests and `npm run lint` pass.

## 4. Settings source management and popup cleanup

- [x] 4.1 Add the Settings **Source files** panel with upload control, empty state, file list (name, size/upload time, active indicator), and per-file Delete action wired to background source commands; add options tests for upload success, invalid/oversized/non-UTF-8 failures, delete active/non-active behavior, quota errors, and absence of source text from DOM/status. Verify `npm run typecheck` and `npm test -- --run tests/options` pass.
- [x] 4.2 Remove source-file upload from the popup (`popup.html`, `PopupView`, `PopupController`, delete `PopupSourceUploader`), keeping the source selector, Settings link, and empty-state guidance to Settings; update popup test helpers and tests for selector selection, popup-reopen restoration, missing-file fallback, no upload control, and no source text in content messages. Verify `npm test -- --run tests/popup` passes.
- [x] 4.3 Update README source-file/upload/delete documentation and the manual smoke procedure, add `smoke/profiles.json` for import smoke coverage, and verify smoke asset tests and documented commands match the scripts/files (`npm test -- --run tests/smoke`).

## 5. Integration and Firefox verification

- [x] 5.1 Run `npm run typecheck`, `npm run lint`, `npm test -- --run`, `npm run build`, and `npx web-ext lint --source-dir dist`; verify all pass, no source/test/smoke file exceeds 300 lines, and `dist/` contains a loadable extension.
- [x] 5.2 Run the documented Firefox smoke procedure with `web-ext run`: verify the always-visible profile editor/Reset, JSON profile import/replacement/active model, Settings source upload surviving popup reopen, source deletion for active/non-active files, successful fill with unchanged hidden/occluded/offscreen behavior, no submission, and session clearing after browser restart or extension reload; update `README.md`/smoke notes with pass/fail evidence in the change workspace.

## Workflow follow-up

- Archive or sync the completed `add-form-filling-extension` change first so the base `model-configuration` and `source-files` specs exist before archiving this change.
- Archive this change after implementation and review are complete.
