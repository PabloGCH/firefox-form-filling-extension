# Spec Delta

## MODIFIED Requirements

### Requirement: Enable Fill only when prerequisites are met

The popup and the in-page action bar SHALL enable Fill only when the active tab is idle, a stored source file is active, a configured model profile is active, and the tab has a valid selected region. Otherwise Fill SHALL remain disabled and the available interface SHALL identify the missing prerequisite.

#### Scenario: All prerequisites are present

- **WHEN** the tab is idle, a source file and model profile are selected, and a region has been chosen
- **THEN** the popup and the in-page action bar enable their Fill controls

#### Scenario: A prerequisite is missing

- **WHEN** any of the source file, model profile, or selected region is missing
- **THEN** Fill is disabled and the popup or in-page action bar explains what is needed before filling

### Requirement: Request structured fills from the active model

On Fill, whether initiated from the popup or the in-page action bar, the extension SHALL send the selected source content and descriptors of eligible controls (type, labels, constraints, and option values) to the active model profile and require a JSON mapping from field identifiers to values. A network error, timeout, HTTP error, or unparseable response SHALL produce an error shown in the available fill UI and leave all controls unchanged.

#### Scenario: Model returns fill suggestions

- **WHEN** the active model endpoint returns a valid JSON response for the eligible fields
- **THEN** the extension proceeds to validate each suggestion against its control

#### Scenario: Model request fails

- **WHEN** the model endpoint is unreachable, times out, returns an error status, or returns a response that cannot be parsed
- **THEN** the in-page action bar or popup shows an error and no control in the selected region is modified

### Requirement: Allow only one fill per tab

Only one fill may run per tab at a time. While a fill is in progress, the popup and in-page action bar SHALL disable actions that start another fill or change region selection, and any duplicate Fill request for that tab SHALL be rejected. Actions SHALL be re-enabled when the fill succeeds or fails.

#### Scenario: Duplicate fill attempt

- **WHEN** a fill is in progress and another Fill request is sent for the same tab
- **THEN** the duplicate request is rejected, only one model request runs, and popup and in-page actions stay disabled until it finishes

#### Scenario: Fill failure releases the tab

- **WHEN** the in-progress fill fails with an error
- **THEN** the available UI displays the error and re-enables actions such as selecting a region or retrying

### Requirement: Report fill results

After a fill finishes, the extension SHALL show how many controls were filled and report skipped or rejected controls with reasons in the in-page action bar when it is available and in the popup. The last result SHALL remain available for the tab after the action bar is dismissed and when the popup is reopened, until a new fill starts or the page navigates.

#### Scenario: Display partial success

- **WHEN** a fill applies two controls, skips one hidden control, and rejects one invalid value
- **THEN** the available in-page action bar and popup report the filled count and list the skipped and rejected controls with their reasons

#### Scenario: Reopen the popup after filling

- **WHEN** the user closes and reopens the popup after a fill on the same page
- **THEN** the last fill summary is still visible until a new fill starts or the page navigates

## ADDED Requirements

### Requirement: Initiate Fill from the in-page action bar

Selecting Fill in the in-page action bar SHALL start the same fill flow without requiring the browser-action popup to be open. The bar SHALL show a filling state while the request runs and the resulting summary or error when it finishes, and the popup SHALL reflect the same content state when opened.

#### Scenario: Fill without reopening the popup

- **WHEN** the user selects a region and activates Fill in the in-page action bar
- **THEN** the extension starts filling, shows a filling state, updates the eligible fields, and displays the result summary in the action bar without requiring the popup to be opened

#### Scenario: Popup observes an in-page fill

- **WHEN** the user opens the popup while an in-page fill is running or after it finishes
- **THEN** the popup shows the current filling state or the same last fill summary stored by the content script
