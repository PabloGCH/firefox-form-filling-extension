# Tasks

## 1. Streaming model providers

- [ ] 1.1 Add an SSE response decoder and a streaming method to `ModelProvider` that yields text chunks, supports an `AbortSignal`, uses an idle timeout reset on each chunk, and maps HTTP/network/timeout/parse errors to existing `AppError` codes. Verify with provider tests covering split chunk boundaries, CRLF, comments, `error` events, timeout, and abort.
- [ ] 1.2 Implement streaming requests in `GeminiProvider` (`streamGenerateContent?alt=sse`, same body/schema) and `OpenAiCompatibleProvider` (`stream: true`, `delta.content`), with a fallback that consumes a non-SSE successful response as the existing JSON payload. Verify request URLs/bodies and streamed text in `tests/background/model-providers.test.ts`; keep existing non-streaming tests passing by having `generate()` collect the stream.
- [ ] 1.3 Update provider smoke/mock endpoint support if needed so the mock server can stream SSE fill responses. Verify `npm run typecheck` and targeted provider tests pass.

## 2. Incremental fill parser

- [ ] 2.1 Add a streaming fills parser that emits each completed element of the `fills` array as soon as it parses, while tolerating leading whitespace/markdown fences and tracking string escapes, depth, and chunk splits; finalize structural errors at end of stream. Verify with unit tests for values split across chunks, escaped quotes/backslashes/unicode, primitives, malformed entries, unclosed arrays, and fenced output.
- [ ] 2.2 Route full-text parsing through the same element parsing so `ModelResponseParser.parse()` behavior and malformed-entry errors stay unchanged for non-streaming input. Verify existing prompt/parser tests still pass and add equivalence cases.

## 3. Streamed fill transport

- [ ] 3.1 Add `FillRequestService.streamFills(fields, emit, signal)` that performs existing settings/source/profile checks, drives the provider stream through the incremental parser, emits parsed suggestions incrementally, and propagates abort. Keep `generateFills` as a wrapper collecting the stream. Verify with service tests for multiple emitted suggestions, parse/network errors, and abort.
- [ ] 3.2 Add the background fill port listener (named port, validated start message, `suggestion`/`done`/`error` messages, abort on disconnect) in the background and wire it in `background.ts`; keep the one-shot `generateFills` request as a compatibility wrapper. Verify with background wiring/port tests for successful streaming, error delivery, malformed start message, and disconnect abort.
- [ ] 3.3 Switch content script fill requests to the fill port, exposing a stream abstraction to `ContentAgent` that surfaces suggestions, completion, errors, and disconnect abort; keep readiness requests unchanged. Verify with content entry tests using a fake streaming port and confirm no extra HTTP requests are issued.

## 4. Sequential pacing, scrolling, and summaries

- [ ] 4.1 Refactor suggestion validation into per-suggestion handling used by `ContentAgent` with seen-field tracking so later duplicate suggestions are rejected while the first is applied; keep `FillPlanner` full-array behavior aligned with first-wins duplicates. Verify with planner/content tests for duplicate, unknown, invalid, and valid suggestions.
- [ ] 4.2 Implement the content-side FIFO queue and pacing loop: first valid suggestion applied immediately, later ones no sooner than 1 second after the previous write, late arrivals applied immediately, and `checkSnapshot` run right before each write. Verify with fake timers in content agent tests for fast arrivals, slow arrivals, and eligibility changes while queued.
- [ ] 4.3 Scroll the written control into view (selected radio for radio groups) using `scrollIntoView` with centered block and reduced-motion-aware behavior, without focusing or submitting. Verify with content tests asserting the target element and options.
- [ ] 4.4 Handle stream completion/error and target disconnect: wait for queue drain before final summary, discard pending queue and keep applied fills on stream error, report partial/error summary with failure message, and finalize disconnected targets safely. Verify with content agent tests covering stream error before/after fills, malformed trailing output, queue draining after `done`, and target removal.
- [ ] 4.5 Update the in-page action bar/popup rendering of partial stream-error summaries and document the sequential fill behavior in `README.md`. Verify existing popup/action bar tests plus a new partial-error summary case, and confirm all changed files stay within the 300-line limit.

## 5. Prompt ordering and compatibility

- [ ] 5.1 After `fix-questionnaire-field-extraction` lands, add the instruction to return fills in descriptor order to `PromptBuilder` without changing the schema or questionnaire wording, and rebuild the prompt tests. Verify prompt tests assert the ordering instruction alongside existing questionnaire and untrusted-data instructions.

## 6. Integration verification

- [ ] 6.1 Run `npm run typecheck`, `npm run lint`, `npm test -- --run`, `npm run build`, and `npx web-ext lint --source-dir dist`; fix any regressions. Verify all pass.
- [ ] 6.2 Verify in Firefox with a multi-field questionnaire page and a Gemini profile plus an OpenAI-compatible profile: one HTTP request is made, fills appear one at a time at least 1 second apart, the page scrolls to each filled control, the summary appears only after the last fill, and a non-streaming compatible endpoint still fills the form. Record pass/fail evidence in `openspec/changes/stream-sequential-fill/smoke-notes.md` and fix any issues found.

## Workflow follow-up

- Keep the change unapplied until `fix-questionnaire-field-extraction` is complete and archived, then apply this change.
- Archive the change after Firefox verification is complete.
