import type {
  FieldDescriptor,
  FillPrerequisite,
  FillReadiness,
  ModelFillSuggestion,
} from '../shared/contracts';
import { AppError } from '../shared/errors';
import { ModelResponseParser } from '../shared/ModelResponseParser';
import { PromptBuilder } from '../shared/PromptBuilder';
import type { SettingsRepository } from '../shared/SettingsRepository';
import type { SourceFileRepository } from '../shared/SourceFileRepository';
import type { ModelClientFactory } from './ModelClientFactory';
import type { ProfileService } from './ProfileService';

export interface FillRequestServiceDeps {
  settings: Pick<SettingsRepository, 'get'>;
  profiles: Pick<ProfileService, 'listProfiles' | 'getApiKey'>;
  sourceFiles: Pick<SourceFileRepository, 'getContent' | 'has'>;
  clientFactory: Pick<ModelClientFactory, 'create'>;
  promptBuilder?: PromptBuilder;
  responseParser?: ModelResponseParser;
}

export class FillRequestService {
  private readonly promptBuilder: PromptBuilder;
  private readonly responseParser: ModelResponseParser;

  constructor(private readonly deps: FillRequestServiceDeps) {
    this.promptBuilder = deps.promptBuilder ?? new PromptBuilder();
    this.responseParser = deps.responseParser ?? new ModelResponseParser();
  }

  async getReadiness(): Promise<FillReadiness> {
    const settings = await this.deps.settings.get();
    const missing: FillPrerequisite[] = [];
    if (!settings.activeSourceId || !(await this.deps.sourceFiles.has(settings.activeSourceId))) {
      missing.push('source');
    }
    if (!settings.activeModelId) {
      missing.push('model');
    } else {
      const profiles = await this.deps.profiles.listProfiles();
      if (!profiles.some((profile) => profile.id === settings.activeModelId)) {
        missing.push('model');
      }
    }
    return { ready: missing.length === 0, missing };
  }

  async generateFills(fields: FieldDescriptor[]): Promise<ModelFillSuggestion[]> {
    const settings = await this.deps.settings.get();
    if (!settings.activeSourceId) {
      throw new AppError('not-configured', 'Select a source file before filling.');
    }
    if (!settings.activeModelId) {
      throw new AppError('not-configured', 'Select a model profile before filling.');
    }

    const sourceText = await this.deps.sourceFiles.getContent(settings.activeSourceId);
    if (sourceText === null) {
      throw new AppError(
        'not-found',
        'The selected source file is no longer available. Select another file.',
      );
    }

    const profiles = await this.deps.profiles.listProfiles();
    const profile = profiles.find((item) => item.id === settings.activeModelId);
    if (!profile) {
      throw new AppError(
        'not-configured',
        'The selected model profile is no longer available. Select another model.',
      );
    }

    const apiKey = await this.deps.profiles.getApiKey(profile.id);
    const prompt = this.promptBuilder.build(sourceText, fields);
    const provider = this.deps.clientFactory.create(profile);
    const rawResponse = await provider.generate(profile, apiKey, prompt);
    return this.responseParser.parse(rawResponse);
  }
}
