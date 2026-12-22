// @vitest-environment jsdom
import { ErrorCode } from '@onlinedars/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import type { LessonMaterialView } from '@/lib/api/learning-types';
import { renderWithProviders } from '@/test/render';
import { decodeText } from './DocumentViewer';
import { LessonMaterial } from './LessonMaterials';

const media = vi.hoisted(() => ({ getDocumentStatus: vi.fn(), startMediaSession: vi.fn() }));
vi.mock('@/lib/api/media', () => media);
// Drawing needs a real browser: e2e/cabinet/document.spec.ts covers it.
vi.mock('./PdfPages', async (original) => ({
  ...(await original<typeof import('./PdfPages')>()),
  PdfPages: ({ url }: { url: string }) => <div data-testid="pdf">{url}</div>,
}));

const URL_ = '/api/v1/media/materials/m1/document';
const material: LessonMaterialView = {
  id: 'm1',
  type: 'FILE',
  title: 'Konspekt',
  content: null,
  fileUrl: 'https://x.uz/api/v1/files/2026/12/a.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 2048,
  videoUrl: null,
  videoStreamUrl: null,
  documentUrl: URL_,
  position: 0,
};
const open = () => userEvent.click(screen.getByRole('button', { name: 'Ochish' }));

beforeEach(() => {
  vi.resetAllMocks();
  media.startMediaSession.mockResolvedValue({ expiresAt: '', renewAfterSeconds: 600 });
});
afterEach(() => vi.unstubAllGlobals());

describe('lesson file', () => {
  it('opens in the page on click, after the media cookie is set, and closes again', async () => {
    media.getDocumentStatus.mockResolvedValue({ state: 'READY', kind: 'PDF' });
    renderWithProviders(<LessonMaterial material={material} />);
    expect(media.startMediaSession).not.toHaveBeenCalled();
    await open();
    expect(await screen.findByTestId('pdf')).toHaveTextContent(URL_);
    expect(media.startMediaSession).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(screen.queryByTestId('pdf')).toBeNull();
  });

  it('the only file of a lesson is open from the start', async () => {
    media.getDocumentStatus.mockResolvedValue({ state: 'READY', kind: 'PDF' });
    renderWithProviders(<LessonMaterial material={material} openFile />);
    expect(await screen.findByTestId('pdf')).toBeInTheDocument();
  });

  it('a file that can only be downloaded (.zip) stays a download link', () => {
    renderWithProviders(<LessonMaterial material={{ ...material, documentUrl: null }} openFile />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('link')).toHaveAttribute('href', material.fileUrl);
  });

  it('waits while an Office file is being converted, then shows it', async () => {
    media.getDocumentStatus
      .mockResolvedValueOnce({ state: 'PREPARING', kind: 'PDF' })
      .mockResolvedValue({ state: 'READY', kind: 'PDF' });
    renderWithProviders(<LessonMaterial material={material} openFile />);
    expect(await screen.findByText(/tayyorlanmoqda/)).toBeInTheDocument();
    expect(await screen.findByTestId('pdf', {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it('offers the download when the file could not be converted', async () => {
    media.getDocumentStatus.mockResolvedValue({ state: 'FAILED', kind: 'PDF' });
    renderWithProviders(<LessonMaterial material={material} openFile />);
    expect(await screen.findByRole('alert')).toHaveTextContent("ochib bo'lmadi");
    expect(screen.getByText('Yuklab olish')).toHaveAttribute('href', material.fileUrl);
  });

  it('without access it says so and shows nothing', async () => {
    media.getDocumentStatus.mockRejectedValue(new ApiError(403, ErrorCode.NOT_ENROLLED, 'no'));
    renderWithProviders(<LessonMaterial material={material} openFile />);
    expect(await screen.findByRole('alert')).toHaveTextContent('ruxsat kerak');
  });

  it('an expired cookie is renewed once', async () => {
    media.getDocumentStatus
      .mockRejectedValueOnce(new ApiError(401, ErrorCode.UNAUTHORIZED, 'expired'))
      .mockResolvedValue({ state: 'READY', kind: 'PDF' });
    renderWithProviders(<LessonMaterial material={material} openFile />);
    expect(await screen.findByTestId('pdf')).toBeInTheDocument();
    expect(media.startMediaSession).toHaveBeenCalledTimes(2);
  });

  it('full screen ends with Escape', async () => {
    media.getDocumentStatus.mockResolvedValue({ state: 'READY', kind: 'TEXT' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('salom')),
    );
    renderWithProviders(<LessonMaterial material={material} openFile />);
    expect(await screen.findByText('salom')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: "To'liq ekran" }));
    const body = screen.getByTestId('document-body');
    expect(body).toHaveAttribute('data-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body).toHaveAttribute('data-expanded', 'false'));
  });
});

describe('decodeText', () => {
  it('reads UTF-8 and falls back to windows-1251', () => {
    const utf8 = new TextEncoder().encode("O'zbek Привет");
    expect(decodeText(utf8.buffer as ArrayBuffer)).toBe("O'zbek Привет");
    expect(decodeText(new Uint8Array([0xcf, 0xf0, 0xe8]).buffer)).toBe('При');
  });
});
