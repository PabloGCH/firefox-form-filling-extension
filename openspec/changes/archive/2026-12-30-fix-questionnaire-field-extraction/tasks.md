# Tasks

## 1. Nearby-label resolution

- [x] 1.1 Add the bounded proximity-label fallback to `FieldDescriptorFactory` after standard label associations and before placeholder fallback, ignoring hidden inputs, stopping on multi-control containers, and refusing to reassign labels whose `for` targets another existing element. Verify with `npm run typecheck` and targeted content tests.
- [x] 1.2 Add descriptor and extractor regression tests for the reported questionnaire markup (dangling `for`, missing textarea `id`/`name`, repeated placeholder), distinct per-question labels, multiline labels with options, hidden-input exclusion, multi-control ambiguity, and existing label-precedence/placeholder behavior. Verify with `npm test -- --run tests/content/field-descriptors.test.ts tests/content/field-extraction.test.ts`.

## 2. Questionnaire prompt guidance

- [x] 2.1 Update `PromptBuilder` instructions so each field label is treated as a question to answer from supported source evidence, including concise derivation and selecting enumerated options, while omitting unsupported fields and answering in the question language. Verify with `npm run typecheck` and `npm test -- --run tests/shared/prompt-parser.test.ts`.
- [x] 2.2 Extend prompt tests to cover questionnaire-style inference guidance, unsupported-field omission guidance, question-language instruction, preservation of untrusted-data framing, and inclusion of resolved question labels without hidden metadata. Verify with `npm test -- --run tests/shared/prompt-parser.test.ts`.

## 3. Integration verification

- [x] 3.1 Run `npm run typecheck`, `npm run lint`, `npm test -- --run`, `npm run build`, and `npx web-ext lint --source-dir dist`; verify all pass and source/test files stay within the 300-line limit.
- [x] 3.2 Verify in Firefox with a questionnaire-style page and a matching source file that extracted descriptors contain the real distinct question labels, Gemini fills supported answers (including a derived answer and an option choice), omits an unsupported field, and the outgoing payload contains no hidden-input values; record pass/fail evidence in `openspec/changes/fix-questionnaire-field-extraction/smoke-notes.md` and fix any issues found.

## Workflow follow-up

- Archive the change after implementation and Firefox verification are complete.
