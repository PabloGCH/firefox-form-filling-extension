# Spec Delta

## Purpose

Lets users store local source documents in the extension and choose which stored document supplies information for form filling.

## ADDED Requirements

### Requirement: Upload a supported source file

The popup SHALL provide an Upload File control that accepts UTF-8-encoded TXT, Markdown (`.md`), CSV, and JSON files up to 1 MiB. On success, the extension SHALL store the decoded content and metadata (identifier, file name, size, upload time), add the file to the selector, and make it the active source.

#### Scenario: Upload a valid source file

- **WHEN** the user chooses a supported UTF-8 file no larger than 1 MiB from the Upload File control
- **THEN** the extension stores the file locally, adds it to the file selector, and marks it as the active source

#### Scenario: Reject an unsupported or oversized upload

- **WHEN** the user chooses a file with an unsupported extension or a size greater than 1 MiB
- **THEN** the extension displays a validation error and leaves stored files and the active source unchanged

#### Scenario: Reject a file that is not valid UTF-8

- **WHEN** the user chooses a supported file type whose bytes cannot be decoded as UTF-8 text
- **THEN** the extension displays a validation error and does not store the file

### Requirement: Persist and select stored source files

The popup SHALL provide a source-file selector listing stored files by name, and the active file SHALL remain selected across popup reopen and browser restart. When no files are stored, the selector SHALL be disabled and SHALL indicate that a file must be uploaded first.

#### Scenario: Select a stored file

- **WHEN** the user selects a different stored file in the popup selector
- **THEN** the extension marks that file as the active source and uses it for subsequent fill requests

#### Scenario: Restore the active source

- **WHEN** the popup is reopened or the browser is restarted with a previously selected file still stored
- **THEN** the selector shows the stored files and the previously active file is still selected

#### Scenario: No source files are available

- **WHEN** the popup opens and no source files are stored
- **THEN** the Upload File control remains available, the selector is disabled, and an empty-state message asks the user to upload a file

### Requirement: Keep source content outside page contexts

Uploaded source content MUST remain in extension-controlled storage and MUST NOT be exposed to web page scripts or injected into the page DOM. The content SHALL be sent over the network only to the model endpoint selected for a user-initiated fill.

#### Scenario: Uploading does not contact a model

- **WHEN** the user uploads or selects a source file
- **THEN** the extension makes no network request containing the file content and the active page cannot read the content

#### Scenario: Content is read only for filling

- **WHEN** the user starts a fill request
- **THEN** the extension reads the active source content in the extension context and sends it only to the endpoint for the selected model profile
