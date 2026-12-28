import type { PopupBrowserApi } from './PopupBrowserApi';
import { PopupController } from './PopupController';
import { PopupView } from './PopupView';

export function createPopupBrowserApi(extensionApi: typeof browser): PopupBrowserApi {
  return {
    tabs: {
      query: async (queryInfo) => {
        const tabs = await extensionApi.tabs.query(queryInfo);
        return tabs.map((tab) => ({ id: tab.id, url: tab.url }));
      },
      connect: (tabId, connectInfo) => {
        const port = extensionApi.tabs.connect(tabId, connectInfo);
        return {
          onMessage: {
            addListener: (listener) => {
              port.onMessage.addListener((message) => listener(message));
            },
          },
          onDisconnect: {
            addListener: (listener) => {
              port.onDisconnect.addListener(() => listener());
            },
          },
        };
      },
      sendMessage: (tabId, message) => extensionApi.tabs.sendMessage(tabId, message),
    },
    scripting: {
      executeScript: (details) => extensionApi.scripting.executeScript(details),
    },
    runtime: {
      sendMessage: (message) => extensionApi.runtime.sendMessage(message),
      openOptionsPage: () => extensionApi.runtime.openOptionsPage(),
    },
    storage: {
      local: {
        get: (keys) => extensionApi.storage.local.get(keys),
        set: (items) => extensionApi.storage.local.set(items),
      },
    },
  };
}

export function installPopup(api: PopupBrowserApi): PopupController {
  const controller = new PopupController({ api, view: new PopupView(document) });
  void controller.initialize();
  return controller;
}

if (typeof document !== 'undefined' && typeof browser !== 'undefined') {
  installPopup(createPopupBrowserApi(browser));
}
