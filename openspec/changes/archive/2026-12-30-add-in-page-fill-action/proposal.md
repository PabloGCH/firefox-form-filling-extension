# Proposal

## Why

Firefox closes a browser-action popup when the user clicks into the page to select a region. With the current flow the user must notice the popup closed and manually reopen it before pressing Fill, even though the selection succeeded, which makes region selection feel broken and adds friction to the core workflow.

## What Changes

- Show an in-page post-selection action bar after a region is selected, without modifying page layout or content.
- Provide **Fill** directly in the action bar so the user can start filling without reopening the browser-action popup.
- Provide in-page actions to select a different region or dismiss the bar while preserving the selected region for the popup.
- Check fill prerequisites (active source file, active model profile, valid selection) for the in-page Fill action and show clear missing-prerequisite guidance when fill is unavailable.
- Keep in-page fill using the same extraction, model request, validation, apply-time rechecks, result summaries, and no-submit behavior as popup-initiated fills; show progress, completion, partial, error, and no-fields outcomes in the in-page bar and keep the last summary available when the popup is reopened.
- Keep existing popup controls and state synchronization working; the popup continues to show the selection and fill result after reopening.
- Update content-script/background contracts, tests, README, and Firefox smoke verification for the in-page action bar.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `region-selection`: selection completion now displays an in-page action bar with Fill, change-region, and dismiss actions.
- `form-filling`: Fill may be initiated from the in-page action bar without reopening the popup, with prerequisite guidance and in-page result/error reporting while preserving popup behavior.

## Impact

- Content script: add an isolated in-page action bar component, wire it to ContentAgent selection/fill state, and handle in-page Fill, reselect, and dismiss actions.
- Background/shared: expose lightweight fill-readiness information (or equivalent) for the content script without exposing source text or API keys; extend content message/state handling if needed.
- Popup: retain current controls and reflect fills initiated in-page through existing content-state updates and restored summaries.
- Tests/docs: add DOM/content-agent/contract tests for the action bar, prerequisite states, in-page fill results, popup synchronization, and update README/smoke notes. No new extension permissions are expected.
