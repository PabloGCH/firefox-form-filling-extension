# Firefox Smoke Run Notes

- Date: 2026-12-28
- Extension build: `npm run build` output in `dist/`
- Firefox: Mozilla Firefox 162.0.2 (headless, temporary add-on loaded by `web-ext run`)
- web-ext: 10.10.0
- Fixture: `http://127.0.0.1:8787/fixture.html` (`smoke/fixture.html`)
- Mock model server: `node smoke/mock-server.mjs` (`http://127.0.0.1:8787/v1`)

## Result

**PASS** — all smoke checks passed. Endpoint host-permission gating, access
status, and Grant Access UI are no longer part of the extension; fill requests
go directly to the configured endpoint from the background context.

The run used the documented procedure in `README.md` with real Firefox extension
pages and browser UI, driven by a local Marionette automation harness. The real
toolbar action was invoked once to grant `activeTab` for the fixture tab (page
access, unrelated to model endpoint access); the popup flow then ran in an
extension tab connected to the fixture tab so state could be inspected without
the popup closing. The mock server sends CORS headers, so the background fetch
to the configured OpenAI-compatible endpoint succeeded without host permissions.

## Checks

| Check | Result |
| --- | --- |
| `web-ext run --source-dir dist` loads temporary add-on on fixture tab | PASS |
| Options: add `Smoke local` OpenAI-compatible profile (`smoke-model`, `http://127.0.0.1:8787/v1`) | PASS |
| Profile list shows saved profile with no endpoint access status or Grant Access action | PASS |
| Saving profile sends no model request | PASS |
| Popup connects to fixture page and lists saved model profile | PASS |
| Popup starts with no source files and disabled Fill explaining prerequisites | PASS |
| Upload `smoke/source.md` adds and selects it as active source | PASS |
| Selecting model in popup persists and enables prerequisites | PASS |
| Fill remains disabled until a region is selected | PASS |
| Select Region + click smoke panel padding selects region and enables Fill | PASS |
| Starting selection again and pressing Escape cancels, preserving selection and Fill | PASS |
| Fill runs directly without any endpoint permission gate and renders `Fill complete` / `8 controls filled.` | PASS |
| Mock server log shows exactly one `POST /v1/chat/completions -> 8 fill suggestion(s)` | PASS |
| Visible fields (name, email, bio, country, checkbox, radio, age) and offscreen field filled from model values | PASS |
| CSS-hidden (`display:none`, `visibility:hidden`, `[hidden]`), occluded, disabled, and readonly controls unchanged/empty | PASS |
| Bubbling `input` and `change` events fired for all 8 filled controls only | PASS |
| No submit button/input clicks, no submit events, page stayed on `/fixture.html` | PASS |

Evidence excerpts:

- Options profile list: `Smoke local | OpenAI-compatible · smoke-model | Endpoint: http://127.0.0.1:8787/v1 | Edit | Delete`.
- Mock server log after fill: one line `POST /v1/chat/completions -> 8 fill suggestion(s)`.
- Fixture events log: `Input events: full-name, email, bio, country, subscribe, plan, age, offscreen-field`;
  `Change events: full-name, email, bio, country, subscribe, plan, age, offscreen-field`;
  submit button clicks `0`, submit input clicks `0`, submit events `0`.
