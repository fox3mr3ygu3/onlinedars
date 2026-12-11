import type { StorageService } from '../../files/storage/storage.service';
import { CertificateStorage } from './certificate-storage';

/**
 * Certificate PDFs on the platform storage (`STORAGE_DRIVER`: local disk, S3/MinIO or memory),
 * under private `certificates/…` keys, so PDFs work wherever uploads work.
 */
export class StorageCertificateStorage extends CertificateStorage {
  constructor(private readonly storage: StorageService) {
    super();
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.storage.put(key, body, contentType);
  }

  async get(key: string): Promise<Buffer> {
    const obj = await this.storage.get(key);
    if (!obj) throw new Error(`Object not found: ${key}`);
    return obj.body;
  }
}
