import { describe, expect, it } from 'vitest';
import {
  MAX_SOURCE_FILE_BYTES,
  SourceFileValidator,
} from '../../src/shared/SourceFileValidator';

const validator = new SourceFileValidator();
const encoder = new TextEncoder();

describe('SourceFileValidator', () => {
  it('accepts all supported extensions case-insensitively and decodes UTF-8 text', () => {
    for (const name of ['notes.txt', 'README.MD', 'data.csv', 'form.JSON']) {
      const bytes = encoder.encode('héllo ✓');
      const result = validator.validate(name, bytes);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.text).toBe('héllo ✓');
        expect(result.size).toBe(bytes.byteLength);
        expect(result.extension).toBe(name.slice(name.lastIndexOf('.')).toLowerCase());
      }
    }
  });

  it('allows a file exactly at the 1 MiB limit and rejects a larger file before reading', () => {
    expect(validator.validateBeforeRead('limit.txt', MAX_SOURCE_FILE_BYTES).ok).toBe(true);

    const tooLarge = validator.validateBeforeRead('limit.txt', MAX_SOURCE_FILE_BYTES + 1);
    expect(tooLarge.ok).toBe(false);
    if (!tooLarge.ok) {
      expect(tooLarge.field).toBe('size');
      expect(tooLarge.message).toContain('1 MiB');
    }

    const oversizedBytes = new Uint8Array(MAX_SOURCE_FILE_BYTES + 1);
    expect(validator.validate('limit.txt', oversizedBytes).ok).toBe(false);
  });

  it('rejects unsupported or missing extensions', () => {
    for (const name of ['resume.pdf', 'archive.zip', 'notes', 'trailing.']) {
      const result = validator.validateBeforeRead(name, 10);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.field).toBe('name');
        expect(result.message).toContain('Unsupported file type');
      }
    }
    expect(validator.validate('resume.pdf', encoder.encode('text')).ok).toBe(false);
  });

  it('rejects bytes that are not valid UTF-8', () => {
    const invalid = new Uint8Array([0x66, 0x6f, 0x80, 0xff]);
    const result = validator.validate('broken.txt', invalid);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.field).toBe('content');
      expect(result.message).toContain('UTF-8');
    }

    const decodeResult = validator.decodeUtf8(new Uint8Array([0xc3, 0x28]));
    expect(decodeResult.ok).toBe(false);
  });

  it('reports non-finite or negative sizes as invalid metadata', () => {
    for (const size of [-1, Number.NaN]) {
      const result = validator.validateBeforeRead('notes.txt', size);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.field).toBe('size');
      }
    }
  });
});
