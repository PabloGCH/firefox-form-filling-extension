export interface PopupPort {
  onMessage: {
    addListener(listener: (message: unknown) => void): void;
  };
  onDisconnect?: {
    addListener(listener: () => void): void;
  };
  disconnect?(): void;
}

export interface PopupTab {
  id?: number;
  url?: string;
}

export interface PopupBrowserApi {
  tabs: {
    query(queryInfo: { active: boolean; currentWindow: boolean }): Promise<PopupTab[]>;
    connect(tabId: number, connectInfo: { name: string }): PopupPort;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
  };
  scripting: {
    executeScript(details: {
      target: { tabId: number };
      files: string[];
    }): Promise<unknown>;
  };
  runtime: {
    sendMessage(message: unknown): Promise<unknown>;
    openOptionsPage(): Promise<void> | void;
  };
  storage: {
    local: {
      get(keys: string | string[]): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    };
  };
}
