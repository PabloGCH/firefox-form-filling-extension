import { MessageRouter, type MessageRouterDeps } from '../../src/background/MessageRouter';
import { ProfileService } from '../../src/background/ProfileService';
import { SourceFileService } from '../../src/background/SourceFileService';
import type { OptionsBrowserApi } from '../../src/options/OptionsBrowserApi';
import { SettingsRepository } from '../../src/shared/SettingsRepository';
import { SourceFileRepository } from '../../src/shared/SourceFileRepository';
import { MemoryStorageArea } from './MemoryStorageArea';

export interface OptionsHarness {
  api: OptionsBrowserApi;
  storage: MemoryStorageArea;
  session: MemoryStorageArea;
  settings: SettingsRepository;
  profiles: ProfileService;
  sourceFiles: SourceFileRepository;
  backgroundMessages: unknown[];
  generateFillCalls: unknown[];
}

export function createOptionsHarness(
  storage = new MemoryStorageArea(),
  session = new MemoryStorageArea(),
): OptionsHarness {
  const settings = new SettingsRepository(storage);
  let nextId = 1;
  const profiles = new ProfileService(storage, settings, {
    idGenerator: () => `profile-${nextId++}`,
  });
  const sourceFiles = new SourceFileRepository(session);
  const sourceFileService = new SourceFileService({ settings, sourceFiles });
  const backgroundMessages: unknown[] = [];
  const generateFillCalls: unknown[] = [];
  const fillRequests: MessageRouterDeps['fillRequests'] = {
    generateFills: async (fields) => {
      generateFillCalls.push(fields);
      return [];
    },
    getReadiness: async () => ({ ready: true, missing: [] }),
  };
  const router = new MessageRouter({
    settings,
    profiles,
    sourceFiles,
    sourceFileService,
    fillRequests,
  });
  const api: OptionsBrowserApi = {
    runtime: {
      sendMessage: async (message) => {
        backgroundMessages.push(message);
        return router.handle(message);
      },
    },
  };
  return {
    api,
    storage,
    session,
    settings,
    profiles,
    sourceFiles,
    backgroundMessages,
    generateFillCalls,
  };
}
