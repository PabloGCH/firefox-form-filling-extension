import type { OptionsBrowserApi } from './OptionsBrowserApi';
import { OptionsController } from './OptionsController';
import { OptionsView } from './OptionsView';

export function createOptionsBrowserApi(extensionApi: typeof browser): OptionsBrowserApi {
  return {
    runtime: {
      sendMessage: (message) => extensionApi.runtime.sendMessage(message),
    },
  };
}

export function installOptions(api: OptionsBrowserApi): OptionsController {
  const controller = new OptionsController({ api, view: new OptionsView(document) });
  void controller.initialize();
  return controller;
}

if (typeof document !== 'undefined' && typeof browser !== 'undefined') {
  installOptions(createOptionsBrowserApi(browser));
}
