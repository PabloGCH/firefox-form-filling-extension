# source-files Specification

## Purpose

Lets users store local source documents in the extension and choose which stored document supplies information for form filling.

## Requirements

### Requirement: Upload a supported source file

The settings page SHALL provide an Upload source file control that accepts UTF-8-encoded TXT, Markdown (`.md`), CSV, and JSON files up to 1 MiB. On success, the extension SHALL store the decoded content and metadata (identifier, file name, size, upload time), add the file to the popup source selector, and make it the active source.

#### Scenario: Upload a valid source file

- **WHEN** the user chooses a supported UTF-8 file no larger than 1 MiB from the Upload source file control in Settings
- **THEN** the extension stores the file locally, adds it to the popup source selector, and marks it as the active source

#### Scenario: Reject an unsupported or oversized upload

- **WHEN** the user chooses a file with an unsupported extension or a size greater than 1 MiB
- **THEN** the extension displays a validation error and leaves stored files and the active source unchanged

#### Scenario: Reject a file that is not valid UTF-8

- **WHEN** the user chooses a supported file type whose bytes cannot be decoded as UTF-8 text
- **THEN** the extension displays a validation error and does not store the file

### Requirement: Persist and select stored source files

The popup SHALL provide only a source-file selector listing stored files by name and a link to Settings; it SHALL NOT provide a source-file upload control. Stored files and the active selection SHALL persist across popup reopen within the current browser session and SHALL be cleared when Firefox restarts or the extension reloads or is updated. When no files are stored, the selector SHALL be disabled and indicate that a file must be uploaded in Settings.

#### Scenario: Select a stored file

- **WHEN** the user selects a different stored file in the popup selector
- **THEN** the extension marks that file as the active source and uses it for subsequent fill requests

#### Scenario: Restore stored files across popup reopen

- **WHEN** the popup is reopened during the same browser session after files were uploaded in Settings
- **THEN** the selector shows the stored files and the previously active file remains selected

#### Scenario: Restore after browser restart

- **WHEN** Firefox restarts or the extension reloads after source files were uploaded
- **THEN** no stored source files remain and the selector is disabled with the empty-state message

#### Scenario: No source files are available

- **WHEN** the popup opens and no source files are stored
- **THEN** the selector is disabled and an empty-state message directs the user to upload a file in Settings

### Requirement: Keep source content outside page contexts

Uploaded source content MUST remain in extension-controlled storage and MUST NOT be exposed to web page scripts or injected into the page DOM. The content SHALL be sent over the network only to the model endpoint selected for a user-initiated fill.

#### Scenario: Uploading does not contact a model

- **WHEN** the user uploads or selects a source file
- **THEN** the extension makes no network request containing the file content and the active page cannot read the content

#### Scenario: Content is read only for filling

- **WHEN** the user starts a fill request
- **THEN** the extension reads the active source content in the extension context and sends it only to the endpoint for the selected model profile

### Requirement: Remove stored source files in settings

The settings page SHALL list stored source files and provide a Delete action for each file. Deleting a file SHALL remove both its metadata and decoded content. Deleting the active source SHALL clear the active source selection, while deleting a non-active source SHALL leave the active source unchanged.

#### Scenario: Delete a non-active source file

- **WHEN** the user deletes a stored source file that is not currently active
- **THEN** that file is removed from Settings and the popup selector while the active source remains selected

#### Scenario: Delete the active source file

- **WHEN** the user deletes the active source file
- **THEN** that file is removed and the extension has no active source until another stored file is selected

### Requirement: Store source files only for the browser session

Source file metadata and decoded content MUST be kept in session-scoped extension storage that is cleared on browser restart and extension reload, MUST NOT be written to persistent profile storage, and MUST NOT be exposed to web pages or content scripts.

#### Scenario: Session storage survives popup lifecycle

- **WHEN** a source file is uploaded in Settings and the popup is closed and reopened while the browser stays open
- **THEN** the file remains available to the popup selector and fill flow

#### Scenario: Session storage is cleared on browser restart

- **WHEN** the browser closes and restarts or the extension reloads
- **THEN** previously uploaded source files are no longer available

#### Scenario: Page contexts cannot read source content

- **WHEN** the active page inspects page-accessible storage and DOM state
- **THEN** the uploaded source content is not present in page storage or DOM nodes
