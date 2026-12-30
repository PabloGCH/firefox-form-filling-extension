# Proposal

## Why

Some forms associate question text with controls only through nearby markup, not through `label[for]`, control `id`/`name`, or ARIA attributes. On the reported questionnaire, every textarea lacks an `id` and `name`, while its visible `<label for="answers.0.answer">` points at a non-existent ID; label extraction therefore falls back to the repeated placeholder `"Ingresa tu respuesta..."`. All fields become indistinguishable descriptors, so the model cannot map any source facts and returns `{"fills":[]}`.

Even once labels are correct, questionnaire-style fields often ask the model to answer questions from source evidence (for example, deriving years of experience from dates or choosing among listed profile options), not merely copy verbatim facts. The current prompt's omission-focused wording and placeholder fallback make this class of form fail silently with no fills.

## What Changes

- Resolve a control's label from a nearby visible `<label>` when standard label associations are missing, using a bounded container that contains exactly one labelable control and ignoring hidden inputs.
- Keep placeholders as descriptor metadata instead of letting a generic repeated placeholder replace a nearby visible question label.
- Keep existing label precedence (native labels, wrapping labels, matching `label[for]`, `aria-label`, `aria-labelledby`) unchanged.
- Improve fill prompting for questionnaire-style forms so the model answers field questions from supported source evidence, including concise inference and option selection, while omitting genuinely unsupported questions.
- Add regression tests for the reported markup, proximity-label scoping, placeholder behavior, multiline question labels, hidden-input exclusion, and questionnaire prompt guidance.
- Out of scope: scraping hidden form metadata for labels, detecting requiredness from free-text UI hints such as `"Campo obligatorio"`, changing fill validation/writing, and changing UI layout or result messages.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `form-filling`: Requires robust label resolution for controls without standard label associations, distinct descriptive descriptors for question fields, and model prompting that supports answering questionnaire-style fields from source evidence without inventing unsupported values.

## Impact

- `src/content/FieldDescriptorFactory.ts` label resolution and related content tests.
- `src/shared/PromptBuilder.ts` instructions for mapping and answering question-style fields, with prompt/parser tests.
- Documentation/smoke guidance for verifying questionnaire-style pages; no new permissions, storage, message protocol, or dependencies.
