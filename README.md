# Firefox Form Filling Extension

A desktop Firefox extension that fills empty form fields from a local source file using a configured Gemini or OpenAI-compatible model.


- Upload and select UTF-8 source files (`.txt`, `.md`, `.csv`, `.json`) up to 1 MiB from Settings; stored files are session-scoped and can be deleted in Settings.

- Configure Gemini or OpenAI-compatible local/remote model profiles in the options page.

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

Use the **Source files** section in Settings to upload `.txt`, `.md`, `.csv`, or `.json` source files up to 1 MiB and to remove stored files with each row's **Delete** button. Each row shows the file name, size, upload time, and an **Active source** marker where applicable.

## Build

Prerequisites: Node.js 20+ (tested with Node 26.15.1) and npm.

```bash
npm ci
npm run build
```

`npm run build` uses `esbuild` (installed from the dev dependencies in `package.json` and `package-lock.json`) to transpile and bundle the TypeScript entry points into `dist/background.js`, `dist/content.js`, `dist/popup.js`, and `dist/options.js`, then copies `manifest.json` and the popup/options HTML and CSS into `dist/`. No code is minified or obfuscated.

To load the built extension temporarily for testing, use Firefox `about:debugging` and select `dist/manifest.json`, or run:

```bash
npx web-ext run --source-dir dist
```

For add-on source code submission, include `src/`, `scripts/build.mjs`, `package.json`, `package-lock.json`, `tsconfig.json`, and `README.md`; exclude `node_modules/` and `dist/`.
