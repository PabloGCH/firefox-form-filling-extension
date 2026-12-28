import type {
  BackgroundResponse,
  BootstrapData,
  ContentState,
  ModelProfile,
  SourceFileMetadata,
} from '../../src/shared/contracts';
import type {
  PopupBrowserApi,
  PopupPort,
  PopupTab,
} from '../../src/popup/PopupBrowserApi';
import { MemoryStorageArea } from './MemoryStorageArea';

export const sampleSource: SourceFileMetadata = {
  id: 'source-1',
  name: 'profile.md',
  extension: '.md',
  size: 42,
  uploadedAt: '2026-01-01T00:00:00.000Z',
};

export const sampleProfile: ModelProfile = {
  id: 'model-1',
  name: 'Gemini Flash',
  provider: 'gemini',
  modelId: 'gemini-2.5-flash',
  hasApiKey: true,
};

export function emptyBootstrap(): BootstrapData {
  return {
    files: [],
    activeSourceId: null,
    profiles: [],
    activeModelId: null,
  };
}

export class TestPopupPort implements PopupPort {
  private readonly messageListeners: Array<(message: unknown) => void> = [];
  private readonly disconnectListeners: Array<() => void> = [];

  readonly onMessage = {
    addListener: (listener: (message: unknown) => void): void => {
      this.messageListeners.push(listener);
    },
  };

  readonly onDisconnect = {
    addListener: (listener: () => void): void => {
      this.disconnectListeners.push(listener);
    },
  };

  emitState(state: ContentState): void {
    this.emitRaw({ type: 'state', state });
  }

  emitRaw(message: unknown): void {
    for (const listener of this.messageListeners) {
      listener(message);
    }
  }

  emitDisconnect(): void {
    for (const listener of this.disconnectListeners) {
      listener();
    }
  }
}

export interface PopupHarness {
  api: PopupBrowserApi;
  storage: MemoryStorageArea;
  executeScriptCalls: Array<{ target: { tabId: number }; files: string[] }>;
  connectCalls: Array<{ tabId: number; name: string }>;
  contentMessages: unknown[];
  backgroundMessages: unknown[];
  ports: TestPopupPort[];
  optionsOpened: number;
  setActiveTab(tab: PopupTab | null): void;
  setBootstrap(data: BootstrapData): void;
  setBootstrapResponse(response: unknown): void;
  setContentResponse(response: unknown): void;
  setExecuteScriptError(error: Error | null): void;
  setConnectError(error: Error | null): void;
}

export function createPopupHarness(
  storage: MemoryStorageArea = new MemoryStorageArea(),
): PopupHarness {
  const executeScriptCalls: PopupHarness['executeScriptCalls'] = [];
  const connectCalls: PopupHarness['connectCalls'] = [];
  const contentMessages: unknown[] = [];
  const backgroundMessages: unknown[] = [];
  const ports: TestPopupPort[] = [];
  let activeTab: PopupTab | null = { id: 7, url: 'https://example.com/form' };
  let bootstrapResponse: unknown = { ok: true, data: emptyBootstrap() };
  let contentResponse: unknown = {
    ok: true,
    data: { mode: 'idle', hasSelection: false },
  };
  let executeScriptError: Error | null = null;
  let connectError: Error | null = null;
  const harness: PopupHarness = {
    storage,
    executeScriptCalls,
    connectCalls,
    contentMessages,
    backgroundMessages,
    ports,
    optionsOpened: 0,
    setActiveTab: (tab) => {
      activeTab = tab;
    },
    setBootstrap: (data) => {
      const response: BackgroundResponse<BootstrapData> = { ok: true, data };
      bootstrapResponse = response;
    },
    setBootstrapResponse: (response) => {
      bootstrapResponse = response;
    },
    setContentResponse: (response) => {
      contentResponse = response;
    },
    setExecuteScriptError: (error) => {
      executeScriptError = error;
    },
    setConnectError: (error) => {
      connectError = error;
    },
    api: {
      tabs: {
        query: async () => (activeTab ? [activeTab] : []),
        connect: (tabId, connectInfo) => {
          connectCalls.push({ tabId, name: connectInfo.name });
          if (connectError) {
            throw connectError;
          }
          const port = new TestPopupPort();
          ports.push(port);
          return port;
        },
        sendMessage: async (_tabId, message) => {
          contentMessages.push(message);
          return contentResponse;
        },
      },
      scripting: {
        executeScript: async (details) => {
          executeScriptCalls.push(details);
          if (executeScriptError) {
            throw executeScriptError;
          }
          return [];
        },
      },
      runtime: {
        sendMessage: async (message) => {
          backgroundMessages.push(message);
          return bootstrapResponse;
        },
        openOptionsPage: async () => {
          harness.optionsOpened += 1;
        },
      },
      storage: {
        local: {
          get: (keys) => storage.get(keys),
          set: (items) => storage.set(items),
        },
      },
    },
  };
  return harness;
}
