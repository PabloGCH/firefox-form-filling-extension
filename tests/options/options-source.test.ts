import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OptionsController } from '../../src/options/OptionsController';
import type { SourceFileMetadata } from '../../src/shared/contracts';
import { loadOptionsDom, optionsElement } from '../helpers/OptionsDom';
import { createOptionsHarness, type OptionsHarness } from '../helpers/OptionsHarness';

let harness: OptionsHarness;

async function initialize(): Promise<OptionsController> {
  const controller = new OptionsController({ api: harness.api });
  await controller.initialize();
  return controller;
}

function chooseSourceFile(file: File): void {
  const input = optionsElement<HTMLInputElement>('#source-upload-input');
  input.files = [file] as unknown as FileList;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function sourceItems(): HTMLLIElement[] {
  return Array.from(
    optionsElement<HTMLUListElement>('#source-file-list').querySelectorAll<HTMLLIElement>(
      'li',
    ),
  );
}

function metadata(id: string, name: string, size: number): SourceFileMetadata {
  return {
    id,
    name,
    extension: name.slice(name.lastIndexOf('.')),
    size,
    uploadedAt: '2026-12-28T00:00:00.000Z',
  };
}

function deleteButton(sourceId: string): HTMLButtonElement {
  return optionsElement<HTMLButtonElement>(
    `#source-file-list li[data-source-id="${sourceId}"] [data-action="delete-source"]`,
  );
}

beforeEach(() => {
  loadOptionsDom();
  harness = createOptionsHarness();
});

describe('OptionsController source files', () => {
  it('uploads a valid source file, marks it active, and keeps its text out of the DOM', async () => {
    await initialize();
    expect(optionsElement('#source-files-empty').hidden).toBe(false);
    expect(sourceItems()).toHaveLength(0);

    const text = 'Ada Lovelace\nEmail: ada@example.com';
    const file = new File([text], 'details.md', { type: 'text/markdown' });

    chooseSourceFile(file);

    await vi.waitFor(() =>
      expect(optionsElement('#options-status').textContent).toBe('Source file uploaded.'),
    );
    const items = sourceItems();
    expect(items).toHaveLength(1);
    expect(items[0].textContent).toContain('details.md');
    expect(items[0].textContent).toContain(
      `File size: ${new TextEncoder().encode(text).byteLength} bytes`,
    );
    expect(items[0].textContent).toContain('2026-');
    expect(items[0].textContent).toContain('Active source');
    expect(items[0].querySelector('[data-action="delete-source"]')).not.toBeNull();
    expect(optionsElement('#source-files-empty').hidden).toBe(true);
    expect(optionsElement<HTMLInputElement>('#source-upload-input').value).toBe('');

    const stored = await harness.sourceFiles.list();
    expect(stored).toEqual([
      {
        id: expect.any(String),
        name: 'details.md',
        extension: '.md',
        size: new TextEncoder().encode(text).byteLength,
        uploadedAt: expect.any(String),
      },
    ]);
    expect(await harness.sourceFiles.getContent(stored[0].id)).toBe(text);
    expect(await harness.settings.getActiveSourceId()).toBe(stored[0].id);
    expect(document.documentElement.outerHTML).not.toContain('Ada Lovelace');
    expect(optionsElement('#options-status').textContent).not.toContain('Ada Lovelace');
  });

  it('rejects unsupported, oversized, and non-UTF-8 uploads without changing stored files', async () => {
    const existing = metadata('existing', 'existing.txt', 13);
    await harness.sourceFiles.save(existing, 'existing text');
    await harness.settings.setActiveSourceId(existing.id);
    await initialize();
    const status = optionsElement('#options-status');

    chooseSourceFile(new File(['data'], 'script.exe', { type: 'application/octet-stream' }));
    await vi.waitFor(() => expect(status.textContent).toMatch(/unsupported file type/i));

    chooseSourceFile(new File([new Uint8Array(1024 * 1024 + 1)], 'large.txt'));
    await vi.waitFor(() => expect(status.textContent).toMatch(/maximum size is 1 MiB/i));

    chooseSourceFile(new File([new Uint8Array([0xc3, 0x28])], 'broken.txt'));
    await vi.waitFor(() => expect(status.textContent).toMatch(/not valid UTF-8/i));

    expect(status.classList.contains('error')).toBe(true);
    expect(sourceItems()).toHaveLength(1);
    expect(sourceItems()[0].textContent).toContain('existing.txt');
    expect(sourceItems()[0].textContent).toContain('Active source');
    expect(await harness.settings.getActiveSourceId()).toBe(existing.id);
    expect(await harness.sourceFiles.list()).toEqual([existing]);
    expect(
      harness.backgroundMessages.filter(
        (message) => (message as { type?: string }).type === 'saveSourceFile',
      ),
    ).toHaveLength(0);
  });

  it('deletes non-active and active source files with correct active selection', async () => {
    const first = metadata('file-1', 'first.txt', 5);
    const second = metadata('file-2', 'second.txt', 6);
    await harness.sourceFiles.save(first, 'first');
    await harness.sourceFiles.save(second, 'second');
    await harness.settings.setActiveSourceId(second.id);
    await initialize();
    expect(sourceItems()).toHaveLength(2);

    deleteButton('file-1').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
    await vi.waitFor(() =>
      expect(optionsElement('#options-status').textContent).toBe('Source file deleted.'),
    );
    expect(sourceItems()).toHaveLength(1);
    expect(sourceItems()[0].textContent).toContain('second.txt');
    expect(sourceItems()[0].textContent).toContain('Active source');
    expect(await harness.settings.getActiveSourceId()).toBe('file-2');
    expect(await harness.sourceFiles.getContent('file-1')).toBeNull();
    expect(harness.backgroundMessages).toContainEqual({
      type: 'deleteSourceFile',
      sourceId: 'file-1',
    });

    deleteButton('file-2').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true }),
    );
    await vi.waitFor(() => expect(sourceItems()).toHaveLength(0));
    expect(optionsElement('#source-files-empty').hidden).toBe(false);
    expect(await harness.settings.getActiveSourceId()).toBeNull();
    expect(await harness.sourceFiles.getContent('file-2')).toBeNull();
  });

  it('shows storage/quota save errors without exposing content or changing state', async () => {
    await initialize();
    vi.spyOn(harness.sourceFiles, 'save').mockRejectedValueOnce(new Error('Quota exceeded'));
    const secretText = 'sensitive source content';

    chooseSourceFile(new File([secretText], 'notes.txt'));

    const status = optionsElement('#options-status');
    await vi.waitFor(() =>
      expect(status.textContent).toBe(
        'Could not save the source file. Session storage may be full or unavailable.',
      ),
    );
    expect(status.classList.contains('error')).toBe(true);
    expect(sourceItems()).toHaveLength(0);
    expect(await harness.settings.getActiveSourceId()).toBeNull();
    expect(document.documentElement.outerHTML).not.toContain(secretText);
    expect(status.textContent).not.toContain(secretText);
  });
});
