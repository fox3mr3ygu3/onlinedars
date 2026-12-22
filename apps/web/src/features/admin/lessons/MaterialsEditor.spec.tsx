// @vitest-environment jsdom
import { LessonMaterialType, lessonMaterialInputSchema } from '@onlinedars/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAdmin } from '../test-utils';
import { toMaterialInput } from './MaterialDialog';
import { MaterialsEditor } from './MaterialsEditor';

const api = vi.hoisted(() => ({
  listMaterials: vi.fn(),
  createMaterial: vi.fn(),
  updateMaterial: vi.fn(),
  deleteMaterial: vi.fn(),
  uploadVideo: vi.fn(),
  uploadFile: vi.fn(),
}));
vi.mock('@/lib/api/admin/content', () => api);
vi.mock('@/lib/api/media', () => ({
  startMediaSession: vi.fn(async () => ({ expiresAt: '', renewAfterSeconds: 600 })),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('./RichTextEditor', () => ({ RichTextEditor: () => null }));

const KEY = 'videos/2026/12/0123456789abcdef0123456789abcdef.mp4';
const draft = {
  type: LessonMaterialType.VIDEO,
  title: 'Kirish',
  content: '',
  fileUrl: '',
  fileKey: '',
  mimeType: 'video/mp4',
  sizeBytes: 1234,
  videoUrl: 'https://youtu.be/x',
  videoSource: 'upload' as const,
  videoKey: KEY,
  videoName: 'kirish.mp4',
  videoStreamUrl: '',
};

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  api.listMaterials.mockResolvedValue([]);
  api.createMaterial.mockResolvedValue({});
});

describe('toMaterialInput (VIDEO)', () => {
  it('an uploaded video sends the private key with its size, not the link', () => {
    const input = toMaterialInput(draft);
    expect(input).toMatchObject({
      videoKey: KEY,
      videoUrl: null,
      mimeType: 'video/mp4',
      sizeBytes: 1234,
    });
    expect(lessonMaterialInputSchema.safeParse(input).success).toBe(true);
  });

  it('a link sends only the link', () => {
    const input = toMaterialInput({ ...draft, videoSource: 'link' });
    expect(input).toMatchObject({
      videoUrl: 'https://youtu.be/x',
      videoKey: null,
      sizeBytes: null,
    });
  });

  it('upload mode without a file is invalid', () => {
    const input = toMaterialInput({ ...draft, videoKey: '' });
    expect(lessonMaterialInputSchema.safeParse(input).success).toBe(false);
  });
});

describe('MaterialsEditor video upload', () => {
  it('uploads a video with progress and saves it as a private video material', async () => {
    const user = userEvent.setup();
    api.uploadVideo.mockImplementation(async (_f: File, onProgress?: (n: number) => void) => {
      onProgress?.(0.5);
      return { key: KEY, mimeType: 'video/mp4', sizeBytes: 2048, originalName: 'kirish.mp4' };
    });
    renderAdmin(<MaterialsEditor lessonId="l1" />);
    await user.click(await screen.findByRole('button', { name: /Material qo'shish/i }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'VIDEO' } });

    const file = new File([new Uint8Array(16)], 'kirish.mp4', { type: 'video/mp4' });
    fireEvent.change(screen.getByTestId('video-file-input'), { target: { files: [file] } });
    expect(await screen.findByTestId('uploaded-video')).toHaveTextContent('kirish.mp4');
    expect(api.uploadVideo).toHaveBeenCalledWith(file, expect.any(Function));

    await user.click(screen.getByRole('button', { name: /Saqlash/i }));
    await waitFor(() => expect(api.createMaterial).toHaveBeenCalled());
    expect(api.createMaterial.mock.calls[0]![1]).toMatchObject({
      type: 'VIDEO',
      videoKey: KEY,
      videoUrl: null,
      sizeBytes: 2048,
    });
  });

  it('refuses a non-video file before uploading', async () => {
    const user = userEvent.setup();
    renderAdmin(<MaterialsEditor lessonId="l1" />);
    await user.click(await screen.findByRole('button', { name: /Material qo'shish/i }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'VIDEO' } });
    const file = new File(['x'], 'x.avi', { type: 'video/x-msvideo' });
    fireEvent.change(screen.getByTestId('video-file-input'), { target: { files: [file] } });
    expect(api.uploadVideo).not.toHaveBeenCalled();
  });
});
