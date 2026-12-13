import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { previewKeyFor, type StorageService } from './storage/storage.service';

const run = promisify(execFile);

/** A large presentation takes 10-30 s; anything longer is a file LibreOffice can't handle. */
const CONVERT_TIMEOUT_MS = 3 * 60_000;

/** Converts `input` to a PDF in `outDir` and returns the PDF's path. Replaced in tests. */
export type OfficeConverter = (input: string, outDir: string) => Promise<string>;

/** LibreOffice without a window. `SOFFICE_PATH` is set in the worker image. */
export const libreOfficeConvert: OfficeConverter = async (input, outDir) => {
  const bin = process.env.SOFFICE_PATH?.trim() || 'soffice';
  await run(
    bin,
    [
      // Its own profile per run: LibreOffice refuses to start twice on the same one.
      `-env:UserInstallation=${pathToFileURL(join(outDir, 'profile')).href}`,
      '--headless',
      '--norestore',
      '--convert-to',
      'pdf',
      '--outdir',
      outDir,
      input,
    ],
    { timeout: CONVERT_TIMEOUT_MS, killSignal: 'SIGKILL', windowsHide: true },
  );
  return join(outDir, `${basename(input, extname(input))}.pdf`);
};

/** Makes the PDF a browser shows for an uploaded Word, PowerPoint or Excel file. */
export class DocumentPreviewService {
  constructor(
    private readonly storage: StorageService,
    private readonly convert: OfficeConverter = libreOfficeConvert,
  ) {}

  /** Returns the key of the PDF; converts only when it does not exist yet. */
  async generate(uploadKey: string): Promise<string> {
    const previewKey = previewKeyFor(uploadKey);
    if (await this.storage.stat(previewKey)) return previewKey;
    const source = await this.storage.get(uploadKey);
    if (!source) throw new Error(`Missing upload: ${uploadKey}`);

    const dir = await mkdtemp(join(tmpdir(), 'onlinedars-preview-'));
    try {
      const input = join(dir, basename(uploadKey));
      await writeFile(input, source.body);
      // LibreOffice exits with 0 even when it could not read the file; then there is no PDF.
      const pdf = await readFile(await this.convert(input, dir));
      await this.storage.put(previewKey, pdf, 'application/pdf');
      return previewKey;
    } finally {
      await rm(dir, { recursive: true, force: true, maxRetries: 3 });
    }
  }
}
