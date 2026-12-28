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
