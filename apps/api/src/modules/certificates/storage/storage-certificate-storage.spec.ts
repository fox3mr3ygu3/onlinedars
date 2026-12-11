import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { LocalDiskStorageService } from '../../files/storage/local-disk-storage.service';
import { MemoryStorageService } from '../../files/storage/memory-storage.service';
import { assertValidKey, CERTIFICATE_KEY_RE } from '../../files/storage/storage.service';
import { generateCertificatePublicId } from '../certificate-id';
import { certificatePdfKey } from './certificate-storage';
import { StorageCertificateStorage } from './storage-certificate-storage';

const PDF = Buffer.from('%PDF-1.7\ncertificate');

describe('certificate PDF keys', () => {
  it('accepts keys built from generated certificate IDs', () => {
    for (let i = 0; i < 50; i++) {
      const key = certificatePdfKey(generateCertificatePublicId());
      expect(key).toMatch(CERTIFICATE_KEY_RE);
      expect(() => assertValidKey(key)).not.toThrow();
    }
  });

  it('refuses anything else under certificates/', () => {
    for (const key of [
      'certificates/../uploads/x.pdf',
      'certificates/OD-AAAA-BBBB-CCCC.exe',
      'certificates/od-aaaa-bbbb-cccc.pdf',
      'certificates/OD-AAAA-BBBB.pdf',
    ]) {
      expect(() => assertValidKey(key)).toThrow();
    }
  });
});

describe('StorageCertificateStorage', () => {
  const key = certificatePdfKey('OD-7K2M-Q9XD-4HPT');

  it('round-trips a PDF through the memory driver', async () => {
    const storage = new StorageCertificateStorage(new MemoryStorageService());
    await storage.put(key, PDF, 'application/pdf');
    expect(await storage.get(key)).toEqual(PDF);
  });

  it('throws for a PDF that was never stored', async () => {
    const storage = new StorageCertificateStorage(new MemoryStorageService());
    await expect(storage.get(key)).rejects.toThrow(/not found/i);
  });

  let dir: string | undefined;
  afterAll(async () => dir && rm(dir, { recursive: true, force: true }));

  it('stores PDFs on local disk, readable by a second instance (API + worker)', async () => {
    dir = await mkdtemp(join(tmpdir(), 'od-cert-'));
    const worker = new StorageCertificateStorage(
      new LocalDiskStorageService(dir, 'http://api/files'),
    );
    const api = new StorageCertificateStorage(new LocalDiskStorageService(dir, 'http://api/files'));
    await worker.put(key, PDF, 'application/pdf');
    expect(await api.get(key)).toEqual(PDF);
  });
});
