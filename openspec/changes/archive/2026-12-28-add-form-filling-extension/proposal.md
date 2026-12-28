# Proposal

## Why

Copying information from a source document into a web form is slow and error-prone, especially when field names do not match the source terminology. This change introduces a Firefox extension that keeps the source file and model configuration on the user's machine while using a configured LLM to map document content to the visible, fillable fields inside a user-selected region.

## What Changes

- Add a new Firefox extension with a toolbar popup, an options page, a background coordinator, and on-demand content scripts.
- Let users upload a local source file, choose which stored file to use, and choose a configured model from the popup.
- Let users manage model profiles in the options page, including Gemini API keys and OpenAI-compatible local or remote endpoint URLs.
- Add a "Select region" mode that highlights an element in the active page so the user can choose the form area; popup actions must be disabled while selection is active.
- Add a "Fill" action that extracts eligible form controls inside the selected element, asks the configured model for structured values, and applies valid values to the page without submitting the form.
- Ignore controls hidden by CSS or occluded by other elements, while still including controls that are only out of view because the page or a container must be scrolled.
- Establish an initial scope: text-based UTF-8 source files (TXT, Markdown, CSV, JSON) up to 1 MiB, top-level document targets, filling only empty fields, and no automatic form submission. PDF/binary extraction, images, cross-origin frames, and password/file inputs are out of scope.

## Capabilities

### New Capabilities

- `source-files`: Uploading, persisting, listing, and selecting the local source document used for filling.
- `model-configuration`: Managing model profiles, credentials, and endpoint settings, and choosing the active model.
- `region-selection`: Selecting and tracking a target element on the active page while preventing conflicting actions during selection.
- `form-filling`: Extracting fillable fields from the selected region, obtaining model-generated values, applying them safely, and reporting outcomes.

### Modified Capabilities

None.

## Impact

- Adds a new extension codebase, manifest, build configuration, and tests; no existing application code is modified.
- Uses Firefox extension APIs for active-tab access, script injection, local storage, and option/popup pages.
- Adds external network calls to a user-configured Gemini or OpenAI-compatible endpoint; source document text and form field metadata are sent to that endpoint, while API keys stay in the extension background context.
- Persists uploaded source content in IndexedDB and model/selection settings in local extension storage.
