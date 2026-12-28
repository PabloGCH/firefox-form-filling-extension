export function loadOptionsDom(): void {
  document.body.innerHTML = `
    <main class="options">
      <header>
        <h1>Form Filler Settings</h1>
        <p class="lede">Configure models.</p>
      </header>
      <p id="options-status" class="status" role="status" aria-live="polite"></p>
      <section class="panel" aria-labelledby="profiles-heading">
        <div class="panel-header">
          <h2 id="profiles-heading">Model profiles</h2>
          <div class="profile-actions">
            <button id="import-profiles" type="button">Import profiles</button>
            <input
              id="profile-import-input"
              type="file"
              accept=".json,application/json"
              hidden
            />
          </div>
        </div>
        <p id="profiles-empty" class="hint" hidden>No model profiles yet. Add one below to get started.</p>
        <ul id="profile-list" class="profile-list"></ul>
      </section>
      <section id="profile-editor" class="panel" aria-labelledby="editor-title">
        <h2 id="editor-title">Add model profile</h2>
        <form id="profile-form" novalidate>
          <div class="field">
            <label for="profile-name">Display name</label>
            <input id="profile-name" type="text" autocomplete="off" required />
            <p id="error-name" class="error" data-error-for="name"></p>
          </div>
          <div class="field">
            <label for="profile-provider">Provider</label>
            <select id="profile-provider">
              <option value="gemini">Gemini</option>
              <option value="openai-compatible">OpenAI-compatible</option>
            </select>
            <p id="error-provider" class="error" data-error-for="provider"></p>
          </div>
          <div class="field">
            <label for="profile-model-id">Model identifier</label>
            <input id="profile-model-id" type="text" autocomplete="off" required />
            <p id="error-model-id" class="error" data-error-for="modelId"></p>
          </div>
          <div class="field" id="profile-base-url-row">
            <label for="profile-base-url">Base URL</label>
            <input id="profile-base-url" type="url" autocomplete="off"
              placeholder="http://localhost:11434/v1" />
            <p class="hint">API root; <code>/chat/completions</code> is appended automatically.</p>
            <p id="error-base-url" class="error" data-error-for="baseUrl"></p>
          </div>
          <div class="field">
            <label for="profile-api-key">API key</label>
            <input id="profile-api-key" type="password" autocomplete="off" />
            <p id="key-hint" class="hint"></p>
            <p id="error-api-key" class="error" data-error-for="apiKey"></p>
          </div>
          <div class="form-actions">
            <button id="save-profile" type="submit" class="primary">Save profile</button>
            <button id="reset-profile" type="button">Reset</button>
          </div>
        </form>
      </section>
      <section class="panel" aria-labelledby="source-files-heading">
        <div class="panel-header">
          <h2 id="source-files-heading">Source files</h2>
        </div>
        <div class="field">
          <label for="source-upload-input">Upload source file</label>
          <input
            id="source-upload-input"
            type="file"
            accept=".txt,.md,.csv,.json,text/plain,text/markdown,text/csv,application/json"
          />
          <p class="hint">
            Supported: TXT, MD, CSV, JSON up to 1 MiB. Files are kept only for this browser
            session.
          </p>
        </div>
        <p id="source-files-empty" class="hint" hidden>No source files uploaded yet.</p>
        <ul id="source-file-list" class="profile-list"></ul>
      </section>
    </main>
  `;
}

export function optionsElement<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector(selector);
  if (!found) {
    throw new Error(`Missing options test element ${selector}.`);
  }
  return found as T;
}
