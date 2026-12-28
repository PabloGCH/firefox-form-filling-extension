import type { SourceFileMetadata } from '../shared/contracts';
import { AppError } from '../shared/errors';
import type { SettingsRepository } from '../shared/SettingsRepository';
import type { SourceFileRepository } from '../shared/SourceFileRepository';
import { SourceFileValidator } from '../shared/SourceFileValidator';

export interface SourceFileServiceOptions {
  settings: Pick<SettingsRepository, 'getActiveSourceId' | 'setActiveSourceId'>;
  sourceFiles: Pick<SourceFileRepository, 'save' | 'delete' | 'has'>;
  validator?: SourceFileValidator;
  idGenerator?: () => string;
  now?: () => string;
}

export class SourceFileService {
  private readonly settings: SourceFileServiceOptions['settings'];
  private readonly sourceFiles: SourceFileServiceOptions['sourceFiles'];
  private readonly validator: SourceFileValidator;
  private readonly idGenerator: () => string;
  private readonly now: () => string;

  constructor(options: SourceFileServiceOptions) {
    this.settings = options.settings;
    this.sourceFiles = options.sourceFiles;
    this.validator = options.validator ?? new SourceFileValidator();
    this.idGenerator = options.idGenerator ?? (() => crypto.randomUUID());
    this.now = options.now ?? (() => new Date().toISOString());
  }

  async saveSourceFile(name: string, content: string): Promise<void> {
    const bytes = new TextEncoder().encode(content);
    const validation = this.validator.validate(name, bytes);
    if (!validation.ok) {
      throw new AppError('validation', validation.message, {
        fieldErrors: { [validation.field]: validation.message },
      });
    }

    const metadata: SourceFileMetadata = {
      id: this.idGenerator(),
      name,
      extension: validation.extension,
      size: validation.size,
      uploadedAt: this.now(),
    };

    let saved = false;
    try {
      await this.sourceFiles.save(metadata, validation.text);
      saved = true;
      await this.settings.setActiveSourceId(metadata.id);
    } catch {
      if (saved) {
        try {
          await this.sourceFiles.delete(metadata.id);
        } catch {
          // The save error is reported below; rollback failure has no better recovery.
        }
      }
      throw new AppError(
        'storage',
        'Could not save the source file. Session storage may be full or unavailable.',
      );
    }
  }

  async deleteSourceFile(sourceId: string): Promise<void> {
    if (!(await this.sourceFiles.has(sourceId))) {
      throw new AppError('not-found', 'Source file was not found.');
    }
    try {
      await this.sourceFiles.delete(sourceId);
      if ((await this.settings.getActiveSourceId()) === sourceId) {
        await this.settings.setActiveSourceId(null);
      }
    } catch {
      throw new AppError('storage', 'Could not delete the source file.');
    }
  }
}
