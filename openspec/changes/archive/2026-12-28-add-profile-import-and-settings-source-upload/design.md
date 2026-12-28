# Design

## Context

See `proposal.md` for motivation and `specs/model-configuration/spec.md` and `specs/source-files/spec.md` for required behavior.

Current constraints that shape this design:

- Firefox browser-action popups are destroyed when the native file picker opens, so uploads must run from a normal extension tab (`options.html`, which is configured with `open_in_tab: true`).
- `options.css` applies `display: grid` to `.panel`, overriding the user-agent `[hidden] { display: none }` rule; the profile editor currently remains visible and the Add/Cancel controls appear broken.
- Profile storage lives in `browser.storage.local` (`profiles`, `modelSecrets`, `settings`); background owns profile CRUD and model calls.
- Source files currently live in IndexedDB (`form-filler-source-files`) with `activeSourceId` in `storage.local`; both popup and background access them directly.
- Existing extension code keeps all files at or below 300 lines and is tested with Vitest/happy-dom/fake-indexeddb plus a real Firefox smoke run.

## Goals / Non-Goals

**Goals:**

- Make the profile editor always visible, remove the Add button, rename Cancel to Reset, and keep saving/resetting returning to a blank add state.
- Import profile bundles from JSON atomically in the background while preserving write-only credential handling.
- Make source upload work reliably from Settings, support listing and deleting source files there, and remove upload from the popup.
- Store source files in memory-only session storage so they survive popup reopen during the session but are cleared on browser restart/extension reload and never written to disk.
- Keep existing manual profile management, popup source selector, Settings link, and fill flow working.

**Non-Goals:**

- Deleting or exporting model profiles in bulk from JSON.
- Storing source files or API keys in encrypted storage/keychain.
- Editing source files after upload or uploading from the popup.
- Changing fill extraction, planning, or control-writing behavior.

## Decisions

### 1. Always-visible profile editor

- Remove `#add-profile` from `options.html`/`OptionsView`/`OptionsController`; remove the `hidden` attribute from `#profile-editor` and never hide it in `OptionsView.render`.
- Add `[hidden] { display: none !important; }` to `options.css` so hidden hints/other panels respect the attribute despite `.panel { display: grid }`.
- Model editor state as `'add' | 'edit'` with `'add'` as initial state:
  - `resetEditor()` resets the form, clears field errors, sets mode to `'add'`, title to `Add model profile`, and keeps the editor visible.
  - Edit loads the profile into the form and sets title `Edit model profile`.
  - Successful save and applying bootstrap after a deleted edited profile call `resetEditor()`.
- Rename the editor reset control to `Reset` (`#reset-profile` / `onReset`) and wire it to `resetEditor()`.
- Alternative considered: keep editor hidden behind a fixed CSS rule. Rejected by user preference: fewer clicks and no separate Add button.

### 2. JSON profile import

- Add a **Import profiles** control in the Model profiles panel header: a button plus hidden `<input type="file" accept=".json,application/json">`. The options page validates file extension `.json`, byte size ≤ 1 MiB, and fatal UTF-8 decoding, resets the input after selection, and sends the decoded text to background as `{ type: 'importProfiles', content }`.
- Background parses/validates with a dedicated `ProfileImportParser`/import service before any write:
  - Top-level object allows only `activeModel` (optional string) and `models` (non-empty array); unknown keys are rejected.
  - Each model entry allows only `name`, `provider`, `baseUrl`, `model`, `apiKey`; required strings trimmed; provider accepts `openai` (canonicalized to `openai-compatible`), `openai-compatible`, or `gemini`; OpenAI-compatible requires `baseUrl`; Gemini requires a non-empty `apiKey`; duplicate names within the file are rejected case-insensitively; base URLs pass `EndpointPolicy`/`ProfileValidator`.
  - `activeModel`, when present, must match a model name in the file case-insensitively; otherwise the import is rejected. When absent, current active model is preserved.
- Replacement/merge semantics: each imported model matches an existing profile by case-insensitive display name and replaces it in place (preserving profile id when matched); unmatched imported entries are created; unrelated existing profiles stay. Imported profiles fully replace values; omitted/blank `apiKey` clears a stored key (Gemini then fails validation).
- Validate all entries first, then commit profiles, secrets, and updated active model id in one storage update; return refreshed sanitized `BootstrapData` (`importProfiles` command added to `MessageRouter`/`BackgroundRequestParser`/contracts). Options updates its state from the response, resets the editor, and shows a short success/error status.
- Never include raw JSON values or `apiKey` in errors, logs, DOM, or response; error messages use indexed field paths such as `models[1].baseUrl`.
- Alternative considered: parse/validate in options and call `saveProfile` repeatedly. Rejected because it can partially import on a later failure and would duplicate validation/secret handling.

### 3. Source files in Settings with session storage

- Remove `#upload-input` and upload handling from popup (`popup.html`, `PopupView`, `PopupController`, `PopupSourceUploader`); keep the source selector, empty state directing users to Settings, and existing Settings link.
- Add a **Source files** panel to `options.html` with an upload input (`.txt`, `.md`, `.csv`, `.json`), empty hint, and list showing name, size/upload time, active marker, and Delete button. Upload sets the new file as active; deleting the active source clears `activeSourceId`; deleting a non-active source keeps it.
- Replace IndexedDB `SourceFileRepository` with a session-storage-backed repository using `browser.storage.session` via a `StorageAreaLike` adapter:
  - Two keys (`sourceFiles` metadata list and `sourceContents` map) written together in one `storage.set` so metadata/content stay consistent.
  - Methods `save`, `list`, `getContent`, `has`, `delete`; no IndexedDB open/close lifecycle.
  - Background `BackgroundBrowserApi.storage` gains `session`; background creates the session repository and passes it to `MessageRouter` and `FillRequestService`.
- Add background commands `saveSourceFile` (`{ name, content }`) and `deleteSourceFile` (`{ sourceId }`) returning refreshed sanitized `BootstrapData`:
  - `saveSourceFile` re-validates `name`/encoded byte size with `SourceFileValidator`, creates id/uploadedAt, saves in session repository, sets `activeSourceId`, and reports storage/quota failures without changing active state.
  - `deleteSourceFile` rejects missing ids, removes metadata+content, clears `activeSourceId` when it matched, and returns refreshed bootstrap.
  - Source content travels only from Settings to background via internal runtime message; it is never sent to content scripts or rendered in options/popup DOM.
- Options uses bootstrap to render source files and active state; after upload/delete it applies returned bootstrap. Popup continues reading bootstrap on reopen.
- Alternative considered: keep IndexedDB and clear on startup. Rejected because data would still touch disk during/after browser sessions and require cleanup orchestration; `browser.storage.session` is memory-only and automatically cleared on browser/extension lifecycle events.

## Risks / Trade-offs

- [Session storage quota (~10 MB) and in-memory lifetime] -> enforce 1 MiB per file, surface storage/quota save errors, provide Delete in Settings, and document that extension reload/update also clears files.
- [Imported API keys are plaintext in the JSON file and extension storage] -> validate/import in background, never render/echo/log keys, keep secrets in existing `modelSecrets` storage only, show only sanitized status.
- [Replacing a profile with an omitted key clears it] -> full-replacement semantics in spec/design; explicit error for Gemini without key and visible saved profile values/status make outcome clear.
- [Options page displays stale source list if popup changes active source while Settings is open] -> refresh from bootstrap on page open and after Settings actions; popup state is authoritative for fill selection.
- [Always-visible editor changes layout/tests] -> remove obsolete Add/Cancel assertions and update options tests; validate hidden hints/panels in Firefox smoke.

## Migration Plan

- Greenfield extension is not released; no user data migration is required. Old IndexedDB `form-filler-source-files` data is abandoned (and may optionally be deleted during upgrade), while `storage.local` profiles/settings remain compatible.
- Rollback: revert the change; manual profile management and popup upload behavior are restored by source control.
