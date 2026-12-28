import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  installContent,
  type ContentBrowserApi,
  type ContentPort,
} from '../../src/content/ContentEntry';
import { FieldExtractor } from '../../src/content/FieldExtractor';
import type {
  ContentPortMessage,
  ContentResponse,
  ContentState,
} from '../../src/shared/contracts';
import { CONTENT_PORT_NAME } from '../../src/shared/ContentProtocol';
import { FakeLayoutProbe } from '../helpers/FakeLayoutProbe';

interface ContentHarness {
  api: ContentBrowserApi;
  messageListeners: Array<(message: unknown) => Promise<unknown> | void>;
  connectListeners: Array<(port: ContentPort) => void>;
  sentMessages: unknown[];
  setResponse(value: unknown): void;
  send(message: unknown): Promise<ContentResponse>;
}

interface TestPort extends ContentPort {
  name: string;
  posted: unknown[];
  disconnect(): void;
}

function createHarness(): ContentHarness {
  const messageListeners: ContentHarness['messageListeners'] = [];
  const connectListeners: ContentHarness['connectListeners'] = [];
  const sentMessages: unknown[] = [];
  let response: unknown = { ok: true, data: [] };
  const api: ContentBrowserApi = {
    runtime: {
      onMessage: {
        addListener: (listener) => {
          messageListeners.push(listener);
        },
      },
      onConnect: {
        addListener: (listener) => {
          connectListeners.push(listener);
        },
      },
      sendMessage: async (message) => {
        sentMessages.push(message);
        return response;
      },
    },
  };
  return {
    api,
    messageListeners,
    connectListeners,
    sentMessages,
    setResponse: (value) => {
      response = value;
    },
    send: async (message) => {
      const result = await messageListeners[0](message);
      return result as ContentResponse;
    },
  };
}

function createPort(name = CONTENT_PORT_NAME): TestPort {
  const posted: unknown[] = [];
  let disconnectListener: (() => void) | null = null;
  return {
    name,
    posted,
    postMessage: (message) => {
      posted.push(message);
    },
    onDisconnect: {
      addListener: (listener) => {
        disconnectListener = listener;
      },
    },
    disconnect: () => {
      disconnectListener?.();
    },
  };
}

const createExtractor = (): FieldExtractor =>
  new FieldExtractor({ probe: new FakeLayoutProbe() });

function postState(port: TestPort, index: number): ContentState {
  const message = port.posted[index] as ContentPortMessage;
  expect(message.type).toBe('state');
  return message.state;
}

async function selectForm(harness: ContentHarness, selector: string): Promise<void> {
  const form = document.querySelector(selector) as HTMLElement;
  expect(await harness.send({ type: 'startSelection' })).toMatchObject({ ok: true });
  form.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

beforeEach(() => {
  document.body.innerHTML = '';
});

afterEach(() => {
  document.querySelectorAll('[data-form-filler-picker]').forEach((host) => host.remove());
  document.body.innerHTML = '';
});

describe('content entry point', () => {
  it('installs once per page and ignores re-injection attempts', async () => {
    const global = {};
    const harness = createHarness();
    const first = installContent(harness.api, { global });
    expect(first).not.toBeNull();
    expect(harness.messageListeners).toHaveLength(1);
    expect(harness.connectListeners).toHaveLength(1);

    expect(installContent(harness.api, { global })).toBeNull();
    expect(harness.messageListeners).toHaveLength(1);
    expect(harness.connectListeners).toHaveLength(1);
    expect(await harness.send({ type: 'getState' })).toEqual({
      ok: true,
      data: { mode: 'idle', hasSelection: false },
    });
  });

  it('routes content commands and returns typed errors', async () => {
    const harness = createHarness();
    installContent(harness.api, { global: {} });

    expect(await harness.send(null)).toMatchObject({
      ok: false,
      error: { code: 'invalid-request' },
    });
    expect(await harness.send({ type: 'unknown' })).toMatchObject({
      ok: false,
      error: { code: 'invalid-request' },
    });
    expect(await harness.send({ type: 'startFill' })).toMatchObject({
      ok: false,
      error: { code: 'selection-invalid' },
    });
    expect(await harness.send({ type: 'cancelSelection' })).toEqual({
      ok: true,
      data: { mode: 'idle', hasSelection: false },
    });
  });

  it('broadcasts state changes to named popup ports until they disconnect', async () => {
    document.body.innerHTML = '<form id="signup"><input name="email"></form>';
    const harness = createHarness();
    installContent(harness.api, { global: {} });
    const portA = createPort();
    const portB = createPort();
    const ignored = createPort('another-port');
    harness.connectListeners[0](portA);
    harness.connectListeners[0](portB);
    harness.connectListeners[0](ignored);

    expect(portA.posted).toEqual([
      { type: 'state', state: { mode: 'idle', hasSelection: false } },
    ]);
    expect(portB.posted).toHaveLength(1);
    expect(ignored.posted).toEqual([]);

    expect(await harness.send({ type: 'startSelection' })).toEqual({
      ok: true,
      data: { mode: 'selecting', hasSelection: false },
    });
    expect(postState(portA, 1)).toEqual({ mode: 'selecting', hasSelection: false });
    expect(postState(portB, 1)).toEqual({ mode: 'selecting', hasSelection: false });

    const form = document.querySelector('#signup') as HTMLElement;
    form.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(postState(portA, 2)).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });
    expect(postState(portB, 2)).toEqual({
      mode: 'idle',
      hasSelection: true,
      selectionLabel: 'form#signup',
    });

    portA.disconnect();
    expect(await harness.send({ type: 'startSelection' })).toEqual({
      ok: true,
      data: {
        mode: 'selecting',
        hasSelection: true,
        selectionLabel: 'form#signup',
      },
    });
    expect(portA.posted).toHaveLength(3);
    expect(portB.posted).toHaveLength(4);
    expect(postState(portB, 3).mode).toBe('selecting');
    expect(await harness.send({ type: 'cancelSelection' })).toEqual({
      ok: true,
      data: {
        mode: 'idle',
        hasSelection: true,
        selectionLabel: 'form#signup',
      },
    });
    expect(portA.posted).toHaveLength(3);
    expect(portB.posted).toHaveLength(5);
  });

  it('sends eligible descriptors to background generateFills and broadcasts fill states', async () => {
    document.body.innerHTML = `
      <form id="form"><input id="name" name="fullName" placeholder="Name"></form>
    `;
    const harness = createHarness();
    harness.setResponse({
      ok: true,
      data: [{ fieldId: 'f1', value: 'Ada Lovelace' }],
    });
    installContent(harness.api, { global: {}, extractor: createExtractor() });
    const port = createPort();
    harness.connectListeners[0](port);
    await selectForm(harness, '#form');

    const startFill = await harness.send({ type: 'startFill' });
    expect(startFill).toEqual({
      ok: true,
      data: {
        mode: 'filling',
        hasSelection: true,
        selectionLabel: 'form#form',
      },
    });
    expect(postState(port, port.posted.length - 1).mode).toBe('filling');

    await vi.waitFor(() => expect(harness.sentMessages).toHaveLength(1));
    const request = harness.sentMessages[0] as {
      type: string;
      fields: Array<Record<string, unknown>>;
    };
    expect(request.type).toBe('generateFills');
    expect(request.fields).toHaveLength(1);
    expect(request.fields[0]).toMatchObject({
      fieldId: 'f1',
      kind: 'text',
      label: 'Name',
    });
    expect(JSON.stringify(request.fields)).not.toContain('<input');

    await vi.waitFor(() =>
      expect((document.querySelector('#name') as HTMLInputElement).value).toBe(
        'Ada Lovelace',
      ),
    );
    await vi.waitFor(() => {
      const finalState = postState(port, port.posted.length - 1);
      expect(finalState.mode).toBe('idle');
      expect(finalState.lastSummary).toMatchObject({
        status: 'success',
        filled: [{ fieldId: 'f1', label: 'Name' }],
      });
    });
  });

  it('surfaces background fill errors as summaries without modifying controls', async () => {
    document.body.innerHTML = `
      <form id="form"><input id="name" name="fullName" placeholder="Name"></form>
    `;
    const harness = createHarness();
    harness.setResponse({
      ok: false,
      error: {
        code: 'network',
        message: 'Could not reach the model endpoint.',
      },
    });
    installContent(harness.api, { global: {}, extractor: createExtractor() });
    const port = createPort();
    harness.connectListeners[0](port);
    await selectForm(harness, '#form');
    await harness.send({ type: 'startFill' });

    await vi.waitFor(() => expect(harness.sentMessages).toHaveLength(1));
    await vi.waitFor(() => {
      const finalState = postState(port, port.posted.length - 1);
      expect(finalState.mode).toBe('idle');
      expect(finalState.lastSummary).toMatchObject({
        status: 'error',
        filled: [],
        skipped: [],
        rejected: [],
        message: 'Could not reach the model endpoint.',
      });
    });
    expect((document.querySelector('#name') as HTMLInputElement).value).toBe('');
  });
});
