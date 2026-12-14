// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import type { LessonMaterialView } from '@/lib/api/learning-types';
import { LessonMaterial } from './LessonMaterials';
import { ProtectedVideo } from './ProtectedVideo';

const media = vi.hoisted(() => ({ startMediaSession: vi.fn(), getVideoStatus: vi.fn() }));
vi.mock('@/lib/api/media', () => media);

const SRC = '/api/v1/media/materials/m1';

beforeEach(() => {
  media.startMediaSession
    .mockReset()
    .mockResolvedValue({ expiresAt: new Date().toISOString(), renewAfterSeconds: 600 });
  media.getVideoStatus.mockReset().mockRejectedValue(new Error('404'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('ProtectedVideo', () => {
  it('sets the media cookie first, then plays the stream URL without a download button', async () => {
    renderWithProviders(<ProtectedVideo src={SRC} title="Dars" />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    const video = await screen.findByTestId('protected-video');
    expect(media.startMediaSession).toHaveBeenCalledTimes(1);
    expect(video).toHaveAttribute('src', SRC);
    expect(video).toHaveAttribute('controlsList', 'nodownload');
  });

  it('renews the cookie every renewAfterSeconds while the page is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderWithProviders(<ProtectedVideo src={SRC} />);
    await screen.findByTestId('protected-video');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600_000);
    });
    expect(media.startMediaSession).toHaveBeenCalledTimes(2);
  });

  it('after a failed request it renews once and reloads; a second failure shows a message', async () => {
    renderWithProviders(<ProtectedVideo src={SRC} />);
    fireEvent.error(await screen.findByTestId('protected-video'));
    await waitFor(() => expect(media.startMediaSession).toHaveBeenCalledTimes(2));
    fireEvent.error(await screen.findByTestId('protected-video'));
    expect(await screen.findByText(/kirish huquqi kerak/)).toBeInTheDocument();
  });

  it('offers the qualities; one that does not play is replaced by another', async () => {
    media.getVideoStatus.mockResolvedValue({ source: 1080, qualities: [480, 720], state: 'READY' });
    renderWithProviders(<ProtectedVideo src={SRC} />);
    const video = await screen.findByTestId('protected-video');
    expect(video).toHaveAttribute('src', `${SRC}?q=720`);
    expect(media.getVideoStatus).toHaveBeenCalledWith(SRC);
    fireEvent.error(video);
    await waitFor(() => expect(media.startMediaSession).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId('protected-video')).not.toBe(video));
    fireEvent.error(screen.getByTestId('protected-video'));
    await waitFor(() =>
      expect(screen.getByTestId('protected-video')).toHaveAttribute('src', `${SRC}?q=480`),
    );
  });

  it('a visitor without a session still gets the player (free-preview videos are public)', async () => {
    media.startMediaSession.mockRejectedValue(new Error('401'));
    renderWithProviders(<ProtectedVideo src={SRC} />);
    expect(await screen.findByTestId('protected-video')).toHaveAttribute('src', SRC);
  });
});

describe('LessonMaterial VIDEO', () => {
  const base: LessonMaterialView = {
    id: 'm1',
    type: 'VIDEO',
    title: 'Kirish',
    content: null,
    fileUrl: null,
    mimeType: 'video/mp4',
    sizeBytes: 100,
    videoUrl: null,
    videoStreamUrl: SRC,
    documentUrl: null,
    position: 1,
  };

  it('an uploaded video uses the protected player', async () => {
    renderWithProviders(<LessonMaterial material={base} />);
    expect(await screen.findByTestId('protected-video')).toHaveAttribute('src', SRC);
  });

  it('a YouTube link still embeds, and nothing calls the media session', () => {
    renderWithProviders(
      <LessonMaterial
        material={{ ...base, videoStreamUrl: null, videoUrl: 'https://youtu.be/dQw4w9WgXcQ' }}
      />,
    );
    expect(document.querySelector('iframe')).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    );
    expect(media.startMediaSession).not.toHaveBeenCalled();
  });
});
