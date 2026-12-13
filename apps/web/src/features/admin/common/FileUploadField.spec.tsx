// @vitest-environment jsdom
import { uploadFieldsSchema } from '@onlinedars/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAdmin } from '../test-utils';
import { FileUploadField } from './controls';

// Mock only the HTTP layer, so the form that would really be sent is checked.
const http = vi.hoisted(() => ({
  adminFetch: vi.fn(),
  adminUpload: vi.fn(),
  adminUploadWithProgress: vi.fn(),
  qs: vi.fn(),
}));
vi.mock('@/lib/api/admin/http', () => http);
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const URL_ = 'http://localhost:4000/api/v1/files/2026/12/0123456789abcdef0123456789abcdef.png';

beforeEach(() => {
  http.adminUpload.mockReset().mockResolvedValue({ url: URL_ });
});

describe('FileUploadField', () => {
  it.each([
    { image: true, purpose: 'IMAGE', file: new File(['x'], 'cover.png', { type: 'image/png' }) },
    {
      image: false,
      purpose: 'FILE',
      file: new File(['x'], 'notes.pdf', { type: 'application/pdf' }),
    },
  ])('sends a purpose the API accepts: $purpose', async ({ image, purpose, file }) => {
    const onChange = vi.fn();
    renderAdmin(<FileUploadField label="Muqova" image={image} value="" onChange={onChange} />);
    await userEvent.upload(screen.getByLabelText('Muqova'), file);

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(URL_));
    const [path, form] = http.adminUpload.mock.calls[0] as [string, FormData];
    expect(path).toBe('/admin/files');
    expect((form.get('file') as File).name).toBe(file.name);
    expect(uploadFieldsSchema.parse({ purpose: form.get('purpose') })).toEqual({ purpose });
  });

  it('offers only the image types the API accepts', () => {
    renderAdmin(<FileUploadField label="Muqova" image value="" onChange={vi.fn()} />);
    expect(screen.getByLabelText('Muqova').getAttribute('accept')).toBe(
      'image/jpeg,image/png,image/webp,image/gif',
    );
  });
});
