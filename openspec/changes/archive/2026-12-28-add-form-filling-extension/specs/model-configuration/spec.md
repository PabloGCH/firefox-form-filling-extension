# Spec Delta

## Purpose

Lets users define, secure, and select model profiles so fill requests can run against Gemini or OpenAI-compatible local and remote endpoints.

## ADDED Requirements

### Requirement: Manage model profiles

The options page SHALL list configured model profiles and allow the user to add, edit, and delete them. Each profile SHALL include a unique display name, a provider of either `Gemini` or `OpenAI-compatible`, and a model identifier. Deleting the active profile SHALL leave the extension with no active model.

#### Scenario: Create a model profile

- **WHEN** the user saves a new profile with a unique display name, a valid provider, and a model identifier
- **THEN** the profile appears in the options list and in the popup model selector

#### Scenario: Edit a model profile

- **WHEN** the user changes a saved profile's display name, model identifier, endpoint, or credential and saves it
- **THEN** subsequent fill requests use the updated profile values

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
