# Spec Delta

## ADDED Requirements

### Requirement: Resolve nearby visible labels when standard associations are absent

When native labels, wrapping labels, matching `label[for]`, `aria-label`, and `aria-labelledby` yield no label, the extension SHALL use the visible `<label>` text from the nearest bounded container that holds the control and exactly one labelable control, ignoring hidden inputs. Placeholders SHALL remain placeholder metadata and MUST NOT replace a nearby visible label. Ambiguous containers MUST NOT receive a guessed label.

#### Scenario: Dangling `for` attribute and control without id or name

- **WHEN** a textarea has no `id` or `name` and its visible `<label for="...">` targets an ID that does not exist
- **THEN** the descriptor uses the nearby visible label text as its label

#### Scenario: Repeated generic placeholder across question wrappers

- **WHEN** several controls share the placeholder `"Ingresa tu respuesta..."` and each control lives in its own wrapper with its own visible question label
- **THEN** each descriptor has its distinct question label and still carries the placeholder as placeholder metadata

#### Scenario: Container holds multiple controls

- **WHEN** the nearest container holds more than one labelable control and the field has no standard label association
- **THEN** the extension does not guess a label from that container and keeps the existing fallback behavior

#### Scenario: Standard label associations take precedence

- **WHEN** a control has a wrapping label, a matching `label[for]`, an `aria-label`, or an `aria-labelledby` target
- **THEN** that label is used instead of any nearby-label fallback

#### Scenario: Hidden inputs do not block nearby label resolution

- **WHEN** a question wrapper contains one visible textarea plus hidden inputs and a visible question label
- **THEN** the label is resolved from that wrapper and hidden input values are never included in descriptors

#### Scenario: Multiline question label keeps its complete text

- **WHEN** a question label contains line breaks and numbered answer options
- **THEN** the descriptor label preserves the complete question text after whitespace normalization

### Requirement: Prompt the model to answer question-style fields from source evidence

The fill request SHALL present each field's resolved label as the question to answer and SHALL instruct the model to answer supported question-style fields from the active source content, including concise derivations and selecting among enumerated options, while omitting fields the source does not support rather than inventing values. The request SHALL keep the existing JSON fills contract.

#### Scenario: Source supports derived or enumerated answers

- **WHEN** eligible fields ask questions and the active source contains evidence that supports an answer, such as dates from which experience can be derived or options listed in the question
- **THEN** the model request instructs the model to answer those questions from the source evidence and not only copy verbatim facts

#### Scenario: Source lacks support for some fields

- **WHEN** the source contains no information for a question-style field such as an expected salary
- **THEN** the model request instructs the model to omit that field rather than invent a value, and omitting it leaves the control unfinished

#### Scenario: Question labels are sent to the model

- **WHEN** the extension sends eligible field descriptors to the model
- **THEN** the request includes each descriptor's resolved question label and does not substitute a repeated generic placeholder for it
