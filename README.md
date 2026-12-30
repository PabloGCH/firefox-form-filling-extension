# Firefox Form Filling Extension

A desktop Firefox extension that fills empty form fields from a local source file using a configured Gemini or OpenAI-compatible model.


- Upload and select UTF-8 source files (`.txt`, `.md`, `.csv`, `.json`) up to 1 MiB from Settings; stored files are session-scoped and can be deleted in Settings.

- Configure Gemini or OpenAI-compatible local/remote model profiles in the options page.

## Usage

1. Open the extension popup on a web page and choose the active source file and model profile.
2. Select **Select region**, then click a form or form container on the page. Firefox closes the popup when you click into the page; the selected region still appears with an in-page action bar.
3. Use the in-page action bar:
   - **Fill** starts filling the selected region from the page without reopening the popup. It shows a filling status and then the result summary (filled controls, skipped/rejected controls, and errors).
   - **Change region** hides the bar and returns to region selection. Cancelling selection restores the bar for the previous region.
   - **Dismiss** hides the bar while keeping the selected region and last summary available in the popup.

When prerequisites are missing, **Fill** is disabled and the action bar explains what to choose in Settings:

- Missing source file: "Select a source file in Settings to fill."
- Missing model profile: "Select a model profile in Settings to fill."
- Both missing: "Select a source file and model profile in Settings to fill."

If the extension cannot check prerequisites, **Fill** stays disabled with a settings-check error. Reopen the popup to choose the missing source or model profile; the popup continues to show the selection and the same last fill summary, including after reopening or dismissing the action bar. The action bar disappears if the selected element is removed from the page.

### Managing model profiles

The profile editor in Settings stays visible for creating and updating profiles: enter the profile name, provider, model, and API key (and base URL for OpenAI-compatible endpoints), then choose **Save profile**. Importing a profile with the same name replaces the existing profile. Choose **Reset** to clear the editor and return to creating a new profile. Each stored profile row has a **Delete** button.

### Importing model profiles from JSON

Use **Import profiles** in Settings to load one or more model profiles from a UTF-8 `.json` file up to 1 MiB. Manual profile creation remains available. The file format is:

```json
{
  "activeModel": "Gemini",
  "models": [
    {
      "name": "Gemini",
      "provider": "openai",
      "baseUrl": "https://generativelanguage.googleapis.com/v1beta/openai",
      "model": "gemini-3.5-flash",
      "apiKey": "<your-api-key>"
    }
  ]
}
```

### Managing source files

Use the **Source files** section in Settings and the **Upload source file** control to upload `.txt`, `.md`, `.csv`, or `.json` source files up to 1 MiB and to remove stored files with each row's **Delete** button. Each row shows the file name, size, upload time, and an **Active source** marker where applicable.

## Build

### Build environment requirements

- **Operating system:** tested on Linux x86_64. The build script uses Node.js built-in modules and npm tooling and should also run on macOS and Windows with Node.js/npm installed.
- **Node.js:** 20 or newer. Tested with Node.js `26.15.1`.
- **npm:** 7 or newer (`package-lock.json` uses lockfile version 3). Tested with npm `12.2.3`.
- **Network access:** required for `npm ci` to download dependencies from the npm registry.
- No globally installed build tools are required; `esbuild` and all other build dependencies are installed from `package.json` and `package-lock.json`.

Install Node.js 20+ (which includes npm) from <https://nodejs.org/> or with a version manager such as nvm, then verify:

```bash
node --version
npm --version
```

### Step-by-step build

Run all commands from the repository root:

```bash
npm ci
npm run build
```

1. `npm ci` installs the exact dependency versions recorded in `package-lock.json`, including `esbuild`.
2. `npm run build` executes `node scripts/build.mjs`. The script removes and recreates `dist/`, transpiles and bundles the TypeScript entry points into `dist/background.js`, `dist/content.js`, `dist/popup.js`, and `dist/options.js` using `esbuild`, then copies `src/manifest.json`, `src/popup/popup.html`, `src/popup/popup.css`, `src/options/options.html`, and `src/options/options.css` into `dist/`.

The resulting `dist/` directory contains the complete unpacked Firefox add-on. No code is minified or obfuscated.

To load the built extension temporarily for testing, use Firefox `about:debugging` and select `dist/manifest.json`, or run:

```bash
npx web-ext run --source-dir dist
```

For add-on source code submission, include the original hand-authored source files and build inputs: `src/`, `scripts/build.mjs`, `package.json`, `package-lock.json`, `tsconfig.json`, and `README.md`. Exclude `node_modules/`, `dist/`, `.git/`, and `.opencode/`. The source archive should contain `package.json` and `package-lock.json` at its root; `dist/` is generated only by running the build and is not part of the source submission.

## Firefox smoke verification

The `smoke/` directory contains a fixture page and a local mock OpenAI-compatible server for exercising the extension in a real Firefox browser.

1. Build the extension and start the mock server:
   ```bash
   npm run build
   node smoke/mock-server.mjs
   ```
2. Load the extension and open the fixture page with the mock server running:
   ```bash
   npx web-ext run --source-dir dist --start-url http://127.0.0.1:8787/fixture.html
   ```
   You can also load `dist/manifest.json` from `about:debugging` and navigate to `http://127.0.0.1:8787/fixture.html`.
3. In the extension Settings, use **Import profiles** to load `smoke/profiles.json`, upload `smoke/source.md` with **Upload source file** as the active source file, then select the "Smoke local" model profile.
4. On `http://127.0.0.1:8787/fixture.html`, verify:
   - Selecting the dashed panel closes the popup and shows the in-page action bar with **Fill**, **Change region**, and **Dismiss**.
   - **Fill** fills visible and offscreen controls, leaves hidden, occluded, disabled, and readonly controls unchanged, shows a result summary, and does not submit the form.
   - **Change region** hides the bar, enables selection again, and **Cancel**/Escape restores the bar for the previous region; **Dismiss** hides the bar while the popup still shows the selection.
   - With no active source or model profile, **Fill** is disabled and the missing-prerequisite guidance matches the messages above.
   - Reopening the popup after an in-page fill shows the same selection and last summary. An error (for example, stop the mock server and fill) appears in the action bar, and a partially applicable fill reports filled plus skipped/rejected details.
   - No request is sent to `/submitted` and the fixture status shows zero submit events.
