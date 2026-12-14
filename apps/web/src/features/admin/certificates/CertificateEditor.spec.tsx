// @vitest-environment jsdom
import { certificateTemplateInputSchema, defaultCertificateFields } from '@onlinedars/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { imagePageSize, toPageSize } from './certificate-file';
import { moveField } from './CertificateDesigner';
import { CertificateTemplateEditor } from './Certificates';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}));
const content = vi.hoisted(() => ({ listCourses: vi.fn(), uploadFile: vi.fn() }));
const file = vi.hoisted(() => ({ readCertificateFile: vi.fn() }));
vi.mock('@/lib/api/admin/management', () => ({ certificateTemplatesApi: api }));
vi.mock('@/lib/api/admin/content', () => content);
vi.mock('./certificate-file', async (original) => ({ ...(await original<object>()), ...file }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const A4 = { width: 297, height: 210 };
const BG = 'https://x.uz/api/v1/files/2026/12/a.jpg';
const fields = defaultCertificateFields(A4);
const template = {
  id: 't1',
  name: 'GPN',
  html: '<p>{{fullName}}</p>',
  layout: { page: A4, font: 'serif', fields },
  backgroundImageUrl: BG,
  isDefault: false,
  courseCount: 1,
  courseIds: ['c1'],
};
const pdf = new File(['%PDF-1.7'], 'dizayn.pdf', { type: 'application/pdf' });
const save = () => userEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('', { status: 404 })),
  );
  api.list.mockReset().mockResolvedValue([template, { ...template, id: 't2', name: 'Boshqa' }]);
  api.get.mockReset().mockResolvedValue(template);
  api.create.mockReset().mockResolvedValue(template);
  api.update.mockReset().mockResolvedValue(template);
  content.uploadFile.mockReset().mockResolvedValue({ url: BG });
  content.listCourses.mockReset().mockResolvedValue({
    items: [
      { id: 'c1', title: 'GPN kursi', certificateTemplateId: 't1' },
      { id: 'c2', title: 'Kardiologiya', certificateTemplateId: 't2' },
    ],
  });
  file.readCertificateFile
    .mockReset()
    .mockResolvedValue({ image: new File(['x'], 'dizayn.jpg'), page: { width: 210, height: 297 } });
});

describe('page size of the file', () => {
  it('follows the PDF, and A4 for a picture', () => {
    expect(toPageSize(297.04, 209.97)).toEqual({ width: 297, height: 210 });
    expect(imagePageSize(3508, 2480)).toEqual({ width: 297, height: 210 });
    expect(imagePageSize(1000, 2000)).toEqual({ width: 148.5, height: 297 });
    expect(toPageSize(2400, 1200)).toEqual({ width: 1200, height: 600 });
  });
});

describe('moveField', () => {
  const name = fields.find((f) => f.key === 'fullName')!;
  const qr = fields.find((f) => f.key === 'qrCode')!;
  it('keeps the field on the page and snaps to the middle', () => {
    expect(moveField(name, -50, 500, A4)).toMatchObject({ x: 0, y: 200.1 });
    expect(moveField(qr, 500, 500, A4)).toMatchObject({ x: 297 - qr.width, y: 210 - qr.width });
    const middle = (297 - name.width) / 2;
    expect(moveField(name, middle + 1, 10, A4, true).x).toBeCloseTo(middle, 0);
    expect(moveField(name, middle + 1, 10, A4).x).toBeCloseTo(middle + 1, 0);
  });
});

describe('certificate editor', () => {
  it('a new template: upload the PDF, tick the course, save', async () => {
    renderWithProviders(<CertificateTemplateEditor />);
    await userEvent.type(screen.getByLabelText('Shablon nomi'), 'Yangi');
    await save();
    expect(api.create).not.toHaveBeenCalled();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sertifikat faylini yuklang');

    await userEvent.upload(screen.getByTestId('certificate-file'), pdf);
    const canvas = await screen.findByTestId('certificate-canvas');
    expect(within(canvas).getByRole('button', { name: 'QR kod' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Kardiologiya' }));
    expect(screen.getByText('hozir: Boshqa')).toBeInTheDocument();
    await save();
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    const body = api.create.mock.calls[0]![0];
    expect(certificateTemplateInputSchema.safeParse(body).success).toBe(true);
    expect(body).toMatchObject({
      name: 'Yangi',
      backgroundImageUrl: BG,
      courseIds: ['c2'],
      layout: { page: { width: 210, height: 297 } },
    });
  });

  it('moves a field with the arrow keys; name, number and QR can not be removed', async () => {
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    const name = await screen.findByRole('button', { name: 'Talabaning ismi' });
    for (const label of ['Talabaning ismi', 'Sertifikat raqami', 'QR kod']) {
      expect(screen.getByRole('checkbox', { name: label })).toBeDisabled();
    }
    fireEvent.keyDown(name, { key: 'ArrowDown', shiftKey: true });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Kurs nomi' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Soatlar soni' }));
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    const [id, body] = api.update.mock.calls[0]!;
    expect(id).toBe('t1');
    const saved = new Map(body.layout.fields.map((f: { key: string }) => [f.key, f]));
    expect(saved.get('fullName')).toMatchObject({
      y: fields.find((f) => f.key === 'fullName')!.y + 5,
    });
    expect([...saved.keys()]).not.toContain('courseTitle');
    expect([...saved.keys()]).toContain('hours');
    expect(body.courseIds).toEqual(['c1']);
  });

  it('a template written as HTML opens as HTML', async () => {
    api.get.mockResolvedValue({ ...template, layout: null });
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    expect(await screen.findByLabelText('HTML shablon')).toHaveValue(template.html);
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(api.update.mock.calls[0]![1]).toMatchObject({ html: template.html, layout: null });
  });

  it('says so when the file can not be read', async () => {
    file.readCertificateFile.mockRejectedValue(new Error('password'));
    renderWithProviders(<CertificateTemplateEditor />);
    await userEvent.upload(screen.getByTestId('certificate-file'), pdf);
    await waitFor(() => expect(file.readCertificateFile).toHaveBeenCalled());
    expect(content.uploadFile).not.toHaveBeenCalled();
  });
});
