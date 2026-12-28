export const ALLOWED_SOURCE_EXTENSIONS = ['.txt', '.md', '.csv', '.json'] as const;

export const MAX_SOURCE_FILE_BYTES = 1024 * 1024;

export type SourceFileField = 'name' | 'size' | 'content';

export type ValidationFailure = {
  ok: false;
  field: SourceFileField;
  message: string;
};

export type MetadataValidationResult =
  | { ok: true; extension: string }
  | ValidationFailure;

export type ContentValidationResult =
  | { ok: true; extension: string; size: number; text: string }
  | ValidationFailure;

export class SourceFileValidator {
  validateBeforeRead(name: string, size: number): MetadataValidationResult {
    const extension = this.extensionOf(name);
    if (!this.isSupportedExtension(extension)) {
      return {
        ok: false,
        field: 'name',
        message: `Unsupported file type "${extension || 'unknown'}". Use TXT, MD, CSV, or JSON.`,
      };
    }
    if (!Number.isFinite(size) || size < 0) {
      return { ok: false, field: 'size', message: 'The file size could not be determined.' };
    }
    if (size > MAX_SOURCE_FILE_BYTES) {
      return {
        ok: false,
        field: 'size',
        message: 'File is too large. The maximum size is 1 MiB.',
      };
    }
    return { ok: true, extension };
  }

  validate(name: string, bytes: Uint8Array): ContentValidationResult {
    const metadata = this.validateBeforeRead(name, bytes.byteLength);
    if (!metadata.ok) {
      return metadata;
    }
    const decoded = this.decodeUtf8(bytes);
    if (!decoded.ok) {
      return decoded;
    }
    return {
      ok: true,
      extension: metadata.extension,
      size: bytes.byteLength,
      text: decoded.text,
    };
  }

  decodeUtf8(bytes: Uint8Array): { ok: true; text: string } | ValidationFailure {
    try {
      const decoder = new TextDecoder('utf-8', { fatal: true });
      return { ok: true, text: decoder.decode(bytes) };
    } catch {
      return {
        ok: false,
        field: 'content',
        message: 'File is not valid UTF-8 text.',
      };
    }
  }

  extensionOf(name: string): string {
    const trimmed = name.trim().toLowerCase();
    const lastDot = trimmed.lastIndexOf('.');
    if (lastDot <= 0 || lastDot === trimmed.length - 1) {
      return '';
    }
    return trimmed.slice(lastDot);
  }

  isSupportedExtension(extension: string): boolean {
    return (ALLOWED_SOURCE_EXTENSIONS as readonly string[]).includes(extension);
  }
}
