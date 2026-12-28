# form-filling Specification

## Purpose

Extracts eligible form controls from a user-selected page region, obtains values from the active model and source file, and applies validated values without submitting the form.

## Requirements

### Requirement: Enable Fill only when prerequisites are met

The popup SHALL enable Fill only when the active tab is idle, a stored source file is active, a configured model profile is active, and the tab has a valid selected region. Otherwise Fill SHALL remain disabled and the popup SHALL identify the missing prerequisite.

#### Scenario: All prerequisites are present

- **WHEN** the tab is idle, a source file and model profile are selected, and a region has been chosen
- **THEN** the popup enables the Fill button

#### Scenario: A prerequisite is missing

- **WHEN** any of the source file, model profile, or selected region is missing
- **THEN** the Fill button is disabled and the popup explains what is needed before filling

### Requirement: Collect eligible empty controls

The extension SHALL consider text-like inputs, textareas, single-selects, checkboxes, and radios inside the selected element. It MUST exclude password, file, hidden, button, submit, reset, and image inputs; disabled, readonly, or non-empty controls; contenteditable content; and controls with an already checked or selected state.

#### Scenario: Existing values are preserved

- **WHEN** the selected region contains a text input with an existing value and an empty text input
- **THEN** only the empty input is eligible for filling and the existing value is left unchanged

#### Scenario: Ineligible controls are skipped

- **WHEN** the selected region contains password, file, hidden, submit, disabled, and readonly controls
- **THEN** none of those controls are included in the fill request or modified

### Requirement: Exclude CSS-hidden controls but include scrolled-out controls

Controls hidden by CSS or document state MUST be excluded, including `[hidden]`, `display: none`, `visibility: hidden` or `collapse`, `opacity: 0`, zero-area geometry, `content-visibility: hidden`, and clipping by an ancestor with hidden overflow. A control that is only outside the viewport or requires scrolling SHALL remain eligible.

#### Scenario: Control hidden by an ancestor style

- **WHEN** an input is inside an ancestor with `display: none` or `visibility: hidden`
- **THEN** the input is not included in the fill request and is not filled

#### Scenario: Control with zero visual presentation

- **WHEN** an input has zero width or height, zero effective opacity, or is fully clipped by an ancestor with hidden overflow
- **THEN** the input is excluded from filling

#### Scenario: Control below the fold or inside a scrollable container

- **WHEN** an otherwise visible input must be scrolled into view before it appears in the viewport
- **THEN** the input remains eligible and is included in the fill request

### Requirement: Exclude controls occluded by other elements

An otherwise eligible control that is fully covered by one or more unrelated elements painted above it MUST be excluded. A partially covered control SHALL remain eligible when at least one visible sample point hits it. Occlusion SHALL be evaluated for controls intersecting the viewport; controls entirely outside the viewport SHALL remain eligible under CSS and geometry rules.

#### Scenario: Modal or overlay covers the control

- **WHEN** an input inside the viewport is completely covered by a modal, sticky header, or other unrelated element
- **THEN** the input is excluded from the fill request and is not filled

#### Scenario: Control is only partly covered

- **WHEN** an unrelated element covers part of an input but another part of the input remains directly visible
- **THEN** the input remains eligible for filling

### Requirement: Request structured fills from the active model

On Fill, the extension SHALL send the selected source content and descriptors of eligible controls (type, labels, constraints, and option values) to the active model profile and require a JSON mapping from field identifiers to values. A network error, timeout, HTTP error, or unparseable response SHALL produce an error and leave all controls unchanged.

#### Scenario: Model returns fill suggestions

- **WHEN** the active model endpoint returns a valid JSON response for the eligible fields
- **THEN** the extension proceeds to validate each suggestion against its control

#### Scenario: Model request fails

- **WHEN** the model endpoint is unreachable, times out, returns an error status, or returns a response that cannot be parsed
- **THEN** the popup shows an error and no control in the selected region is modified

### Requirement: Validate model suggestions before applying

Model suggestions MUST be validated before applying. The extension SHALL reject unknown field identifiers and values that violate a control's type or constraints, including invalid numbers or dates, oversized text, non-boolean checkbox values, and choices not present in a select or radio group. Valid suggestions SHALL still be applied when others are rejected.

#### Scenario: Unknown field suggestion is ignored

- **WHEN** the model response contains a field identifier that was not in the fill request along with valid suggestions for requested fields
- **THEN** the unknown identifier is ignored and the valid suggestions are applied

#### Scenario: Invalid control value is rejected

- **WHEN** the model returns an option value that does not exist for a select or radio group, or a non-boolean value for a checkbox
- **THEN** that suggestion is reported as rejected and the control is not modified

### Requirement: Apply validated values safely

Immediately before applying each validated value, the extension SHALL re-check that the target control is still connected, visible, and empty. It SHALL set values through DOM control properties, dispatch observable `input` and `change` events, skip controls that are no longer eligible, and MUST NOT submit forms or navigate.

#### Scenario: Page scripts observe applied values

- **WHEN** the extension fills a validated text input or select
- **THEN** the control's value changes and the page receives `input` and `change` events for that control

#### Scenario: Control becomes ineligible during the request

- **WHEN** a control becomes hidden, detached, or non-empty while the model request is in progress
- **THEN** the extension skips that control and reports it as skipped

#### Scenario: Filling never submits

- **WHEN** the extension fills controls inside a form that also has a submit button
- **THEN** no form is submitted, no button is clicked, and the page does not navigate as a result of the fill

### Requirement: Allow only one fill per tab

Only one fill may run per tab at a time. While a fill is in progress, the popup SHALL disable actions that start another fill or change region selection, and any duplicate Fill request for that tab SHALL be rejected. Actions SHALL be re-enabled when the fill succeeds or fails.

#### Scenario: Duplicate fill attempt

- **WHEN** a fill is in progress and another Fill request is sent for the same tab
- **THEN** the duplicate request is rejected, only one model request runs, and popup controls stay disabled until it finishes

#### Scenario: Fill failure releases the tab

- **WHEN** the in-progress fill fails with an error
- **THEN** the popup displays the error and re-enables actions such as selecting a region or retrying

### Requirement: Limit request data to the selected model endpoint

Fill requests MUST be sent only to the selected model endpoint and MUST contain only the selected source content, eligible field descriptors, and prompt instructions. They MUST NOT include full page HTML, cookies, existing field values, or data from unrelated tabs.

#### Scenario: Inspect the outgoing fill payload

- **WHEN** the extension sends a fill request
- **THEN** the request goes to the selected profile's endpoint and contains the active source content plus descriptors only for eligible fields, with no full page HTML, cookies, existing values, or unrelated-tab data

### Requirement: Report fill results

After a fill finishes, the extension SHALL show how many controls were filled and report skipped or rejected controls with reasons. The last result SHALL remain available for the tab when the popup is reopened, until a new fill starts or the page navigates.

#### Scenario: Display partial success

- **WHEN** a fill applies two controls, skips one hidden control, and rejects one invalid value
- **THEN** the popup reports the filled count and lists the skipped and rejected controls with their reasons

#### Scenario: Reopen the popup after filling

- **WHEN** the user closes and reopens the popup after a fill on the same page
- **THEN** the last fill summary is still visible until a new fill starts or the page navigates
