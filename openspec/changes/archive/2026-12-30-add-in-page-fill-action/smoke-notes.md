# Firefox Smoke Notes — add-in-page-fill-action

- Date: 2026-12-29
- Build: `npm run build` output in `dist/`; `npx web-ext lint --source-dir dist` passed with 0 errors/warnings/notices
- Firefox: Mozilla Firefox 162.0.2 (headless temporary add-on loaded via `web-ext run`)
- web-ext: 10.10.0
- Fixture: `http://127.0.0.1:8787/fixture.html`
- Mock server: documented `node smoke/mock-server.mjs` for setup/success flows, plus a temporary local mode server (not committed) on the same URL to force a rejected value for partial results and HTTP 500 for error results
- Setup: imported `smoke/profiles.json` with **Import profiles** and uploaded `smoke/source.md` with **Upload source file** through the real Settings page UI; profile showed `Active model` and source showed `Active source`
- Browser UI: the real toolbar action popup opened from the Extensions panel with `popup.html` and title `Form Filler`

Because Firefox closes the browser-action popup when the user clicks into the page, popup DOM/state inspection used the same `popup.html` page loaded in an extension tab connected to the fixture tab while the fixture tab stayed active (same approach as prior smoke runs). In-page action bar buttons were activated with real viewport pointer clicks against the closed Shadow DOM overlay, and screenshots were inspected for status/result text.

## Result

**PASS** — all required in-page action flow checks passed in Firefox.

## Checks

| Check | Result |
| --- | --- |
| Selection after popup closes: popup starts selection, clicking fixture panel completes selection, picker overlay is removed, and the in-page action bar appears with **Fill**, **Change region**, **Dismiss** and `Region selected: section#smoke-region` | PASS |
| **Change region** hides the bar and restarts selection; Escape cancels selection, preserves the selected region, and restores the bar | PASS |
| **Dismiss** hides the bar while the popup still sees the selection and enables Fill | PASS |
| Missing prerequisites: with source and model cleared, Fill is disabled and the bar shows `Select a source file and model profile in Settings to fill.` (model-missing guidance `Select a model profile in Settings to fill.` also observed) | PASS |
| In-page **Fill** runs the model request without reopening the popup and shows `Fill complete` / `8 controls filled.` | PASS |
| Visible fields (name, email, bio, country, subscribe checkbox, plan radio, age) and the offscreen field are filled from model values | PASS |
| CSS-hidden (`display:none`, `visibility:hidden`, `[hidden]`), occluded, disabled, and readonly controls remain unchanged (`readonly` stays `Keep me`) | PASS |
| Fill dispatches `input`/`change` events for filled controls only; fixture shows zero submit button/input clicks and zero submit events; URL stays `/fixture.html` | PASS |
| Popup reflects the same in-page fill summary and restored it after closing and reopening the popup (`Fill complete` / `7 controls filled.`) | PASS |
| Partial result: forced invalid country suggestion renders `Fill partially completed`, `7 controls filled.`, and `Rejected: Country — Value is not an available option for this control.` in the bar and popup; country stays empty while 7 other controls fill | PASS |
| Error result: simulated HTTP 500 renders `Fill failed` and `The model endpoint returned HTTP 500.` in the bar and popup with all controls unchanged | PASS |
| Dismissing the bar after a fill keeps the result available in the popup, including after reopening the popup | PASS |
| Page reload removes the action bar and starts the page with no selection | PASS |

Evidence excerpts:

- Success fill summary screenshot: `Fill complete` / `8 controls filled.`; mock log: `POST /v1/chat/completions -> 8 fill suggestion(s)`.
- Fixture status after success: `Input events: full-name, email, bio, country, subscribe, plan, age, offscreen-field`; `Change events:` same list; `Submit button clicks: 0`; `Submit input clicks: 0`; `Submit events: 0`.
- Field values after success: `Alex Morgan`, `alex@example.com`, `Smoke test bio from mock model.`, `ca`, subscribe checked, plan `pro`, age `37`, offscreen `Offscreen value from mock model.`; hidden/occluded/disabled fields empty; readonly `Keep me`.
- Partial summary screenshot: `Fill partially completed` / `7 controls filled.` / `Rejected: Country — Value is not an available option for this control.`; popup reported the same.
- Error summary screenshot: `Fill failed` / `The model endpoint returned HTTP 500.`; popup reported `Fill failed` with `0 controls filled.` and the same message.
- Reopened popup after in-page fill: source/model selected, Fill enabled, result panel visible with the last summary; after error + Dismiss, reopened popup still showed `Fill failed` and the HTTP 500 message.
