export function loadPopupDom(): void {
  document.body.innerHTML = `
    <main class="popup">
      <header class="popup-header">
        <h1>Form Filler</h1>
        <a href="#" id="options-link" class="link-button">Settings</a>
      </header>
      <p id="status" class="status" role="status" aria-live="polite"></p>
      <fieldset id="controls" class="controls">
        <div class="field">
          <label for="source-select">Source file</label>
          <select id="source-select"></select>
          <p id="source-empty" class="hint" hidden>Upload a source file in Settings.</p>
        </div>
        <div class="field">
          <label for="model-select">Model</label>
          <select id="model-select"></select>
          <p id="model-empty" class="hint" hidden>
            <span id="model-empty-text">No models configured.</span>
            <a href="#" id="model-options-link">Open settings</a>.
          </p>
        </div>
        <div class="actions">
          <button id="select-region" type="button">Select region</button>
          <button id="fill" type="button" class="primary">Fill</button>
        </div>
        <p id="prerequisite" class="hint" hidden></p>
      </fieldset>
      <section id="result" class="result" aria-live="polite" hidden>
        <h2 id="result-title">Fill result</h2>
        <p id="result-filled"></p>
        <p id="result-message" class="hint" hidden></p>
        <ul id="result-skipped" class="issues"></ul>
        <ul id="result-rejected" class="issues"></ul>
      </section>
    </main>
  `;
}

export function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector(selector);
  if (!found) {
    throw new Error(`Missing popup test element ${selector}.`);
  }
  return found as T;
}
