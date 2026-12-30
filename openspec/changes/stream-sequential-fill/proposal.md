# Proposal

## Why

Filling currently waits for the model to finish the entire response and then writes every validated value in a single synchronous burst, so on long forms the user sees nothing happen for several seconds and then all fields change out of view at once.

If the existing single model request is consumed as a stream and displayed through a paced queue, users get immediate feedback: each field is filled as its value arrives, with the page scrolling to it and a short pause before the next one. No additional model requests are made, so provider rate limits are unaffected.

## What Changes

- Request the model's fill response as a server-sent event stream from the existing single HTTP request for both Gemini and OpenAI-compatible profiles; fall back to the existing full-response behavior when an endpoint returns non-streaming JSON.
- Parse the streamed JSON incrementally and emit each completed fill entry as soon as it is available, without waiting for the rest of the response.
- Add a content-script-to-background long-lived port that carries the fill request and streams fill progress events back to the content script, aborting the upstream request if the port closes.
- Fill validated values one at a time from a queue in the content script: the first value is applied as soon as it is available, and later values are spaced at least 1 second after the previous applied value; values that arrive later than that are applied immediately.
- Scroll the control for each filled value into view before or as it is applied; for radio groups scroll to the selected radio after it is checked.
- Allow partial application when a stream fails after some values were already applied: keep the applied values and report the error alongside them, instead of requiring all-or-nothing application.
- Change duplicate handling to first-wins: a repeated suggestion for an already filled field is rejected as a duplicate rather than blocking the first suggestion.
- Keep the final fill summary and error behavior available in the popup and in-page action bar once the stream is finished and every queued value has been applied.
- Out of scope: multiple model requests per fill, user-configurable pacing or cancellation UI, progress indicators beyond the existing filling state, prompt/response-schema changes other than instruction to return fills in field order, and new permissions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `form-filling`: Model fills are streamed from a single request and applied sequentially with at least one second between applied values, scrolling each filled control into view; mid-stream failures and duplicate suggestions have defined partial-result semantics.

## Impact

- `src/background/providers/` (`ModelProvider`, `GeminiProvider`, `OpenAiCompatibleProvider`) and `src/background/ModelClientFactory.ts` for streaming HTTP responses and SSE decoding.
- `src/background/FillRequestService.ts` and `MessageRouter.ts`/`BackgroundRequestParser.ts` for streamed fill generation over a background port; `background.ts` registers the port listener.
- `src/shared/ModelResponseParser.ts` (or a new incremental parser), `PromptBuilder.ts` (fill ordering instruction), `contracts.ts` (stream protocol messages, progress state).
- `src/content/ContentAgent.ts`, `ContentEntry.ts`, `FillPlanner.ts` (first-wins duplicates), content-side pacing queue and scrolling.
- Tests for providers, incremental parsing, port streaming, content pacing, scrolling, and partial summaries; README/smoke guidance.
- Must land after `fix-questionnaire-field-extraction` archives: its prompt wording edits and questionnaire labels are the basis for the `PromptBuilder` ordering instruction and the primary long-form manual test page.
