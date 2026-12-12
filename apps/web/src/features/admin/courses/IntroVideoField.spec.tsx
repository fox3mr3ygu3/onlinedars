// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAdmin } from '../test-utils';
import { isUploadedVideoUrl } from './courseFormModel';
import { IntroVideoField } from './IntroVideoField';

const api = vi.hoisted(() => ({ uploadIntroVideo: vi.fn() }));
vi.mock('@/lib/api/admin/content', () => api);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const URL_ = 'http://localhost:4000/api/v1/files/2026/12/0123456789abcdef0123456789abcdef.mp4';
const YOUTUBE = 'https://www.youtube.com/watch?v=abc';

const onChange = vi.fn();
const onBusyChange = vi.fn();
function Harness({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <IntroVideoField
      value={value}
      onChange={(v) => {
        onChange(v);
        setValue(v);
      }}
      onBusyChange={onBusyChange}
    />
  );
}

beforeEach(() => {
  for (const f of [api.uploadIntroVideo, onChange, onBusyChange]) f.mockReset();
});

describe('IntroVideoField', () => {
  it('tells uploaded videos from links', () => {
    expect(isUploadedVideoUrl(URL_)).toBe(true);
    expect(isUploadedVideoUrl(YOUTUBE)).toBe(false);
    expect(isUploadedVideoUrl('https://cdn.example.com/intro.mp4')).toBe(false);
  });

  it('uploads a file from the computer, stores its URL and reports being busy', async () => {
    api.uploadIntroVideo.mockResolvedValue({ url: URL_, originalName: 'a.mp4', sizeBytes: 2048 });
    renderAdmin(<Harness />);
    const file = new File([new Uint8Array(16)], 'a.mp4', { type: 'video/mp4' });
    fireEvent.change(screen.getByTestId('video-file-input'), { target: { files: [file] } });
    expect(await screen.findByTestId('uploaded-video')).toHaveTextContent('a.mp4');
    expect(onChange).toHaveBeenCalledWith(URL_);
    expect(screen.getByTestId('intro-video-preview')).toHaveAttribute('src', URL_);
    await waitFor(() => expect(onBusyChange.mock.calls).toEqual([[true], [false]]));
  });

  it('opens a saved link in link mode and keeps it when the source is switched', async () => {
    const user = userEvent.setup();
    renderAdmin(<Harness initial={YOUTUBE} />);
    expect(screen.getByRole('textbox')).toHaveValue(YOUTUBE);
    await user.click(screen.getByRole('radio', { name: 'Fayl yuklash' }));
    expect(screen.getByTestId('video-file-input')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});
