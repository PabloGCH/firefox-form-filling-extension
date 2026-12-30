import type { BackgroundResponse, BootstrapData } from '../shared/contracts';
import { toErrorPayload } from '../shared/errors';
import type { SettingsRepository } from '../shared/SettingsRepository';
import type { SourceFileRepository } from '../shared/SourceFileRepository';
import { parseBackgroundRequest } from './BackgroundRequestParser';
import type { FillRequestService } from './FillRequestService';
import type { ProfileService } from './ProfileService';
import type { SourceFileService } from './SourceFileService';

export interface MessageRouterDeps {
  settings: Pick<SettingsRepository, 'reconcileActiveSource' | 'reconcileActiveModel'>;
  profiles: Pick<
    ProfileService,
    'listProfiles' | 'saveProfile' | 'importProfiles' | 'deleteProfile'
  >;
  sourceFiles: Pick<SourceFileRepository, 'list'>;
  sourceFileService: Pick<SourceFileService, 'saveSourceFile' | 'deleteSourceFile'>;
  fillRequests: Pick<FillRequestService, 'generateFills' | 'getReadiness'>;
}

export class MessageRouter {
  constructor(private readonly deps: MessageRouterDeps) {}

  async handle(raw: unknown): Promise<BackgroundResponse<unknown>> {
    try {
      const request = parseBackgroundRequest(raw);
      switch (request.type) {
        case 'getBootstrap':
          return { ok: true, data: await this.buildBootstrap() };
        case 'saveProfile':
          await this.deps.profiles.saveProfile(request.input);
          return { ok: true, data: await this.buildBootstrap() };
        case 'importProfiles':
          await this.deps.profiles.importProfiles(request.content);
          return { ok: true, data: await this.buildBootstrap() };
        case 'deleteProfile':
          await this.deps.profiles.deleteProfile(request.profileId);
          return { ok: true, data: await this.buildBootstrap() };
        case 'saveSourceFile':
          await this.deps.sourceFileService.saveSourceFile(request.name, request.content);
          return { ok: true, data: await this.buildBootstrap() };
        case 'deleteSourceFile':
          await this.deps.sourceFileService.deleteSourceFile(request.sourceId);
          return { ok: true, data: await this.buildBootstrap() };
        case 'getFillReadiness':
          return { ok: true, data: await this.deps.fillRequests.getReadiness() };
        case 'generateFills':
          return {
            ok: true,
            data: await this.deps.fillRequests.generateFills(request.fields),
          };
      }
    } catch (error) {
      return { ok: false, error: toErrorPayload(error) };
    }
  }

  private async buildBootstrap(): Promise<BootstrapData> {
    const files = await this.deps.sourceFiles.list();
    const profiles = await this.deps.profiles.listProfiles();
    const activeSourceId = await this.deps.settings.reconcileActiveSource(
      files.map((file) => file.id),
    );
    const activeModelId = await this.deps.settings.reconcileActiveModel(
      profiles.map((profile) => profile.id),
    );
    return {
      files,
      activeSourceId,
      profiles,
      activeModelId,
    };
  }
}
