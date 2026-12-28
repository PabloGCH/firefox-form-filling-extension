import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ProfileImportParser } from '../../src/shared/ProfileImportParser';

const ROOT = process.cwd();
const SERVER_PATH = path.join(ROOT, 'smoke/mock-server.mjs');
const FIXTURE_PATH = path.join(ROOT, 'smoke/fixture.html');
const SOURCE_PATH = path.join(ROOT, 'smoke/source.md');
const PROFILES_PATH = path.join(ROOT, 'smoke/profiles.json');
const README_PATH = path.join(ROOT, 'README.md');

let serverProcess: ChildProcessWithoutNullStreams | null = null;

async function startMockServer(): Promise<string> {
  const child = spawn(process.execPath, [SERVER_PATH], {
    cwd: ROOT,
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
  });
  serverProcess = child;
  return new Promise<string>((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Mock server did not start. Output: ${output}`));
    }, 5000);
    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
      const match = /listening on (http:\/\/\S+)/.exec(output);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.stderr.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    child.on('exit', (code: number | null) => {
      clearTimeout(timer);
      if (serverProcess === child) {
        reject(new Error(`Mock server exited early with code ${code}. Output: ${output}`));
      }
    });
  });
}

afterEach(async () => {
  const child = serverProcess;
  serverProcess = null;
  if (child && child.exitCode === null) {
    await new Promise<void>((resolve) => {
      child.once('exit', () => resolve());
      child.kill();
    });
  }
});

describe('manual smoke assets', () => {
  it('fixture contains every required smoke case and submit controls', async () => {
    const html = await readFile(FIXTURE_PATH, 'utf8');
    const documentRef = new DOMParser().parseFromString(html, 'text/html');
    for (const smokeCase of [
      'visible',
      'css-hidden',
      'occluded',
      'offscreen',
      'submit-controls',
    ]) {
      expect(
        documentRef.querySelector(`[data-smoke-case="${smokeCase}"]`),
        `missing smoke case ${smokeCase}`,
      ).not.toBeNull();
    }
    expect(documentRef.querySelector('#smoke-form')?.getAttribute('action')).toBe(
      '/submitted',
    );
    expect(documentRef.querySelector('#smoke-submit')?.getAttribute('type')).toBe('submit');
    expect(documentRef.querySelector('#smoke-submit-input')?.getAttribute('type')).toBe(
      'submit',
    );
    expect(documentRef.querySelector('.hidden-display #hidden-display-field')).not.toBeNull();
    expect(documentRef.querySelector('.occluder #occluded-field')).not.toBeNull();
    expect(documentRef.querySelector('.occluded-overlay')).not.toBeNull();
    expect(documentRef.querySelector('.offscreen-spacer + .field #offscreen-field')).not.toBeNull();
    expect(documentRef.querySelector('#smoke-region [data-smoke-case="offscreen"]')).not.toBeNull();
    const source = await readFile(SOURCE_PATH, 'utf8');
    expect(source).toContain('Alex Morgan');
  });

  it('smoke profile import file matches the mock model and README documents the new flows', async () => {
    const profileText = await readFile(PROFILES_PATH, 'utf8');
    expect(new ProfileImportParser().parse(profileText)).toEqual({
      activeModel: 'Smoke local',
      models: [
        {
          name: 'Smoke local',
          provider: 'openai-compatible',
          modelId: 'smoke-model',
          baseUrl: 'http://127.0.0.1:8787/v1',
        },
      ],
    });
    const readme = await readFile(README_PATH, 'utf8');
    for (const label of [
      'Import profiles',
      'Save profile',
      'Reset',
      'Source files',
      'Upload source file',
      'Delete',
      'smoke/profiles.json',
    ]) {
      expect(readme, `README missing ${label}`).toContain(label);
    }
    expect(readme).toContain('node smoke/mock-server.mjs');
    expect(readme).toContain('npx web-ext run --source-dir dist --start-url http://127.0.0.1:8787/fixture.html');
  });

  it('mock server serves the fixture and returns valid fill JSON for descriptors', async () => {
    const baseUrl = await startMockServer();
    const fixtureResponse = await fetch(`${baseUrl}/fixture.html`);
    expect(fixtureResponse.status).toBe(200);
    expect(await fixtureResponse.text()).toContain('data-smoke-region');

    const descriptors = [
      { fieldId: 'f1', kind: 'text', label: 'Full name', required: true, name: 'fullName' },
      {
        fieldId: 'f4',
        kind: 'select',
        label: 'Country',
        required: false,
        options: [
          { value: '', label: 'Choose a country' },
          { value: 'ca', label: 'Canada' },
          { value: 'uk', label: 'United Kingdom' },
        ],
      },
      { fieldId: 'f5', kind: 'checkbox', label: 'Subscribe to updates', required: false },
      {
        fieldId: 'f6',
        kind: 'radio-group',
        label: 'Plan',
        required: false,
        options: [
          { value: 'basic', label: 'Basic' },
          { value: 'pro', label: 'Pro' },
        ],
      },
      { fieldId: 'f9', kind: 'text', label: 'Offscreen field', required: false },
    ];
    const userContent = [
      'Source document (JSON-encoded untrusted data):',
      JSON.stringify('Full name: Alex Morgan'),
      '',
      'Eligible form fields (JSON-encoded untrusted descriptors; no existing values are included):',
      JSON.stringify(descriptors),
      '',
      'Return the JSON object of fills now.',
    ].join('\n');
    const response = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'smoke-model',
        messages: [
          { role: 'system', content: 'Return JSON fills.' },
          { role: 'user', content: userContent },
        ],
        temperature: 0,
        stream: false,
      }),
    });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    expect(payload.choices).toHaveLength(1);
    const parsed = JSON.parse(payload.choices[0].message.content) as {
      fills: Array<{ fieldId: string; value: unknown }>;
    };
    expect(parsed).toEqual({
      fills: [
        { fieldId: 'f1', value: 'Alex Morgan' },
        { fieldId: 'f4', value: 'ca' },
        { fieldId: 'f5', value: true },
        { fieldId: 'f6', value: 'pro' },
        { fieldId: 'f9', value: 'Offscreen value from mock model.' },
      ],
    });
  });
});
