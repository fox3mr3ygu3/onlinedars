/**
 * Object storage for certificate PDFs. Production wiring: `StorageCertificateStorage` over the
 * platform `StorageService` (see CertificatesModule); tests use `MemoryCertificateStorage`.
 */
export abstract class CertificateStorage {
  abstract put(key: string, body: Buffer, contentType: string): Promise<void>;
  abstract get(key: string): Promise<Buffer>;
}

/** In-memory storage for tests and local runs without MinIO. */
export class MemoryCertificateStorage extends CertificateStorage {
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    this.objects.set(key, { body, contentType });
  }

  async get(key: string): Promise<Buffer> {
    const o = this.objects.get(key);
    if (!o) throw new Error(`Object not found: ${key}`);
    return o.body;
  }
}

export const certificatePdfKey = (publicId: string) => `certificates/${publicId}.pdf`;
