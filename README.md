# Firefox Form Filling Extension

A desktop Firefox extension that fills empty form fields from a local source file using a configured Gemini or OpenAI-compatible model.

## Scope

- Upload and select UTF-8 source files (`.txt`, `.md`, `.csv`, `.json`) up to 1 MiB from Settings; stored files are session-scoped and can be deleted in Settings.
- Configure Gemini or OpenAI-compatible local/remote model profiles in the options page.
- Select a region of the active page and fill empty, visible form controls inside it.
- Exclude CSS-hidden and occluded controls while still filling controls that require scrolling.
- Never submit forms automatically. Working code files stay at or below 300 lines.

Out of scope: PDF/binary extraction, cross-origin iframes, Shadow DOM form controls, multiple selects, password/file inputs, encrypted secret storage, and cloud sync.

## Settings

The Settings page keeps the **Add model profile** editor permanently visible so a profile can be added without opening a separate panel. Use **Edit** on a saved profile to load it into the editor, **Save profile** to save and return the editor to a blank add-profile state, and **Reset** to clear the editor without saving. Saved profiles can also be deleted individually.

### Importing model profiles from JSON

Use **Import profiles** in Settings to load one or more model profiles from a UTF-8 `.json` file up to 1 MiB. Manual profile creation remains available. The file format is:

```json
{
  "activeModel": "Gemini",
  "models": [
    {
      "name": "Gemini",
      "provider": "openai",
      "baseUrl": "https://generativelanguage.googleapis.com/v1beta/openai",
      "model": "gemini-3.5-flash",
      "apiKey": "<your-api-key>"
    }
  ]
}
```

- Allowed model fields are `name`, `provider`, `baseUrl`, `model`, and optional `apiKey`; unknown fields are rejected.
- `provider` accepts `openai` (imported as OpenAI-compatible), `openai-compatible`, or `gemini`. OpenAI-compatible entries require `baseUrl`; Gemini entries require `apiKey`.
- Imported profiles replace existing profiles whose display name matches case-insensitively. Other saved profiles are left unchanged. An imported entry fully replaces the matching profile, so omitting or blanking `apiKey` clears any previously stored key.
- If present, `activeModel` must match a model name in the file and becomes the active model. If omitted, the current active model is preserved.
- The whole import is validated before saving; invalid JSON, duplicate names, invalid endpoints, or an unknown `activeModel` leave stored profiles and settings unchanged. Imported API keys are never rendered in the page, logs, or error messages.

### Managing source files

Use the **Source files** section in Settings to upload `.txt`, `.md`, `.csv`, or `.json` source files up to 1 MiB and to remove stored files with each row's **Delete** button. Each row shows the file name, size, upload time, and an **Active source** marker where applicable.

- Uploading a source file validates UTF-8 and file type/size, stores it, and makes it the active source.
- Source files are kept in session-only extension storage: they survive popup close/reopen while Firefox stays open, and are cleared when Firefox restarts or the extension is reloaded or updated.
- Deleting a non-active file leaves the active source selected. Deleting the active source clears the active selection; the popup source selector shows the empty state until another file is uploaded.
- The popup only shows the stored-source selector and a **Settings** link; source uploading happens in Settings because Firefox closes the browser-action popup when a native file picker opens.

## Commands

```bash
npm install
npm run typecheck
npm run lint
npm test -- --run
npm run build
npx web-ext lint --source-dir dist
```

Load the extension in Firefox for manual testing:

```bash
npx web-ext run --source-dir dist
```

## Manual smoke fixture and mock model server

The repository includes a manual Firefox smoke fixture at `smoke/fixture.html`, a sample source file at `smoke/source.md`, an importable profile bundle at `smoke/profiles.json`, and a loopback OpenAI-compatible mock server at `smoke/mock-server.mjs`:

- Visible controls: text, email, textarea, select, checkbox, radio group, and number fields.
- CSS-hidden controls: `display: none`, `visibility: hidden`, and `[hidden]` fields.
- Occluded control: an input covered by an overlay.
- Offscreen control: a field below the fold behind a scroll spacer (remains eligible).
- Excluded controls: disabled and readonly fields, plus submit controls that record clicks/submissions.
- The fixture displays live `input`/`change` event logs and submit attempts in `#smoke-status`. Its form posts to `/submitted`, where the mock server displays `SUBMISSION DETECTED — smoke failed` if a submit ever occurs.

Start the mock server from the repository root, then build and launch Firefox with the built extension at the fixture URL:

```bash
node smoke/mock-server.mjs
# In a second terminal:
npm run build
npx web-ext run --source-dir dist --start-url http://127.0.0.1:8787/fixture.html
```

The mock server listens on `http://127.0.0.1:8787` by default and implements `POST /v1/chat/completions` with valid OpenAI-compatible JSON containing `{"fills":[...]}`. Configure a model profile with name `Smoke local`, provider `OpenAI-compatible`, model identifier `smoke-model`, base URL `http://127.0.0.1:8787/v1`, and a blank API key. The server logs one line per fill request and no prompt contents.

Smoke procedure:

1. Open the extension **Settings** page. Use **Import profiles** with `smoke/profiles.json` (or add the `Smoke local` profile above manually and save it). Confirm the saved profile appears in the list and is marked active. Edit it and click **Reset** to verify the always-visible editor resets to **Add model profile**.
2. In Settings **Source files**, upload `smoke/source.md`. Confirm it appears in the list with **Active source** and the upload field is cleared.
3. Open the extension popup on the fixture tab. Confirm there is no Upload source file control, that `source.md` is available in the source selector, and that `Smoke local` is selected as the model. Close and reopen the popup and confirm both selections are restored.
4. Test selection cancellation: click **Select region** in the popup, click the dashed smoke panel background to select `#smoke-region`, then choose **Select region** again and cancel with Escape or the in-page **Cancel** button. Confirm the previous region selection and enabled **Fill** button remain.
5. Click **Fill**. Confirm the mock server logs `POST /v1/chat/completions -> N fill suggestion(s)`, the popup shows a completed/partial result summary, and the fixture status shows `Submit events: 0` with no navigation to `/submitted`.
6. Return to Settings and click **Delete** on the active source file. Confirm the list is empty and the popup source selector shows the disabled empty state directing you to Settings. Restart Firefox or reload the extension and confirm previously uploaded source files are cleared.
7. Verify the filled values and events:
   - Visible fields are filled from the mock model (`Alex Morgan`, `alex@example.com`, bio, country `ca`, checkbox checked, plan `pro`, age `37`).
   - The offscreen field (scroll down inside the fixture) is filled with `Offscreen value from mock model.`
   - CSS-hidden and occluded fields remain empty.
   - Disabled and readonly fields are unchanged.
   - `input` and `change` events are logged for filled controls only.
   - Submit button/input click counts remain `0`, `submitEvents` remains `0`, and the page stays on `/fixture.html`.

## Privacy

Source file content and form field descriptors are sent only to the model endpoint you select when you press **Fill**. API keys are stored in extension-local storage and are never sent to page content scripts.
