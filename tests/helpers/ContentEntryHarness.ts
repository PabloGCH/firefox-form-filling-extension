import type {
  ContentBrowserApi,
  ContentPort,
} from '../../src/content/ContentEntry';
import type {
  BackgroundRequest,
  ContentPortMessage,
  ContentResponse,
  ContentState,
} from '../../src/shared/contracts';

type RequestType = BackgroundRequest['type'];
type ResponseProvider = unknown | (() => unknown | Promise<unknown>);

export interface ContentHarness {
  api: ContentBrowserApi;
  messageListeners: Array<(message: unknown) => Promise<unknown> | void>;
  connectListeners: Array<(port: ContentPort) => void>;
  sentMessages: unknown[];
  setResponse(type: RequestType, value: ResponseProvider): void;
  send(message: unknown): Promise<ContentResponse>;
}

export interface TestPort extends ContentPort {
  name: string;
  posted: unknown[];
  disconnect(): void;
}

export function createContentHarness(): ContentHarness {
  const messageListeners: ContentHarness['messageListeners'] = [];
  const connectListeners: ContentHarness['connectListeners'] = [];
  const sentMessages: unknown[] = [];
  const responses = new Map<RequestType, ResponseProvider>([
    ['getFillReadiness', { ok: true, data: { ready: true, missing: [] } }],
    ['generateFills', { ok: true, data: [] }],
  ]);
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
        const type = (message as { type?: RequestType }).type;
        const response = type ? responses.get(type) : undefined;
        return typeof response === 'function' ? await response() : response;
      },
    },
  };
  return {
    api,
    messageListeners,
    connectListeners,
    sentMessages,
    setResponse: (type, value) => {
      responses.set(type, value);
    },
    send: async (message) => {
      const result = await messageListeners[0](message);
      return result as ContentResponse;
    },
  };
}

export function createTestPort(name = 'form-filler-popup'): TestPort {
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

export function postedState(port: TestPort, index: number): ContentState {
  const message = port.posted[index] as ContentPortMessage;
  if (message.type !== 'state') {
    throw new Error('Expected a state message.');
  }
  return message.state;
}
