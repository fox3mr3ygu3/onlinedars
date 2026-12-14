// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { formatTime, pickQuality, readPrefs, savePrefs, type VideoSource } from './video-prefs';
import { VideoPlayer } from './VideoPlayer';

const SOURCES: VideoSource[] = [
  { src: '/v', quality: 1080 },
  { src: '/v?q=720', quality: 720 },
  { src: '/v?q=480', quality: 480 },
];
const play = vi.fn(async () => undefined);

beforeEach(() => {
  localStorage.clear();
  window.innerWidth = 1280;
  play.mockClear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});

const video = () => screen.getByTestId<HTMLVideoElement>('player');
const render = (sources = SOURCES, props = {}) =>
  renderWithIntl(<VideoPlayer sources={sources} testId="player" {...props} />);
const openMenu = async (item: RegExp) => {
  await userEvent.click(screen.getByRole('button', { name: 'Sozlamalar' }));
  await userEvent.click(screen.getByRole('menuitem', { name: item }));
};

describe('video preferences', () => {
  it('picks the best quality up to the wanted one, else the lowest', () => {
    expect(pickQuality(SOURCES, 720)?.quality).toBe(720);
    expect(pickQuality(SOURCES, 600)?.quality).toBe(480);
    expect(pickQuality(SOURCES, 360)?.quality).toBe(480);
    expect(pickQuality(SOURCES, null)?.quality).toBe(720);
    window.innerWidth = 375;
    expect(pickQuality(SOURCES, null)?.quality).toBe(480);
    expect(pickQuality([], 720)).toBeUndefined();
  });

  it('survives a broken or unknown saved value', () => {
    expect(savePrefs({ speed: 1.5 })).toEqual({ speed: 1.5, quality: null });
    expect(readPrefs().speed).toBe(1.5);
    localStorage.setItem('od_video', '{"speed":40}');
    expect(readPrefs()).toEqual({ speed: 1, quality: null });
    localStorage.setItem('od_video', 'oops');
    expect(readPrefs()).toEqual({ speed: 1, quality: null });
  });

  it('formats the time', () => {
    expect([0, 754, 3754, NaN].map(formatTime)).toEqual(['0:00', '12:34', '1:02:34', '0:00']);
  });
});

describe('VideoPlayer', () => {
  it('changes the speed and uses it again for the next video', async () => {
    const { unmount } = render();
    await openMenu(/Tezlik/);
    await userEvent.click(screen.getByRole('menuitemradio', { name: '1.5×' }));
    expect(video().playbackRate).toBe(1.5);
    unmount();
    render();
    expect(video().playbackRate).toBe(1.5);
  });

  it('continues from the same second in another quality', async () => {
    render();
    expect(video()).toHaveAttribute('src', '/v?q=720');
    video().currentTime = 65;
    vi.spyOn(video(), 'paused', 'get').mockReturnValue(false);
    await openMenu(/Sifat/);
    expect(screen.getAllByRole('menuitemradio').map((x) => x.textContent)).toEqual([
      '1080p',
      '720p',
      '480p',
    ]);
    expect(screen.getByRole('menuitemradio', { name: '720p' })).toBeChecked();
    await userEvent.click(screen.getByRole('menuitemradio', { name: '480p' }));
    expect(video()).toHaveAttribute('src', '/v?q=480');
    video().currentTime = 0; // a new file starts at 0
    fireEvent.loadedMetadata(video());
    expect(video().currentTime).toBe(65);
    expect(play).toHaveBeenCalledTimes(1);
    expect(readPrefs().quality).toBe(480);
  });

  it('a quality that gets ready while watching does not interrupt', () => {
    const { rerender } = render([{ src: '/v', quality: null }], { preparing: true });
    expect(screen.queryByTestId('video-quality')).not.toBeInTheDocument();
    rerender(<VideoPlayer sources={SOURCES} testId="player" />);
    expect(video()).toHaveAttribute('src', '/v');
    expect(screen.getByTestId('video-quality')).toHaveTextContent('1080p');
  });

  it('offers only the speed when the quality is unknown', async () => {
    render([{ src: '/v', quality: null }], { preparing: true });
    await userEvent.click(screen.getByRole('button', { name: 'Sozlamalar' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(1);
    expect(screen.getByText('Boshqa sifatlar tayyorlanmoqda')).toBeInTheDocument();
  });

  it('works with the keyboard', () => {
    render();
    const player = screen.getByRole('region');
    fireEvent.keyDown(player, { key: ' ' });
    expect(play).toHaveBeenCalledTimes(1);
    Object.defineProperty(video(), 'duration', { value: 100 });
    fireEvent.keyDown(player, { key: 'ArrowRight' });
    expect(video().currentTime).toBe(5);
    fireEvent.keyDown(player, { key: 'm' });
    expect(video().muted).toBe(true);
  });

  it('reports an error with the second to continue from', () => {
    const onError = vi.fn();
    render(SOURCES, { onError });
    video().currentTime = 12;
    fireEvent.error(video());
    expect(onError).toHaveBeenCalledWith(12, SOURCES[1]);
  });
});
