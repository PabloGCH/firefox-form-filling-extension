import { describe, expect, it } from 'vitest';

function openDatabase(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('items', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

describe('test environment', () => {
  it('provides DOM and IndexedDB globals', async () => {
    document.body.innerHTML = '<p id="smoke">ready</p>';
    expect(document.querySelector('#smoke')?.textContent).toBe('ready');

    const db = await openDatabase('smoke-test');
    expect(db.name).toBe('smoke-test');
    expect(db.objectStoreNames.contains('items')).toBe(true);
    db.close();
  });
});
