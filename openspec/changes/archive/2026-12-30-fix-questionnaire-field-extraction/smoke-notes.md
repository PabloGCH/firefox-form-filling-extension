# Firefox Smoke Notes — fix-questionnaire-field-extraction

- Date: 2026-12-30
- Build: `npm run build` output in `dist/`
- Firefox: Mozilla Firefox 162.0.2 (headless temporary add-on loaded via `web-ext run`)
- web-ext: 10.10.0
- Fixture: temporary local questionnaire page (`http://127.0.0.1:8799/questionnaire.html`) reproducing the reported markup: labels with dangling `for="answers.N.answer"`, textareas without `id`/`name`, repeated placeholder `"Ingresa tu respuesta..."`, nested hidden `question_text`/`question_id` inputs, a multiline option question, and an unsupported salary question
- Source: temporary CV source file with React/Angular and Java/Spring date ranges and no salary expectation
- Model: Gemini via OpenAI-compatible endpoint (`gemini-3.5-flash-lite`) behind a temporary local recording proxy; `gemini-3.5-flash` initially returned HTTP 503 high demand, so the smoke was retried with the lite model
- Automation note: a temporary `host_permissions` entry for `http://127.0.0.1/*` was added only to the built `dist/manifest.json` so the headless Marionette smoke could inject `content.js` without a toolbar click; `src/manifest.json` was untouched and `npm run build` restored `dist/` afterward

## Result

**PASS** — question labels resolve distinctly, Gemini fills supported questionnaire answers, omits the unsupported field, and hidden metadata stays out of the payload.

## Checks

| Check | Result |
| --- | --- |
| Reported dangling-label/no-id textareas extract distinct question labels | PASS — model request descriptors contained the four real Spanish question labels, including the multiline profile question |
| Generic placeholder stays separate from question labels | PASS — each descriptor had its distinct `label` and retained `"placeholder":"Ingresa tu respuesta..."` |
| Hidden input values are excluded from descriptors and model payload | PASS — request contained none of `hidden-question-text-0` or the `question_id` values |
| Gemini fills a supported yes/no question | PASS — `f1` filled with Spanish React/Angular experience answer |
| Gemini derives an answer from source dates | PASS — `f2` filled with `"3 años (desde enero de 2018 hasta enero de 2021)"` |
| Gemini selects an enumerated option | PASS — `f3` filled with `"3) Full Stack equilibrado"` |
| Gemini omits an unsupported question | PASS — salary question `f4` was omitted and its textarea stayed empty |
| Fill summary reports success | PASS — final state `status: "success"`, 3 filled, 0 skipped, 0 rejected |
| Outgoing payload contains no hidden-input metadata | PASS — recorded proxy request contained only prompt instructions, source content, and descriptors |

Evidence excerpts:

- Extracted labels in request: `1. Tenes experiencia profesional con React y/o Angular?`, `2. Cuantos años de experiencia tenes desarrollando en Java?`, `3. Cuál es tu perfil principal? 1) Backend (Java/Spring) 2) Frontend (React/Angular) 3) Full Stack equilibrado`, `4. Cual es tu remuneración BRUTA pretendida?`
- Gemini response fills: `f1` React/Angular experience, `f2` 3 years Java, `f3` option 3; no `f4`.
- Applied textarea values after fill: `["Sí, tengo experiencia profesional como Desarrolladora Frontend con React y Angular desde febrero de 2021 hasta enero de 2025.", "3 años (desde enero de 2018 hasta enero de 2021)", "3) Full Stack equilibrado", ""]`.
- Hidden inputs still held their original metadata values in the page but never appeared in the outgoing request.
