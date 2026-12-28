import { describe, expect, it } from 'vitest';
import { GeminiProvider } from '../../src/background/providers/GeminiProvider';
import { OpenAiCompatibleProvider } from '../../src/background/providers/OpenAiCompatibleProvider';
import type { ModelProfile, ModelPrompt } from '../../src/shared/contracts';
import { AppError } from '../../src/shared/errors';
import { FetchMock, jsonResponse } from '../helpers/FetchMock';

const prompt: ModelPrompt = {
  system: 'system rules',
  user: 'user payload',
  responseSchema: { type: 'object' },
};

const geminiProfile: ModelProfile = {
  id: 'g1',
  name: 'Gemini',
  provider: 'gemini',
  modelId: 'gemini-2.5-flash',
  hasApiKey: true,
};

const openAiProfile: ModelProfile = {
  id: 'o1',
  name: 'Local',
  provider: 'openai-compatible',
  modelId: 'llama3.2',
  baseUrl: 'http://localhost:11434/v1/',
  hasApiKey: false,
};

function expectAppError(error: unknown, code: string): AppError {
  expect(error).toBeInstanceOf(AppError);
  const appError = error as AppError;
  expect(appError.code).toBe(code);
  return appError;
}

describe('GeminiProvider', () => {
  it('posts to the Gemini generateContent endpoint with key header and schema', async () => {
    const mock = new FetchMock();
    mock.handler = async () =>
      jsonResponse({
        candidates: [{ content: { parts: [{ text: '{"fills":' }, { text: '[]}' }] } }],
      });
    const provider = new GeminiProvider({ fetchImpl: mock.fetch });

    const text = await provider.generate(geminiProfile, 'gem-secret', prompt);
    expect(text).toBe('{"fills":[]}');
    expect(mock.calls).toHaveLength(1);
    const { url, init } = mock.calls[0];
    expect(url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    );
    expect(url).not.toContain('gem-secret');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      'Content-Type': 'application/json',
      'x-goog-api-key': 'gem-secret',
    });
    const body = JSON.parse(String(init?.body));
    expect(body.systemInstruction).toEqual({ parts: [{ text: 'system rules' }] });
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'user payload' }] }]);
    expect(body.generationConfig).toEqual({
      responseMimeType: 'application/json',
      responseSchema: { type: 'object' },
      temperature: 0,
    });
  });

  it('rejects a missing Gemini key without fetching', async () => {
    const mock = new FetchMock();
    const provider = new GeminiProvider({ fetchImpl: mock.fetch });
    let caught: unknown;
    try {
      await provider.generate(geminiProfile, null, prompt);
    } catch (error) {
      caught = error;
    }
    expect(expectAppError(caught, 'not-configured').message).toContain('API key');
    expect(mock.calls).toHaveLength(0);
  });

  it('rejects malformed Gemini payloads', async () => {
    const mock = new FetchMock();
    mock.handler = async () => jsonResponse({ candidates: [] });
    const provider = new GeminiProvider({ fetchImpl: mock.fetch });
    await expect(provider.generate(geminiProfile, 'key', prompt)).rejects.toMatchObject({
      code: 'parse',
    });
  });
});

describe('OpenAiCompatibleProvider', () => {
  it('posts to chat completions without Authorization when no key exists', async () => {
    const mock = new FetchMock();
    mock.handler = async () =>
      jsonResponse({ choices: [{ message: { content: '{"fills":[]}' } }] });
    const provider = new OpenAiCompatibleProvider({ fetchImpl: mock.fetch });

    const text = await provider.generate(openAiProfile, null, prompt);
    expect(text).toBe('{"fills":[]}');
    const { url, init } = mock.calls[0];
    expect(url).toBe('http://localhost:11434/v1/chat/completions');
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init?.body))).toEqual({
      model: 'llama3.2',
      messages: [
        { role: 'system', content: 'system rules' },
        { role: 'user', content: 'user payload' },
      ],
      temperature: 0,
      stream: false,
    });
  });

  it('adds bearer auth only when a key exists and extracts array content parts', async () => {
    const mock = new FetchMock();
    mock.handler = async () =>
      jsonResponse({
        choices: [{ message: { content: [{ type: 'text', text: 'part-a' }, { text: 'part-b' }] } }],
      });
    const provider = new OpenAiCompatibleProvider({ fetchImpl: mock.fetch });
    const remote = {
      ...openAiProfile,
      baseUrl: 'https://models.example.com/v1///',
      hasApiKey: true,
    };

    const text = await provider.generate(remote, 'openai-secret', prompt);
    expect(text).toBe('part-apart-b');
    const { url, init } = mock.calls[0];
    expect(url).toBe('https://models.example.com/v1/chat/completions');
    expect(init?.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer openai-secret',
    });
    expect(String(init?.body)).not.toContain('openai-secret');
  });

  it('rejects a missing base URL and malformed payloads without fetching on missing URL', async () => {
    const mock = new FetchMock();
    const provider = new OpenAiCompatibleProvider({ fetchImpl: mock.fetch });
    let caught: unknown;
    try {
      await provider.generate({ ...openAiProfile, baseUrl: undefined }, null, prompt);
    } catch (error) {
      caught = error;
    }
    expectAppError(caught, 'not-configured');
    expect(mock.calls).toHaveLength(0);

    mock.handler = async () => jsonResponse({ choices: [] });
    await expect(provider.generate(openAiProfile, null, prompt)).rejects.toMatchObject({
      code: 'parse',
    });
  });
});

describe('ModelProvider shared errors', () => {
  it('maps 401/403 to auth errors and other statuses to http errors without secrets', async () => {
    const mock = new FetchMock();
    const provider = new OpenAiCompatibleProvider({ fetchImpl: mock.fetch });
    mock.handler = async () => jsonResponse({ error: 'echo openai-secret' }, 401);
    let caught: unknown;
    try {
      await provider.generate(openAiProfile, 'openai-secret', prompt);
    } catch (error) {
      caught = error;
    }
    expect(expectAppError(caught, 'auth').message).not.toContain('openai-secret');
    expect(JSON.stringify((caught as AppError).toPayload())).not.toContain('openai-secret');

    mock.handler = async () => jsonResponse({ error: 'bad' }, 503);
    await expect(provider.generate(openAiProfile, null, prompt)).rejects.toMatchObject({
      code: 'http',
      message: expect.stringContaining('503'),
    });
  });

  it('maps network errors and invalid JSON to typed errors without secrets', async () => {
    const mock = new FetchMock();
    const provider = new OpenAiCompatibleProvider({ fetchImpl: mock.fetch });
    mock.handler = async () => {
      throw new TypeError('network failed with openai-secret');
    };
    let caught: unknown;
    try {
      await provider.generate(openAiProfile, 'openai-secret', prompt);
    } catch (error) {
      caught = error;
    }
    expect(expectAppError(caught, 'network').message).not.toContain('openai-secret');

    mock.handler = async () =>
      ({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('bad json');
        },
      }) as unknown as Response;
    await expect(provider.generate(openAiProfile, null, prompt)).rejects.toMatchObject({
      code: 'parse',
    });
  });

  it('aborts and rejects with a timeout error when the request hangs', async () => {
    const mock = new FetchMock();
    let seenSignal: AbortSignal | undefined;
    mock.handler = (_url, init) => {
      seenSignal = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    };
    const provider = new OpenAiCompatibleProvider({ fetchImpl: mock.fetch, timeoutMs: 5 });
    await expect(provider.generate(openAiProfile, null, prompt)).rejects.toMatchObject({
      code: 'timeout',
      message: expect.stringContaining('timed out'),
    });
    expect(seenSignal?.aborted).toBe(true);
  });
});
