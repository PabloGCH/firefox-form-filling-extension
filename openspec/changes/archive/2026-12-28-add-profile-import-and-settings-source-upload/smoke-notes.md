# Firefox Smoke Notes — add-profile-import-and-settings-source-upload

- Date: 2026-12-28
- Build: `npm run build` output in `dist/`
- Firefox: Mozilla Firefox 162.0.2 (headless temporary add-on loaded via `web-ext run`)
- web-ext: 10.10.0
- Fixture: `http://127.0.0.1:8787/fixture.html`
- Mock server: `node smoke/mock-server.mjs` (`http://127.0.0.1:8787/v1`)
- Profile import file: `smoke/profiles.json`
- Source files: `smoke/source.md`, temporary second source file for delete testing

## Result

**PASS** — all checks passed in the documented Firefox smoke procedure. The run
used real Firefox extension pages and browser UI driven by a local Marionette
harness; the real toolbar action popup was opened once to grant `activeTab` for
the fixture tab (page access only), and extension reload was triggered by the
`web-ext run` watcher.

## Checks

| Check | Result |
| --- | --- |
| Settings profile editor visible immediately; no Add model profile button; Reset control present | PASS |
| Reset clears profile fields and keeps editor visible in Add model profile state | PASS |
| Saving manually entered profile resets editor while keeping it visible | PASS |
| Importing `smoke/profiles.json` replaces matching profile, preserves unrelated profile, and activates imported model | PASS |
| Edit loads profile in always-visible editor; Reset from edit returns to blank Add state | PASS |
| Settings Source files starts empty with visible empty-state message | PASS |
| Uploading two source files in Settings marks latest `source.md` active and shows metadata/Delete controls | PASS |
| Deleting non-active source keeps active `source.md` selected | PASS |
| Popup has no Upload source file control and selects stored active source/model from session storage | PASS |
| Closing and reopening popup restores source and model selections | PASS |
| Escape cancels region selection while preserving prior selection and enabled Fill | PASS |
| Fill using session-stored source completes with `8 controls filled.` | PASS |
| Mock server log shows exactly one `POST /v1/chat/completions -> 8 fill suggestion(s)` | PASS |
| Visible and offscreen fields filled; CSS-hidden, occluded, disabled, and readonly controls unchanged | PASS |
| `input`/`change` events fired for filled controls only; zero submit clicks/events; fixture URL unchanged | PASS |
| Deleting active source clears Settings list and shows empty state | PASS |
| Popup after deleting active source shows disabled selector and `Upload a source file in Settings.` guidance | PASS |
| Extension reload clears session-stored source files while saved model profiles remain | PASS |

Evidence excerpts:

- Imported profile list after import:
  `Smoke local | OpenAI-compatible · smoke-model | Endpoint: http://127.0.0.1:8787/v1 | Active model`
  alongside preserved `Unrelated | OpenAI-compatible · keep-me | Endpoint: http://localhost:11434/v1`.
- After upload/delete: `source.md | File size: 230 bytes ... | Active source`; after deleting active,
  source list empty with empty hint visible and status `Source file deleted.`
- After extension reload: source list empty with empty hint visible, while saved profiles
  `Smoke local` (active) and `Unrelated` persisted, confirming session storage cleared source data
  without wiping `storage.local` profiles.
- Fixture status: input/change events for `full-name, email, bio, country, subscribe, plan, age,
  offscreen-field`; submit button clicks `0`, submit input clicks `0`, submit events `0`; page stayed
  on `/fixture.html`.
