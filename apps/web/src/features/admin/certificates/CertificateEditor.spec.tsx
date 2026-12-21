// @vitest-environment jsdom
import { certificateTemplateInputSchema, defaultCertificateFields } from '@onlinedars/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { CertificateFileError, imagePageSize, toPageSize } from './certificate-file';
import { CertificateTemplateEditor, CertificateTemplatesList } from './Certificates';
import { groupText } from './pdf-pieces';
import type { PageGlyph, RemovedGlyphs } from './pdf-text';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  regenerateIssuedPdfs: vi.fn(),
}));
const content = vi.hoisted(() => ({ listCourses: vi.fn(), uploadFile: vi.fn() }));
const file = vi.hoisted(() => ({ readCertificateFile: vi.fn(), openCertificatePdf: vi.fn() }));
vi.mock('@/lib/api/admin/management', () => ({ certificateTemplatesApi: api }));
vi.mock('@/lib/api/admin/content', () => content);
vi.mock('./certificate-file', async (original) => ({ ...(await original<object>()), ...file }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const A4 = { width: 297, height: 210 };
const BG = 'https://x.uz/api/v1/files/2026/12/a.jpg';
const PDF = 'https://x.uz/api/v1/files/2026/12/a.pdf';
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

/** The texts of the uploaded PDF; every line is one drawing step. */
function pieces() {
  const lines: [string, number, number][] = [
    ['Ism Familiya', 300, 250],
    ['Kurs nomi', 300, 330],
    ['A. Karimov', 60, 520],
    ['000123', 650, 520],
  ];
  const glyphs = lines.flatMap(([text, x, y], step) =>
    [...text].map((ch, index): PageGlyph => ({
      text: ch,
      step,
      index,
      x: x + index * 10,
      y,
      width: 10,
      size: 20,
      angle: 0,
      color: '#123456',
      font: { name: 'Arial', bold: false, italic: false, serif: false },
    })),
  );
  return groupText(glyphs, A4);
}
const draw = vi.fn(async (_removed: RemovedGlyphs) => new File(['drawn'], 'dizayn.jpg'));
const source = () => ({ page: A4, pageCount: 1, pieces: pieces(), draw, close: vi.fn() });
const row = (id: string) => within(document.querySelector<HTMLElement>(`[data-row="${id}"]`)!);
const choose = (id: string) =>
  userEvent.click(row(id).getByRole('button', { name: /sertifikatdan tanlash/ }));
const clickText = (text: string) =>
  userEvent.click(screen.getByRole('button', { name: `Matn: ${text}` }));
const markArea = () => fireEvent.keyDown(screen.getByTestId('certificate-area'), { key: 'Enter' });
const upload = async () => {
  await userEvent.upload(screen.getByTestId('certificate-file'), pdf);
  return screen.findByTestId('certificate-canvas');
};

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
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:${++n}`);
  URL.revokeObjectURL = vi.fn();
  // jsdom has no layout: every box is empty, so the text always fits.
  Range.prototype.getBoundingClientRect = () => ({ width: 0, height: 0 }) as DOMRect;
  draw.mockClear();
  api.list.mockReset().mockResolvedValue([template, { ...template, id: 't2', name: 'Boshqa' }]);
  api.get.mockReset().mockResolvedValue(template);
  api.create.mockReset().mockResolvedValue(template);
  api.update.mockReset().mockResolvedValue(template);
  content.uploadFile
    .mockReset()
    .mockImplementation(async (f: File) => ({ url: f.name.endsWith('.pdf') ? PDF : BG }));
  content.listCourses.mockReset().mockResolvedValue({
    items: [
      { id: 'c1', title: 'GPN kursi', certificateTemplateId: 't1' },
      { id: 'c2', title: 'Kardiologiya', certificateTemplateId: 't2' },
    ],
  });
  file.openCertificatePdf.mockReset().mockImplementation(async () => source());
  file.readCertificateFile.mockReset().mockImplementation(async () => ({
    image: new File(['x'], 'dizayn.jpg'),
    page: A4,
    source: source(),
  }));
});

describe('issued certificates', () => {
  it('are made again only after the admin confirms', async () => {
    api.list.mockResolvedValue([]);
    api.regenerateIssuedPdfs.mockResolvedValue({ queued: 3 });
    renderWithProviders(<CertificateTemplatesList />);
    await userEvent.click(
      await screen.findByRole('button', { name: /Berilgan sertifikatlarni yangilash/ }),
    );
    expect(api.regenerateIssuedPdfs).not.toHaveBeenCalled();
    expect(screen.getByText(/raqami, ismi, kurs nomi va sanasi o'zgarmaydi/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(api.regenerateIssuedPdfs).toHaveBeenCalledTimes(1));
  });
});

describe('page size of the file', () => {
  it('follows the PDF, and A4 for a picture', () => {
    expect(toPageSize(297.04, 209.97)).toEqual({ width: 297, height: 210 });
    expect(imagePageSize(3508, 2480)).toEqual({ width: 297, height: 210 });
    expect(imagePageSize(1000, 2000)).toEqual({ width: 148.5, height: 297 });
    expect(toPageSize(2400, 1200)).toEqual({ width: 1200, height: 600 });
  });
});

describe('certificate editor', () => {
  it('upload → connect the fields → save; nothing is sent before everything is placed', async () => {
    renderWithProviders(<CertificateTemplateEditor />);
    await userEvent.type(screen.getByLabelText('Shablon nomi'), 'Yangi');
    await save();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sertifikat faylini yuklang');

    await upload();
    // Suggestions wait for a yes.
    expect(row('fullName').getByText(/Topildi: «Ism Familiya»/)).toBeInTheDocument();
    expect(row('fullName').getByText('Hali joylashmagan')).toBeInTheDocument();
    await save();
    expect(api.create).not.toHaveBeenCalled();
    expect(content.uploadFile).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Saqlash uchun bularni tugating: Talabaning ismi, Sertifikat raqami, QR kod',
    );
    expect(row('qrCode').getByText('Bu maydonni sertifikatga joylashtiring.')).toBeInTheDocument();

    await userEvent.click(row('fullName').getByRole('button', { name: 'Ha, shu yerga' }));
    expect(row('fullName').getByText('Joylashgan')).toBeInTheDocument();
    await waitFor(() => expect(draw).toHaveBeenCalled());
    expect([...draw.mock.calls.at(-1)![0].keys()]).toEqual([0]);

    await choose('certificateId');
    await clickText('000123');
    await choose('qrCode');
    markArea();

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
      layout: { page: A4, pdfUrl: PDF },
    });
    expect(body.layout.fields.map((f: { key: string }) => f.key)).toEqual([
      'fullName',
      'certificateId',
      'qrCode',
    ]);
    expect(body.layout.fields[0]).toMatchObject({ color: '#123456', fontSize: 20, font: 'arial' });
    // The saved background is the one without the replaced texts.
    expect([...draw.mock.calls.at(-1)![0].keys()]).toEqual([0, 3]);
  });

  it('samples change only the preview and are never saved', async () => {
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    const canvas = await screen.findByTestId('certificate-canvas');
    await userEvent.click(row('fullName').getByRole('button', { name: /Talabaning ismi/ }));
    const input = row('fullName').getByLabelText('Namuna');
    await userEvent.clear(input);
    await userEvent.type(input, 'NAMUNA-ISM');
    expect(canvas).toHaveTextContent('NAMUNA-ISM');
    await userEvent.click(screen.getByRole('checkbox', { name: /Uzun matn bilan/ }));
    expect(canvas).toHaveTextContent('Muhabbatxon');
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    expect(JSON.stringify(api.update.mock.calls[0])).not.toMatch(/NAMUNA-ISM|Muhabbatxon/);
  });

  it('the number and the QR code have no input for their value', async () => {
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    await screen.findByTestId('certificate-canvas');
    for (const [id, name] of [
      ['certificateId', /^Sertifikat raqami/],
      ['qrCode', /^QR kod/],
    ] as const) {
      const [title] = row(id).getAllByRole('button', { name });
      await userEvent.click(title!);
      expect(row(id).getByText(/platforma har bir sertifikat uchun/)).toBeInTheDocument();
      expect(row(id).queryByRole('textbox')).toBeNull();
    }
  });

  it('own text takes over the clicked text and is saved with it', async () => {
    api.get.mockResolvedValue({ ...template, layout: { ...template.layout, pdfUrl: PDF } });
    vi.mocked(fetch).mockImplementation(async () => new Response('%PDF'));
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    await screen.findByRole('button', { name: 'Matn: A. Karimov' });
    await userEvent.click(screen.getByRole('button', { name: "O'z matningizni qo'shish" }));
    await save();
    expect(api.update).not.toHaveBeenCalled();
    await choose('text-t1');
    await clickText('A. Karimov');
    expect(row('text-t1').getByLabelText("O'z matningiz")).toHaveValue('A. Karimov');
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    const { layout } = api.update.mock.calls[0]![1];
    expect(layout.pdfUrl).toBe(PDF);
    expect(layout.fields.at(-1)).toMatchObject({ key: 'text', id: 't1', text: 'A. Karimov' });
    // The PDF itself did not change, only the picture without the text.
    expect(content.uploadFile).toHaveBeenCalledTimes(1);
  });

  it('own text gets a new box that can be moved, and takes no text of the design', async () => {
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    const canvas = await screen.findByTestId('certificate-canvas');
    const add = screen.getByRole('button', { name: "O'z matningizni qo'shish" });
    await userEvent.click(add);
    expect(row('text-t1').getByText('Joylashgan')).toBeInTheDocument();
    // The new box can be typed into right away.
    expect(row('text-t1').getByLabelText("O'z matningiz")).toHaveFocus();
    await userEvent.keyboard('Toshkent');
    const box = canvas.querySelector('[data-field="text-t1"]')!;
    expect(box).toHaveTextContent('Toshkent');
    fireEvent.pointerDown(box, { clientX: 0, clientY: 0 });
    fireEvent.pointerUp(box);
    fireEvent.keyDown(box, { key: 'ArrowDown', shiftKey: true });
    await userEvent.click(add);
    await userEvent.keyboard('Direktor');
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    const saved = api.update.mock.calls[0]![1].layout.fields.slice(-2);
    expect(saved).toMatchObject([
      { key: 'text', id: 't1', text: 'Toshkent' },
      { key: 'text', id: 't2', text: 'Direktor' },
    ]);
    expect(saved[0].from).toBeUndefined();
    expect([saved[0].x, saved[0].y]).not.toEqual([saved[1].x, saved[1].y]);
  });

  it('the serial number is optional, and made by the platform', async () => {
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    const canvas = await screen.findByTestId('certificate-canvas');
    expect(row('serialNumber').getByRole('switch')).not.toBeChecked();
    await userEvent.click(row('serialNumber').getByRole('switch'));
    expect(row('serialNumber').getByText(/navbatdagi raqamni oladi/)).toBeInTheDocument();
    expect(row('serialNumber').queryByRole('textbox')).toBeNull();
    // It comes with a box of its own, ready to be dragged.
    expect(row('serialNumber').getByText('Joylashgan')).toBeInTheDocument();
    expect(canvas).toHaveTextContent('№ 00001');
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    expect(api.update.mock.calls[0]![1].layout.fields.at(-1)).toMatchObject({
      key: 'serialNumber',
    });
  });

  it('says so when the saved PDF can not be opened again', async () => {
    api.get.mockResolvedValue({ ...template, layout: { ...template.layout, pdfUrl: PDF } });
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    expect(await screen.findByText(/Asl faylni ochib bo'lmadi/)).toBeInTheDocument();
    expect(screen.getByTestId('certificate-canvas')).toBeInTheDocument();
  });

  it('switching a field off gives its text back', async () => {
    renderWithProviders(<CertificateTemplateEditor />);
    await upload();
    await userEvent.click(row('courseTitle').getByRole('button', { name: 'Ha, shu yerga' }));
    expect(screen.queryByRole('button', { name: 'Matn: Kurs nomi' })).toBeNull();
    await waitFor(() => expect(draw).toHaveBeenCalledTimes(1));
    await userEvent.click(row('courseTitle').getByRole('switch'));
    expect(screen.getByRole('button', { name: 'Matn: Kurs nomi' })).toBeInTheDocument();
    await waitFor(() => expect(draw).toHaveBeenCalledTimes(2));
    expect(draw.mock.calls.at(-1)![0].size).toBe(0);
  });

  it('a text can be clicked first, and single words can be joined', async () => {
    renderWithProviders(<CertificateTemplateEditor />);
    await upload();
    await clickText('Kurs nomi');
    const ask = screen.getByText("«Kurs nomi» o'rniga qaysi maydon chiqsin?").parentElement!;
    await userEvent.click(within(ask).getByRole('button', { name: 'Talabaning ismi' }));
    expect(row('fullName').getByText('Joylashgan')).toBeInTheDocument();

    await choose('certificateId');
    await userEvent.click(screen.getByRole('button', { name: "Alohida so'zlar" }));
    await clickText('Ism');
    await clickText('Familiya');
    await userEvent.click(screen.getByRole('button', { name: "Tanlangan 2 ta so'zni ulash" }));
    expect(row('certificateId').getByText('Joylashgan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Matn: Ism Familiya' })).toBeNull();
  });

  it('a scan has no text: it is explained, and places are marked by hand', async () => {
    file.readCertificateFile.mockResolvedValue({
      image: new File(['x'], 'skan.jpg'),
      page: { width: 210, height: 297 },
      source: null,
    });
    renderWithProviders(<CertificateTemplateEditor />);
    await upload();
    expect(screen.getByText(/Bu faylda bosiladigan matn yo'q/)).toBeInTheDocument();
    await choose('fullName');
    markArea();
    expect(row('fullName').getByText('Joylashgan')).toBeInTheDocument();
  });

  it('an older template: moves with the arrow keys, required fields stay on', async () => {
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    const canvas = await screen.findByTestId('certificate-canvas');
    for (const id of ['fullName', 'certificateId', 'qrCode']) {
      expect(row(id).getByRole('switch')).toBeDisabled();
    }
    const name = canvas.querySelector('[data-field="fullName"]')!;
    fireEvent.keyDown(name, { key: 'ArrowDown', shiftKey: true });
    await userEvent.click(row('courseTitle').getByRole('switch'));
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    const [id, body] = api.update.mock.calls[0]!;
    expect(id).toBe('t1');
    const before = fields.find((f) => f.key === 'fullName')!;
    // Nothing else about the old field changes.
    expect(body.layout.fields).toContainEqual({ ...before, y: before.y + 5 });
    expect(body.layout.fields.map((f: { key: string }) => f.key)).not.toContain('courseTitle');
    expect(body).toMatchObject({ courseIds: ['c1'], backgroundImageUrl: BG });
    expect(content.uploadFile).not.toHaveBeenCalled();
  });

  it('a template written as HTML opens as HTML', async () => {
    api.get.mockResolvedValue({ ...template, layout: null });
    renderWithProviders(<CertificateTemplateEditor templateId="t1" />);
    expect(await screen.findByLabelText('HTML shablon')).toHaveValue(template.html);
    await save();
    await waitFor(() => expect(api.update).toHaveBeenCalled());
    expect(api.update.mock.calls[0]![1]).toMatchObject({ html: template.html, layout: null });
  });

  it.each([new Error('password'), new CertificateFileError('pages')])(
    'a file that can not be read changes nothing (%s)',
    async (error) => {
      file.readCertificateFile.mockRejectedValue(error);
      renderWithProviders(<CertificateTemplateEditor />);
      await userEvent.upload(screen.getByTestId('certificate-file'), pdf);
      await waitFor(() => expect(file.readCertificateFile).toHaveBeenCalled());
      expect(screen.queryByTestId('certificate-canvas')).toBeNull();
      expect(content.uploadFile).not.toHaveBeenCalled();
    },
  );
});
