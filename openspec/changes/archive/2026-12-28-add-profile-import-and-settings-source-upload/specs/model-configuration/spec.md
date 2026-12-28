# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
