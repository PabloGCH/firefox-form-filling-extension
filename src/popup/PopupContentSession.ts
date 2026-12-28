import type {
  ContentMode,
  ContentRequest,
  ContentResponse,
  ContentState,
} from '../shared/contracts';
import { CONTENT_PORT_NAME } from '../shared/ContentProtocol';
import type { PopupBrowserApi, PopupPort } from './PopupBrowserApi';

export const RESTRICTED_PAGE_MESSAGE =
  'Form Filler is unavailable on restricted pages. Open a regular web page to select a region.';
export const INJECTION_FAILURE_MESSAGE =
  'Form Filler cannot access this page. Open a regular web page or reload and try again.';
export const CONNECTION_LOST_MESSAGE =
  'The connection to this page was lost. Reopen the popup to try again.';

const CONTENT_MODES: ContentMode[] = ['idle', 'selecting', 'filling'];

export interface ContentSessionCallbacks {
  onState(state: ContentState): void;
  onUnavailable(message: string): void;
}

function isInjectableUrl(url: string | undefined): boolean {
  return typeof url === 'string' && /^https?:\/\//i.test(url);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isContentState(value: unknown): value is ContentState {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.mode === 'string' &&
    CONTENT_MODES.includes(value.mode as ContentMode) &&
    typeof value.hasSelection === 'boolean'
  );
}

function parseContentState(message: unknown): ContentState | null {
  if (!isRecord(message) || message.type !== 'state' || !isRecord(message.state)) {
    return null;
  }
  return isContentState(message.state) ? message.state : null;
}

function isContentResponse(value: unknown): value is ContentResponse {
  if (!isRecord(value) || typeof value.ok !== 'boolean') {
    return false;
  }
  if (value.ok) {
    return isContentState(value.data);
  }
  if (!isRecord(value.error)) {
    return false;
  }
  return (
    typeof value.error.code === 'string' &&
    typeof value.error.message === 'string'
  );
}

export class PopupContentSession {
  private port: PopupPort | null = null;
  private tabId: number | null = null;
  private isConnected = false;

  constructor(private readonly api: PopupBrowserApi) {}

  get connected(): boolean {
    return this.isConnected;
  }

  get activeTabId(): number | null {
    return this.tabId;
  }

  async send(request: ContentRequest): Promise<ContentResponse> {
    if (!this.isConnected || this.tabId === null) {
      return {
        ok: false,
        error: {
          code: 'unknown',
          message: 'The page connection is unavailable. Reopen the popup and try again.',
        },
      };
    }
    let raw: unknown;
    try {
      raw = await this.api.tabs.sendMessage(this.tabId, request);
    } catch {
      return {
        ok: false,
        error: {
          code: 'unknown',
          message: 'Could not reach the page. Reload the page and try again.',
        },
      };
    }
    if (!isContentResponse(raw)) {
      return {
        ok: false,
        error: {
          code: 'parse',
          message: 'The page returned an invalid response.',
        },
      };
    }
    return raw;
  }

  async connect(callbacks: ContentSessionCallbacks): Promise<void> {
    try {
      const tabs = await this.api.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];
      if (!tab || typeof tab.id !== 'number' || !isInjectableUrl(tab.url)) {
        callbacks.onUnavailable(RESTRICTED_PAGE_MESSAGE);
        return;
      }
      const tabId = tab.id;
      try {
        await this.api.scripting.executeScript({
          target: { tabId },
          files: ['content.js'],
        });
      } catch {
        callbacks.onUnavailable(INJECTION_FAILURE_MESSAGE);
        return;
      }
      let port: PopupPort;
      try {
        port = this.api.tabs.connect(tabId, { name: CONTENT_PORT_NAME });
      } catch {
        callbacks.onUnavailable(INJECTION_FAILURE_MESSAGE);
        return;
      }
      this.tabId = tabId;
      this.port = port;
      this.isConnected = true;
      port.onMessage.addListener((message) => {
        if (this.port !== port) {
          return;
        }
        const state = parseContentState(message);
        if (state) {
          callbacks.onState(state);
        }
      });
      port.onDisconnect?.addListener(() => {
        if (this.port !== port) {
          return;
        }
        this.port = null;
        this.tabId = null;
        this.isConnected = false;
        callbacks.onUnavailable(CONNECTION_LOST_MESSAGE);
      });
    } catch {
      callbacks.onUnavailable(RESTRICTED_PAGE_MESSAGE);
    }
  }
}
