import { describe, expect, it } from 'vitest';
import { FillRequestService } from '../../src/background/FillRequestService';
import { ModelClientFactory } from '../../src/background/ModelClientFactory';
import { ProfileService } from '../../src/background/ProfileService';
import { GeminiProvider } from '../../src/background/providers/GeminiProvider';
import { OpenAiCompatibleProvider } from '../../src/background/providers/OpenAiCompatibleProvider';
import type { FieldDescriptor, ModelProfile } from '../../src/shared/contracts';
import { AppError } from '../../src/shared/errors';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { SourceFileRepository } from '../../src/shared/SourceFileRepository';
import { FetchMock, jsonResponse } from '../helpers/FetchMock';
import { MemoryStorageArea } from '../helpers/MemoryStorageArea';

const fields: FieldDescriptor[] = [
  {
    fieldId: 'f1',
    kind: 'text',
    inputType: 'text',
    label: 'Full name',
    name: 'fullName',
    required: true,
    maxLength: 80,
  },
  {
    fieldId: 'f2',
    kind: 'select',
    label: 'Country',
    required: false,
    options: [
      { value: 'CA', label: 'Canada' },
      { value: 'US', label: 'United States' },
    ],
  },
];

async function createHarness() {
  const storage = new MemoryStorageArea();
  const sessionStorage = new MemoryStorageArea();
  const settings = new SettingsRepository(storage);
  const profiles = new ProfileService(storage, settings);
  const sourceFiles = new SourceFileRepository(sessionStorage);
  const fetchMock = new FetchMock();
  const factory = new ModelClientFactory({ fetchImpl: fetchMock.fetch });
  const service = new FillRequestService({
    settings,
    profiles,
    sourceFiles,
    clientFactory: factory,
  });
  return { settings, profiles, sourceFiles, fetchMock, factory, service };
}

type Harness = Awaited<ReturnType<typeof createHarness>>;

async function activateSource(harness: Harness, text = 'Applicant name: Ada Lovelace\nCountry: Canada') {
  const metadata = {
    id: 'src-1',
    name: 'applicant.txt',
    extension: '.txt',
    size: new TextEncoder().encode(text).byteLength,
    uploadedAt: '2026-12-28T00:00:00.000Z',
  };
  await harness.sourceFiles.save(metadata, text);
  await harness.settings.setActiveSourceId(metadata.id);
}

async function activateOpenAiProfile(harness: Harness): Promise<ModelProfile> {
  const profile = await harness.profiles.saveProfile({
    name: 'Local model',
    provider: 'openai-compatible',
    modelId: 'llama3.2',
    baseUrl: 'http://localhost:11434/v1',
  });
  await harness.settings.setActiveModelId(profile.id);
  return profile;
}

describe('FillRequestService', () => {
  it('rejects missing active source, model, and stored source content', async () => {
    const harness = await createHarness();
    await expect(harness.service.generateFills(fields)).rejects.toMatchObject({
      code: 'not-configured',
      message: expect.stringContaining('source'),
    });

    await activateSource(harness);
    await expect(harness.service.generateFills(fields)).rejects.toMatchObject({
      code: 'not-configured',
      message: expect.stringContaining('model'),
    });

    await harness.settings.setActiveModelId('missing-profile');
    await expect(harness.service.generateFills(fields)).rejects.toMatchObject({
      code: 'not-configured',
      message: expect.stringContaining('model profile'),
    });
    expect(harness.fetchMock.calls).toHaveLength(0);

    await activateOpenAiProfile(harness);
    await harness.settings.setActiveSourceId('missing-source');
    await expect(harness.service.generateFills(fields)).rejects.toMatchObject({
      code: 'not-found',
    });
    expect(harness.fetchMock.calls).toHaveLength(0);
  });

  it('loads the active source from IndexedDB and calls only the selected endpoint', async () => {
    const harness = await createHarness();
    await activateSource(harness);
    await activateOpenAiProfile(harness);
    await harness.profiles.saveProfile({
      name: 'Inactive Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'inactive-gemini-secret',
    });
    harness.fetchMock.handler = async () =>
      jsonResponse({
        choices: [
          {
            message: {
              content:
                '```json\n{"fills":[{"fieldId":"f1","value":"Ada Lovelace"},{"fieldId":"f2","value":"CA"}]}\n```',
            },
          },
        ],
      });

    const suggestions = await harness.service.generateFills(fields);
    expect(suggestions).toEqual([
      { fieldId: 'f1', value: 'Ada Lovelace' },
      { fieldId: 'f2', value: 'CA' },
    ]);
    expect(harness.fetchMock.calls).toHaveLength(1);
    const call = harness.fetchMock.calls[0];
    expect(call.url).toBe('http://localhost:11434/v1/chat/completions');
    expect(call.url).not.toContain('generativelanguage');
    expect(call.init?.headers).toEqual({ 'Content-Type': 'application/json' });
    const body = String(call.init?.body);
    expect(body).not.toContain('inactive-gemini-secret');
    expect(body).toContain('Ada Lovelace');
    expect(body).toContain('Full name');
    expect(body).toContain('Canada');
    const parsedBody = JSON.parse(body);
    expect(parsedBody.messages[1].content).toContain('"value":"CA"');
  });

  it('uses the Gemini adapter and stored key for a selected Gemini profile', async () => {
    const harness = await createHarness();
    await activateSource(harness, 'Ada Lovelace lives in Canada.');
    const profile = await harness.profiles.saveProfile({
      name: 'Gemini',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      apiKey: 'gem-secret',
    });
    await harness.settings.setActiveModelId(profile.id);
    harness.fetchMock.handler = async () =>
      jsonResponse({
        candidates: [
          { content: { parts: [{ text: '{"fills":[{"fieldId":"f1","value":"Ada"}]}' }] } },
        ],
      });

    const suggestions = await harness.service.generateFills(fields);
    expect(suggestions).toEqual([{ fieldId: 'f1', value: 'Ada' }]);
    expect(harness.fetchMock.calls).toHaveLength(1);
    const call = harness.fetchMock.calls[0];
    expect(call.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    );
    expect(call.init?.headers).toEqual({
      'Content-Type': 'application/json',
      'x-goog-api-key': 'gem-secret',
    });
    const body = String(call.init?.body);
    expect(body).toContain('Ada Lovelace lives in Canada.');
    expect(body).toContain('Full name');
    expect(body).not.toContain('gem-secret');
  });

  it('propagates typed provider and parse failures unchanged', async () => {
    const harness = await createHarness();
    await activateSource(harness);
    await activateOpenAiProfile(harness);

    harness.fetchMock.handler = async () => jsonResponse({ error: 'x' }, 500);
    await expect(harness.service.generateFills(fields)).rejects.toMatchObject({ code: 'http' });

    harness.fetchMock.handler = async () => jsonResponse({ error: 'x' }, 401);
    await expect(harness.service.generateFills(fields)).rejects.toMatchObject({ code: 'auth' });

    harness.fetchMock.handler = async () => {
      throw new TypeError('connection refused');
    };
    await expect(harness.service.generateFills(fields)).rejects.toMatchObject({ code: 'network' });

    harness.fetchMock.handler = async () =>
      jsonResponse({ choices: [{ message: { content: 'not json' } }] });
    await expect(harness.service.generateFills(fields)).rejects.toMatchObject({ code: 'parse' });
  });
});

describe('ModelClientFactory', () => {
  it('selects providers by profile type and rejects unsupported types', () => {
    const factory = new ModelClientFactory();
    const gemini: ModelProfile = {
      id: 'g',
      name: 'G',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash',
      hasApiKey: true,
    };
    const local: ModelProfile = {
      id: 'o',
      name: 'O',
      provider: 'openai-compatible',
      modelId: 'llama',
      baseUrl: 'http://localhost:11434/v1',
      hasApiKey: false,
    };
    expect(factory.create(gemini)).toBeInstanceOf(GeminiProvider);
    expect(factory.create(local)).toBeInstanceOf(OpenAiCompatibleProvider);
    expect(() =>
      factory.create({ ...local, provider: 'other' as unknown as ModelProfile['provider'] }),
    ).toThrowError(AppError);
  });
});
