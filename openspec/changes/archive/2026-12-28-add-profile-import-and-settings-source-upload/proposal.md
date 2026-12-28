# Proposal

## Why

Uploading source files from the browser-action popup fails in Firefox because opening the native file picker closes the popup before the upload can be read and saved. The profile editor also appears permanently open because author CSS overrides the `hidden` attribute, making the "Add model profile" button look broken. In addition, configuring multiple model profiles manually is tedious, and users need a way to remove uploaded source files without clearing all extension data.

## What Changes

- Remove the "Add model profile" button and keep the profile editor permanently visible in Settings. Rename the editor's "Cancel" button to "Reset", and after saving or resetting return the editor to its blank "Add model profile" state instead of hiding it.
- Add a JSON profile import flow in Settings that loads model profiles from a file, replaces existing profiles with matching case-insensitive names, leaves unrelated profiles untouched, and activates the profile named by `activeModel`. Manual profile add/edit/delete remains available.
- Remove source-file upload from the popup. The popup keeps its stored-source selector and Settings link only.
- Add a **Source files** section in Settings with upload, stored-file listing, active-state indication, and per-file Delete actions. Deleting the active source clears the active source selection.
- Store uploaded source files and content in session-scoped extension storage (`browser.storage.session`), so they survive popup close/reopen during the browser session but are cleared on browser restart or extension reload and are not written to the browser profile on disk.
- Update validation, background message contracts, options/popup tests, README, and smoke fixtures/docs to cover the new flows.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `model-configuration`: profile editor presentation and controls change (always-visible editor, no Add button, Reset control), and JSON profile import is added.
- `source-files`: source-file upload moves from the popup to Settings, stored files gain deletion, and storage lifetime becomes session-only.

## Impact

- Options UI/controller/view/form: remove Add button, rename Cancel to Reset, add JSON profile import, add Source files upload/list/delete section.
- Popup UI/controller/uploader: remove upload control and popup-side upload code; retain selector and Settings link.
- Background/shared: add profile-import parsing, validation, atomic profile replacement and active-model update; replace IndexedDB source storage with session-storage repository and add source save/delete messages; update bootstrap data/contracts.
- Tests and smoke assets: update popup/options/background/storage tests, README smoke procedure, mock server/fixture if needed, and validate in Firefox via `web-ext run`.
