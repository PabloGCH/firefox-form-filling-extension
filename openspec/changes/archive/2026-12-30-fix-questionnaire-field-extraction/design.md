# Design

## Context

See `proposal.md` for the motivating questionnaire markup. Current relevant behavior:

- `FieldDescriptorFactory.resolveLabel()` tries labels associated through native `labels`, ancestor `<label>`, matching `label[for]` when the control has an `id`, `aria-label`, `aria-labelledby`, then `placeholder`, then `name`/`id`/empty.
- On the reported form, each textarea has no `id` or `name`, the visible `<label for="answers.N.answer">` targets a missing ID, and the only fallback is the repeated placeholder `"Ingresa tu respuesta..."`. All descriptors become identical, so the model has no question text to answer.
- `PromptBuilder` tells the model to map facts from a source document and omit fields not clearly supported. It is optimized for copying facts, not for answering questionnaire prompts with supported inference.
- Hidden inputs beside each question carry `question_text`/`question_id` metadata. They are already excluded from extraction and must remain excluded.

## Goals / Non-Goals

**Goals:**

- Resolve meaningful question labels from nearby markup without confusing labels between controls.
- Keep placeholder metadata intact without allowing a repeated placeholder to hide an adjacent visible question label.
- Make the fill request ask the model to answer supported question-style fields from source evidence while still omitting unsupported fields.
- Keep descriptor/prompt contracts, validation, and existing label precedence stable.

**Non-Goals:**

- Reading values from hidden inputs to infer labels or fields.
- Detecting requiredness from free-text hints such as `"Campo obligatorio"`.
- Modifying visibility/occlusion eligibility, validation, writing, UI, storage, or message protocols.
- Changing provider request formats or `responseSchema`.

## Decisions

### 1. Bounded proximity label fallback in descriptor extraction

Insert a proximity fallback between standard explicit label associations and the existing placeholder fallback:

1. Existing standard associations (`labels`, wrapping `<label>`, matching `label[for]`, `aria-label`, `aria-labelledby`) remain first.
2. If none yield text, walk up ancestors from the control. At each ancestor, count non-hidden labelable controls (`input:not([type=hidden])`, `select`, `textarea`) inside it while ignoring hidden inputs and non-form UI.
3. The first ancestor that contains a non-empty `<label>` and exactly one such control supplies the label text. A `<label>` whose `for` resolves to a different existing element is not reassigned.
4. If an ancestor contains multiple labelable controls before a suitable label is found, stop and do not guess a label; keep the existing fallback chain.
5. If no proximity label exists, preserve current behavior: placeholder as label fallback, then `name`/`id`/empty.

The fallback uses `<label>` element text (normalized like existing labels), not arbitrary container text, so adjacent error/helper text such as `"Campo obligatorio"` is not picked up. It does not read hidden input values. Placeholder continues to be emitted as descriptor `placeholder` metadata.

Alternatives considered:

- Reading `answers.N.question_text` hidden input values: rejected as framework-specific and in tension with the rule not to send existing form values/metadata.
- Matching label `for` prefixes to nearby control names: rejected as brittle and still fails when controls have no `name`.
- Using the wrapper's entire text content: rejected because it captures helper/error text and may include neighboring questions.

### 2. Questionnaire-aware prompt instructions

Keep the existing JSON contract, untrusted-data framing, and source/descriptor payload format. Adjust the system instructions to:

- Treat each field `label` as the question to answer from the source document, not merely a string to copy.
- Require filling every question the source supports, including concise yes/no answers, values derived from source facts (for example experience computed from dates), and selecting among options listed in the question when the source supports one.
- Explicitly allow omitting fields the source does not support (for example an unstated salary expectation) instead of inventing values.
- Request answers in the language of the question/field label unless the source clearly dictates otherwise.

No schema or provider-specific behavior changes. Existing response parsing and validation remain the safety boundary.

## Risks / Trade-offs

- **Proximity could pick the wrong label in complex layouts** → require an ancestor with exactly one non-hidden labelable control, stop on ambiguity, and never override standard associations or labels whose `for` points at another existing element.
- **Nested wrappers with decorative labels** → only take non-empty `<label>` element text; wrapper search is nearest-first and bounded by the first multi-control ancestor.
- **Prompt inference could encourage over-answering unsupported fields** → keep explicit omission instruction for unsupported facts and rely on existing validation for format/constraints.
- **Language mismatch between a source CV and Spanish questions** → instruct the model to answer in the question's language while preserving exact source facts.
- **Framework-specific markup may still lack any recognizable label** → out of scope to scrape hidden metadata; controls with no label keep existing fallback behavior.

## Migration Plan

Additive label fallback and prompt wording only; no permissions, storage, messaging, or provider migration. Rollback is a normal revert of descriptor and prompt changes plus their tests.
