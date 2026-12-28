import { MAX_PROFILE_IMPORT_BYTES } from '../shared/ProfileImportParser';

export type ProfileImportFileResult =
  | { ok: true; content: string }
  | { ok: false; message: string };

export class ProfileImportFileReader {
  async read(file: File): Promise<ProfileImportFileResult> {
    if (!file.name.toLowerCase().endsWith('.json')) {
      return { ok: false, message: 'Choose a .json profile file.' };
    }
    if (file.size > MAX_PROFILE_IMPORT_BYTES) {
      return { ok: false, message: 'Profile file must be 1 MiB or smaller.' };
    }

    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      return { ok: false, message: 'Could not read the selected profile file.' };
    }
    if (bytes.byteLength > MAX_PROFILE_IMPORT_BYTES) {
      return { ok: false, message: 'Profile file must be 1 MiB or smaller.' };
    }

    try {
      const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return { ok: true, content };
    } catch {
      return { ok: false, message: 'Profile file is not valid UTF-8.' };
    }
  }
}
