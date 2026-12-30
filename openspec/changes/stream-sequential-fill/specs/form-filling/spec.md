# Spec Delta

## MODIFIED Requirements

### Requirement: Request structured fills from the active model

On Fill, from the popup or the in-page action bar, the extension SHALL send the selected source content and eligible control descriptors (type, labels, constraints, option values) to the active model profile in a single request and obtain a JSON stream of field identifier to value suggestions. Completed suggestions SHALL be consumed incrementally before the response ends. Non-streaming JSON responses SHALL be supported, and no additional per-field requests SHALL be made.

#### Scenario: Model returns fill suggestions

- **WHEN** the active model endpoint streams a valid JSON fill response for the eligible fields
- **THEN** the extension validates and starts applying each completed suggestion before the response stream ends

#### Scenario: Non-streaming endpoint returns JSON

- **WHEN** the active model endpoint returns a complete non-streaming JSON fill response
- **THEN** the extension processes the suggestions through the same validation and sequential application flow

#### Scenario: Model request fails

- **WHEN** the model endpoint is unreachable, times out, returns an error status, or returns a response that cannot be parsed before any value has been applied
- **THEN** the in-page action bar or popup shows an error and no control in the selected region is modified

#### Scenario: Single request per fill

- **WHEN** a fill contains multiple eligible fields and the endpoint streams responses
- **THEN** the extension sends exactly one model HTTP request for the fill and derives all suggestions from its response

### Requirement: Validate model suggestions before applying

Model suggestions MUST be validated before applying. The extension SHALL reject unknown field identifiers, subsequent duplicate suggestions for an already suggested field, and values that violate a control's type or constraints, including invalid numbers or dates, oversized text, non-boolean checkbox values, and choices not present in a select or radio group. Valid suggestions SHALL still be applied when others are rejected.

#### Scenario: Unknown field suggestion is ignored

- **WHEN** the model response contains a field identifier that was not in the fill request along with valid suggestions for requested fields
- **THEN** the unknown identifier is ignored and the valid suggestions are applied

#### Scenario: Invalid control value is rejected

- **WHEN** the model returns an option value that does not exist for a select or radio group, or a non-boolean value for a checkbox
- **THEN** that suggestion is reported as rejected and the control is not modified

#### Scenario: Duplicate field suggestion uses the first value

- **WHEN** the model response contains two suggestions for the same field identifier
- **THEN** the first suggestion is validated and applied and the later suggestion is rejected as a duplicate

## ADDED Requirements

### Requirement: Apply validated fills sequentially with a one-second minimum interval

The extension SHALL apply validated values one at a time instead of in a single burst. The first applied value SHALL be written as soon as it is validated; each later applied value SHALL be written no sooner than 1 second after the previous applied value was written. A later value that is already queued when the interval elapses, or that becomes available after it has elapsed, SHALL be written immediately.

#### Scenario: Suggestions arrive faster than the interval

- **WHEN** several validated suggestions are available at once
- **THEN** the first control is filled immediately and each subsequent control is filled at least 1 second after the previous fill

#### Scenario: Suggestions arrive slower than the interval

- **WHEN** the next validated suggestion arrives more than 1 second after the previous control was filled
- **THEN** that control is filled immediately when its suggestion becomes available

### Requirement: Scroll each filled control into view

The extension SHALL scroll the page so the control corresponding to each applied fill is visible in the viewport. For a radio group, the selected radio SHALL be brought into view. Scrolling SHALL NOT submit, navigate, or focus-trigger form submission.

#### Scenario: Filled control is below the fold

- **WHEN** a validated value is applied to a control outside the current viewport
- **THEN** the page scrolls that control into view

#### Scenario: Radio group is filled

- **WHEN** a validated value selects a radio in a radio group
- **THEN** the page scrolls the selected radio into view

### Requirement: Keep applied fills when the model stream fails partway

If the model stream fails, times out, or produces unparseable output after one or more values have already been applied, the extension SHALL keep those applied values and finish by reporting the filled controls together with the failure message. Values not yet applied SHALL NOT be written.

#### Scenario: Network failure after some fills

- **WHEN** the stream drops after two controls have been filled while more suggestions are pending
- **THEN** the two controls keep their filled values, remaining controls stay unchanged, and the fill summary reports the filled controls and the stream failure

#### Scenario: Malformed trailing output after some fills

- **WHEN** the stream yields valid suggestions that are applied and then produces malformed JSON
- **THEN** the applied controls keep their values and the fill summary reports them along with a parse error

### Requirement: Finish the fill after the paced queue drains

A fill SHALL remain in the filling state until the model stream has ended and every validated queued suggestion has been applied, skipped, or rejected. Only then SHALL the final result summary be published to the popup and in-page action bar.

#### Scenario: Stream ends before queued fills finish

- **WHEN** the model response completes while multiple validated suggestions are still waiting for their pacing interval
- **THEN** the fill stays in progress, applies the remaining queued values with the required interval, and publishes the complete summary only after the last value is applied
