import { SourceFileValidator } from '../shared/SourceFileValidator';

export type SourceFileUploadReadResult =
  | { ok: true; name: string; content: string }
  | { ok: false; message: string };

export class SourceFileUploadReader {
  constructor(private readonly validator: SourceFileValidator = new SourceFileValidator()) {}

  async read(file: File): Promise<SourceFileUploadReadResult> {
    const metadataValidation = this.validator.validateBeforeRead(file.name, file.size);
    if (!metadataValidation.ok) {
      return { ok: false, message: metadataValidation.message };
    }

    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return { ok: false, message: 'Could not read the selected file.' };
    }

    const validation = this.validator.validate(file.name, bytes);
    if (!validation.ok) {
      return { ok: false, message: validation.message };
    }
    return { ok: true, name: file.name, content: validation.text };
  }
}
