# model-configuration Specification

## Purpose

Lets users define, secure, and select model profiles so fill requests can run against Gemini or OpenAI-compatible local and remote endpoints.

## Requirements

### Requirement: Manage model profiles

The options page SHALL list configured model profiles and keep the profile editor permanently visible for adding and editing profiles. Each profile SHALL include a unique display name, a provider of either `Gemini` or `OpenAI-compatible`, and a model identifier. Saving or resetting the editor SHALL clear its fields and return it to the add-profile state while keeping it visible. Deleting the active profile SHALL leave the extension with no active model.

#### Scenario: Create a model profile

- **WHEN** the user fills the visible profile editor with a unique display name, a valid provider, and a model identifier and saves it
- **THEN** the profile appears in the options list and in the popup model selector, and the editor returns to an empty add-profile state while remaining visible

#### Scenario: Edit a model profile

- **WHEN** the user edits a saved profile in the options editor and saves it
- **THEN** subsequent fill requests use the updated profile values and the editor returns to an empty add-profile state

#### Scenario: Reset the profile editor

- **WHEN** the user clicks the Reset control in the profile editor
- **THEN** the editor fields are cleared, the editor returns to the add-profile state without saving, and the editor remains visible

#### Scenario: Reject a duplicate display name

- **WHEN** the user attempts to save a profile whose display name matches another saved profile
- **THEN** the options page shows a validation error and does not save the duplicate

#### Scenario: Delete the active profile

- **WHEN** the user deletes the profile currently selected in the popup
- **THEN** the profile is removed and the popup has no active model until the user selects another profile

### Requirement: Validate provider endpoints and credentials

A Gemini profile MUST have a non-empty API key. An OpenAI-compatible profile MUST have an absolute HTTP or HTTPS base URL and MAY have an API key. Plain HTTP SHALL be accepted only for loopback hosts (`localhost`, `127.0.0.1`, `::1`); other endpoints MUST use HTTPS. Invalid profiles SHALL be rejected with field-level errors.

#### Scenario: Save a Gemini profile without a key

- **WHEN** the user attempts to save a Gemini profile with an empty API key
- **THEN** the options page reports that an API key is required and does not save the profile

#### Scenario: Save a local OpenAI-compatible profile

- **WHEN** the user saves an OpenAI-compatible profile with a loopback HTTP base URL and no API key
- **THEN** the profile is accepted and available for selection

#### Scenario: Reject an insecure remote endpoint

- **WHEN** the user enters a non-loopback base URL using plain HTTP or a non-HTTP scheme
- **THEN** the options page reports the endpoint error and does not save the invalid value

### Requirement: Protect model credentials

API keys MUST be stored only in extension-local storage, MUST NOT be written to page-accessible content or logs, and MUST NOT be sent to content scripts. Requests that use a key SHALL be made from the extension background context, and the key SHALL be masked after it is saved.

#### Scenario: Inspect the options page after saving a key

- **WHEN** the user has saved a Gemini API key and reopens the options page
- **THEN** the key field is masked and the saved key value is not present in the page DOM

#### Scenario: Page cannot access credentials

- **WHEN** a page containing the extension's content script inspects extension messages and DOM state
- **THEN** no API key is present in those messages or DOM nodes

### Requirement: Select the active model in the popup

The popup SHALL provide a model selector listing saved profiles by display name, and the active profile SHALL persist across popup reopen and browser restart. When no profiles exist or none is selected, the selector SHALL prevent filling and offer a path to the options page.

#### Scenario: Select a model in the popup

- **WHEN** the user chooses a saved profile from the popup model selector
- **THEN** the extension persists that profile as active and uses it for subsequent fill requests

#### Scenario: Restore the selected model

- **WHEN** the popup is reopened or the browser restarts after a profile was selected
- **THEN** the selector shows the saved profiles with the previously active profile selected

#### Scenario: No configured models

- **WHEN** the popup opens with no saved model profiles
- **THEN** the model selector is disabled, an empty-state message links to the options page, and filling is unavailable

### Requirement: Import model profiles from a JSON file

The settings page SHALL provide a JSON import control that accepts a UTF-8 `.json` file up to 1 MiB containing an object with a `models` array and an optional `activeModel` name. Each model entry SHALL provide a unique display `name`, a `provider` (`openai`, `openai-compatible`, or `gemini`), a `model` identifier, and, for OpenAI-compatible entries, a `baseUrl`; entries MAY include an `apiKey`.

#### Scenario: Import a valid profile file

- **WHEN** the user imports a valid JSON file containing an OpenAI-compatible model with provider `openai`, a base URL, a model identifier, and an API key
- **THEN** the profile is stored as an OpenAI-compatible profile, appears in the options list and popup selector, and its API key is stored without being rendered

#### Scenario: Reject an invalid import file

- **WHEN** the user chooses a file that is not a supported `.json` file, is larger than 1 MiB, is not valid UTF-8, or is not valid JSON matching the import structure
- **THEN** the options page displays an error and leaves stored profiles unchanged

### Requirement: Replace matching profiles during import

Importing SHALL replace existing profiles whose display name matches an imported model name case-insensitively, create profiles for unmatched imported names, and leave existing profiles not named in the file unchanged. The imported entry SHALL fully replace the matching profile, including clearing a previously stored API key when the entry omits or leaves blank `apiKey`.

#### Scenario: Replace an existing profile by name

- **WHEN** the user imports a profile whose name matches a saved profile case-insensitively with changed model, endpoint, or credential values
- **THEN** the existing profile's values are replaced by the imported values and no duplicate profile is created

#### Scenario: Preserve unrelated profiles

- **WHEN** the user imports a file that does not mention some saved profiles
- **THEN** those unrelated saved profiles remain available unchanged

### Requirement: Validate JSON profile imports atomically

The extension SHALL validate the entire import before changing any stored profiles or active settings. Missing or malformed fields, duplicate names within the file, unsupported providers, invalid or insecure base URLs, missing required Gemini API keys, or an `activeModel` that does not match an imported profile SHALL reject the import with an error and leave stored profiles and settings unchanged.

#### Scenario: Reject a file with an invalid model entry

- **WHEN** an imported file contains any entry with a missing field, duplicate name, unsupported provider, invalid base URL, or missing Gemini key
- **THEN** the import fails, an actionable error is shown, and no profile from that file is saved

#### Scenario: Reject an unknown active model

- **WHEN** an imported file specifies `activeModel` with a name that matches no profile in the file
- **THEN** the import fails and stored profiles and settings are unchanged

### Requirement: Activate the imported active model

When the import file includes `activeModel`, the extension SHALL select the imported profile with that name as the active model. When `activeModel` is absent, the extension SHALL leave the current active model selection unchanged.

#### Scenario: Activate the imported active model

- **WHEN** the user imports a valid file with `activeModel` naming one of its profiles
- **THEN** that profile becomes the active model in the options page and popup

#### Scenario: Preserve the active model when not specified

- **WHEN** the user imports a valid file that omits `activeModel`
- **THEN** the current active model selection remains unchanged

### Requirement: Protect credentials during profile import

API keys read from an imported JSON file MUST be stored only in extension-local secret storage, MUST NOT be rendered in the settings page DOM, MUST NOT be included in error messages or logs, and MUST NOT be returned in sanitized bootstrap or profile responses.

#### Scenario: Imported keys are not exposed

- **WHEN** a profile file containing an API key is imported or rejected with an error
- **THEN** the key does not appear in the options DOM, status messages, logs, or sanitized profile responses
