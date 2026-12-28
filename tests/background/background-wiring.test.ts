import { describe, expect, it } from 'vitest';
import {
  installBackground,
  type BackgroundBrowserApi,
} from '../../src/background/background';
import { MessageRouter } from '../../src/background/MessageRouter';
import type { BackgroundResponse, BootstrapData } from '../../src/shared/contracts';
import { MemoryStorageArea } from '../helpers/MemoryStorageArea';

describe('background entry point', () => {
  it('registers a runtime listener and wires profile, bootstrap, source, and fill commands', async () => {
    const storage = new MemoryStorageArea();
    const session = new MemoryStorageArea();
    const listeners: Array<(message: unknown) => Promise<unknown> | void> = [];
    const api: BackgroundBrowserApi = {
      storage: {
        local: {
          get: (keys) => storage.get(keys),
          set: (items) => storage.set(items),
        },
        session: {
          get: (keys) => session.get(keys),
          set: (items) => session.set(items),
        },
      },
      runtime: {
        onMessage: {
          addListener: (listener) => {
            listeners.push(listener);
          },
        },
      },
    };

    const router = installBackground(api);
    expect(router).toBeInstanceOf(MessageRouter);
    expect(listeners).toHaveLength(1);
    const send = async (message: unknown): Promise<BackgroundResponse<unknown>> =>
      (await listeners[0](message)) as BackgroundResponse<unknown>;

    expect(await send({ type: 'getBootstrap' })).toEqual({
      ok: true,
      data: {
        files: [],
        activeSourceId: null,
        profiles: [],
        activeModelId: null,
      },
    });

    const savedResponse = await send({
      type: 'saveProfile',
      input: {
        name: 'Wired Gemini',
        provider: 'gemini',
        modelId: 'gemini-2.5-flash',
        apiKey: 'wired-secret-key',
      },
    });
    expect(savedResponse.ok).toBe(true);
    expect(JSON.stringify(savedResponse)).not.toContain('wired-secret-key');
    if (!savedResponse.ok) {
      throw new Error('Expected saveProfile to succeed');
    }
    const saved = savedResponse.data as BootstrapData;
    const profileId = saved.profiles[0].id;
    expect(saved.profiles[0].hasApiKey).toBe(true);

    const sourceResponse = await send({
      type: 'saveSourceFile',
      name: 'notes.txt',
      content: 'Wired source text',
    });
    expect(sourceResponse.ok).toBe(true);
    expect(JSON.stringify(sourceResponse)).not.toContain('Wired source text');
    if (!sourceResponse.ok) {
      throw new Error('Expected saveSourceFile to succeed');
    }
    const sourceData = sourceResponse.data as BootstrapData;
    expect(sourceData.files).toHaveLength(1);
    expect(sourceData.activeSourceId).toBe(sourceData.files[0].id);
    expect(await session.get(['sourceFiles', 'sourceContents'])).toHaveProperty(
      'sourceContents',
    );

    expect(await send({ type: 'deleteSourceFile', sourceId: sourceData.files[0].id })).toMatchObject({
      ok: true,
      data: { files: [], activeSourceId: null },
    });

    expect(await send({ type: 'generateFills', fields: [] })).toMatchObject({
      ok: false,
      error: { code: 'not-configured' },
    });

    const deleted = await send({ type: 'deleteProfile', profileId });
    expect(deleted).toMatchObject({ ok: true, data: { profiles: [] } });
    expect(await send({ type: 'nope' })).toMatchObject({
      ok: false,
      error: { code: 'invalid-request' },
    });
  });
});
