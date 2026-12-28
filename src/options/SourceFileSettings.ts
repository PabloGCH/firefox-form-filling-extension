import type { BackgroundRequest } from '../shared/contracts';
import type { OptionsBrowserApi } from './OptionsBrowserApi';
import { SourceFileUploadReader } from './SourceFileUploadReader';

export type SourceFileCommandResult =
  | { ok: true; response: unknown }
  | { ok: false; message: string };

export class SourceFileSettings {
  constructor(
    private readonly api: OptionsBrowserApi,
    private readonly reader: SourceFileUploadReader = new SourceFileUploadReader(),
  ) {}

  async upload(file: File): Promise<SourceFileCommandResult> {
    const readResult = await this.reader.read(file);
    if (!readResult.ok) {
      return readResult;
    }
    return this.send(
      { type: 'saveSourceFile', name: readResult.name, content: readResult.content },
      'Could not save the source file.',
    );
  }

  async delete(sourceId: string): Promise<SourceFileCommandResult> {
    return this.send(
      { type: 'deleteSourceFile', sourceId },
      'Could not delete the source file.',
    );
  }

  private async send(
    message: BackgroundRequest,
    fallback: string,
  ): Promise<SourceFileCommandResult> {
    try {
      return { ok: true, response: await this.api.runtime.sendMessage(message) };
    } catch {
      return { ok: false, message: fallback };
    }
  }
}
