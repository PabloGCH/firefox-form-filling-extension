# Design

## Context

See `proposal.md` - Why and `specs/form-filling/spec.md` for behavior.

Current flow: `ContentEntry` sends a one-shot `generateFills` runtime message; `MessageRouter` calls `FillRequestService.generateFills`, which builds the prompt, calls `ModelProvider.generate()` (awaits `response.json()`), runs `ModelResponseParser.parse()` on the full text, and returns the whole suggestion array. `ContentAgent.runFill()` plans all suggestions with `FillPlanner`, then writes every field in one loop.

Constraints to respect:

- Firefox MV3 extension; no new permissions. Content scripts can call `runtime.connect()` to the background and the background can listen on `runtime.onConnect`.
- `system` prompt wording and the JSON fills contract are being refined by `fix-questionnaire-field-extraction`; this change must land after it and must not alter the response schema.
- Existing eligibility checks (`FieldExtractor.checkSnapshot`), validators, writer, and summary model remain the safety boundary.
- Background owns API keys and endpoint policy; content scripts never call providers directly.

## Goals / Non-Goals

**Goals:**

- One model HTTP request per fill, consumed as a stream when the endpoint supports it.
- Incremental, chunk-boundary-safe extraction of completed fill suggestions.
- Content-side paced queue with scrolling and a single final summary.
- Clean abort and error paths for mid-stream failures, port closure, and disconnected targets.

**Non-Goals:**

- Changing provider request fields other than enabling streaming.
- Multi-request per-field generation, retries, or partial re-requests.
- New UI for progress or cancellation beyond the existing filling state.
- Configurable delay, scrolling animations, or field highlighting.

## Decisions

### 1. Provider streaming contract

Add a streaming method to `ModelProvider` that yields text chunks and accepts an `AbortSignal`, reusing the existing request-building and error mapping. Keep `generate()` as a thin wrapper that collects the stream for callers/tests that need the full text.

- Gemini: build the same body against `/v1beta/models/<model>:streamGenerateContent?alt=sse` (instead of `:generateContent`); parse SSE `data:` JSON frames and yield `candidates[*].content.parts[*].text`. Keep `responseMimeType`/`responseSchema` unchanged.
- OpenAI-compatible: keep `/chat/completions`, add `stream: true`; parse SSE frames and yield `choices[*].delta.content` (string or text parts) until `[DONE]`.
- SSE decoding: read `response.body.getReader()` with a streaming `TextDecoder`, buffer partial lines across chunks, normalize CRLF, ignore comment/keepalive lines, surface an SSE `error` event as `AppError('http'|'parse')`.
- Fallback: if the response is successful but its content type is not `text/event-stream`, or the body is absent, consume it as the existing JSON payload and yield a single text chunk. This supports OpenAI-compatible servers that ignore `stream`.
- Timeout: replace the single total-request timer with an idle timeout (same default) that resets on each chunk and aborts the request; caller abort via `AbortSignal` is separate.
- Alternatives: NDJSON output (rejected: Gemini/OpenAI structured output expects a JSON object root and breaks the existing contract); multiple requests (rejected by scope/provider rate limits); WebSocket/EventSource (unnecessary, fetch streaming is available).

### 2. Incremental fill parser

Add a streaming parser that consumes text chunks and emits each completed element of the `fills` array as soon as its closing brace is parsed. Implementation is a small escape-aware scanner tracking string state and brace/bracket depth; it tolerates leading whitespace/markdown fences and only commits an object once its JSON is complete. `ModelResponseParser.parse(raw)` is retained for full-text inputs and delegates to the same entry parsing so malformed entries keep producing `parse` errors in non-streaming paths.

- Emit parsed elements (not yet validated) so `FillPlanner` remains the single validator; a malformed element is rejected without aborting the scan when possible.
- `finish()` checks that the wrapper closed properly and the array ended; structural problems at end-of-stream raise a parse error (which becomes a mid-stream failure if fills were already applied).
- Escaped quotes/backslashes, unicode escapes, numbers/booleans, and tokens split across arbitrary chunk boundaries are parser test cases.
- Alternative: split on newlines/NDJSON (rejected above); rely on provider tool-call streaming (not portable).

### 3. Content-to-background fill port

Introduce a named runtime port (for example `form-filler-fill`) opened by the content script for each fill.

```
content                                   background
connect({name: 'form-filler-fill'})
postMessage({type:'start', fields})  -->  onConnect listener
                                          FillRequestService.streamFills(fields, emit, signal)
onMessage {type:'suggestion', ...}   <--  emit each parsed suggestion
onMessage {type:'done'}              <--  stream ended
onMessage {type:'error', error}      <--  failure
disconnect / abort                   -->  AbortController.abort()
```

- `FillRequestService.streamFills(fields, onSuggestion, signal)` performs validation/settings lookup as today, then drives the provider stream and parser, invoking `onSuggestion` per parsed element. Errors map through existing `AppError`/`toErrorPayload`.
- The port listener validates the start message with the existing background request parsing helpers and ignores malformed messages with an error response.
- On port disconnect (navigation, tab close, content cancel), the background aborts the provider request. On completion the background closes the port after sending `done`/`error`.
- Keep the one-shot `generateFills` request handling as a wrapper that collects the stream into an array so existing callers/tests do not break; the content script switches to the port path.
- Alternative: `browser.tabs.sendMessage` broadcasts with correlation ids (needs tab tracking, more permission surface/noisy); `runtime.sendMessage` cannot stream replies.

### 4. Paced queue and scrolling in the content script

`ContentAgent` consumes a suggestion stream instead of an array. New abstraction: an async iterable/callback stream with `for await` and an abort/disconnect hook, adapted in `ContentEntry` from the port.

Per fill:

1. Extract snapshots and descriptors once (as today).
2. Iterate suggestions. For each, validate structure/type/options with the existing `FieldValueValidator` and snapshot lookup synchronously as it arrives; track seen field ids so a later duplicate is rejected (first wins). Valid items enter a FIFO queue.
3. A consumer loop dequeues when available and waits until `lastAppliedAt + 1000ms` before applying; the first item has no wait, and an item arriving after the interval applies with no wait. Waiting happens before `checkSnapshot`, so eligibility is still checked immediately before writing.
4. At apply time call `extractor.checkSnapshot`, `writer.write`, and scroll: compute the element to reveal (the written control, or the checked radio for radio groups) and call `scrollIntoView({block:'center', behavior: reducedMotion ? 'auto' : 'smooth'})` via the control's own `scrollIntoView`; never focus or submit. Read `prefers-reduced-motion` from `document.defaultView?.matchMedia`.
5. Track `filled`, `skipped`, `rejected`.

Completion rules: when the stream ends, continue draining the queue; finalize only after the queue is empty. If the stream errors, stop the consumer and discard pending queued items (spec: not-yet-applied values are not written), abort the port, and finalize with the error message alongside already-filled fields (`partial` if any filled, `error` otherwise). If the target disconnects, discard the queue, abort the port, and report the disconnected summary.

- `FillSummaryFactory` gains a method for a stream failure with already-applied results; existing summaries keep their shape.
- State emissions: keep `mode: 'filling'` until finalization; emit on each applied fill is optional and not required by the spec (popup already listens to state broadcasts, so a simple `filledCount` can be added later without protocol change).
- Alternatives: pacing in the background (rejected: no access to DOM/viewport or eligibility state); toggling scroll after writing (either order is acceptable; scrolling before write ensures the user sees the change; tests can assert scroll called for each written control); timer-based setTimeout chain per item (needs cleanup on abort, async waiter with abortable delay is cleaner).

### 5. Prompt ordering

Add a single instruction to `PromptBuilder` telling the model to emit fills in the order the descriptors are listed (DOM order). No schema change. This line is added on top of the questionnaire wording from `fix-questionnaire-field-extraction` after that change lands. If the model still reorders, arrival order is preserved; no client-side reordering window is introduced.

## Risks / Trade-offs

- **Partial application on mid-stream failure changes prior all-or-nothing behavior** -> Explicitly specified; summary marks partial results and message; error before any write still leaves the form unchanged.
- **Long forms take at least N-1 seconds** -> Accepted for visible progressive filling; first fill is immediate and slow model streams are not slowed extra.
- **Some OpenAI-compatible proxies buffer or ignore streaming** -> Non-SSE fallback uses full JSON; user still gets all fills (applied at paced intervals) from one request.
- **SSE parsing edge cases** -> Streaming decoder handles arbitrary byte splits; tests cover partial lines, CRLF, multi-line `data:` and comment lines.
- **Incremental JSON parsing bugs could emit partial/invalid values** -> Parser only emits objects that parse as complete JSON; `FillPlanner`/`FieldValueValidator` remain the validation boundary before any write.
- **Page reacts to fills while later items wait** -> `checkSnapshot` runs immediately before each write; fields hidden/filled by page scripts are skipped with reasons. Newly revealed fields remain out of scope.
- **Port closed by navigation/tab close** -> Background abort handler stops the provider fetch; content simply loses the port and finalizes as disconnected.
- **Prompt instruction collides with in-flight questionnaire change** -> Land this change after `fix-questionnaire-field-extraction` archives; keep the ordering sentence additive.
- **Scrolling conflicts with user scroll or fixed headers** -> `block: 'center'` mitigates sticky headers; reduced-motion respected; no intrusive user-scroll detection in this scope.

## Migration Plan

No storage or permission migration. Ship streaming + port + paced queue together; rollback is reverting to the one-shot `generateFills` path (the background handler is retained) and non-streaming providers. Smoke verification should cover a real Gemini profile and an OpenAI-compatible profile, including a multi-field questionnaire-style page and a non-streaming compatible server.
