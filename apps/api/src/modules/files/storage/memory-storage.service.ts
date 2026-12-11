import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import {
  assertValidKey,
  type ByteRange,
  type ObjectInfo,
  StorageService,
  type StoredObject,
} from './storage.service';

/** In-memory storage for tests. */
export class MemoryStorageService extends StorageService {
  readonly driver = 'memory' as const;
  readonly objects = new Map<string, StoredObject>();

  constructor(private readonly baseUrl = 'http://localhost:4000/api/v1/files') {
    super();
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    assertValidKey(key);
    this.objects.set(key, { body: Buffer.from(body), contentType });
  }

  async get(key: string): Promise<StoredObject | null> {
    assertValidKey(key);
    return this.objects.get(key) ?? null;
  }

  async delete(key: string): Promise<void> {
    assertValidKey(key);
    this.objects.delete(key);
  }

  publicUrl(key: string): string {
    return `${this.baseUrl}/${key.replace(/^uploads\//, '')}`;
  }

  async putFile(key: string, filePath: string, contentType: string): Promise<void> {
    await this.put(key, await readFile(filePath), contentType);
  }

  async stat(key: string): Promise<ObjectInfo | null> {
    assertValidKey(key);
    const o = this.objects.get(key);
    return o ? { size: o.body.length, contentType: o.contentType } : null;
  }

  async readRange(key: string, range: ByteRange): Promise<Readable> {
    assertValidKey(key);
    const o = this.objects.get(key);
    if (!o) throw new Error(`Missing object: ${key}`);
    return Readable.from([o.body.subarray(range.start, range.end + 1)]);
  }
}
