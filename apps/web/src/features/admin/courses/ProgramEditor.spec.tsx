// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAdmin } from '../test-utils';
import { toast } from 'sonner';
import { ProgramEditor } from './ProgramEditor';

const api = vi.hoisted(() => ({
  getCourse: vi.fn(),
  createCourse: vi.fn(),
  updateCourse: vi.fn(),
  deleteCourse: vi.fn(),
  listModules: vi.fn(),
  createModule: vi.fn(),
  updateModule: vi.fn(),
  deleteModule: vi.fn(),
  reorderModules: vi.fn(),
  createLesson: vi.fn(),
  updateLesson: vi.fn(),
  deleteLesson: vi.fn(),
  reorderLessons: vi.fn(),
  moveLesson: vi.fn(),
  publishLesson: vi.fn(),
  unpublishLesson: vi.fn(),
  setTestEnabled: vi.fn(),
  listMaterials: vi.fn(),
  updateMaterial: vi.fn(),
  deleteMaterial: vi.fn(),
  createMaterial: vi.fn(),
  uploadVideo: vi.fn(),
  uploadIntroVideo: vi.fn(),
  uploadFile: vi.fn(),
}));
vi.mock('@/lib/api/admin/content', () => api);
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('./CourseForm', () => ({ CourseForm: () => null }));
vi.mock('./CourseStatus', () => ({ CourseStatusControl: () => null }));

const KEY = 'videos/2026/12/0123456789abcdef0123456789abcdef.mp4';
const lesson = (id: string, moduleId: string, title: string, position: number) => ({
  id,
  moduleId,
  title,
  position,
  isPublished: false,
  practiceCount: 0,
  questionCount: 0,
  ready: false,
  testEnabled: false,
  materialTypes: ['VIDEO', 'FILE'],
  progressCount: id === 'a' ? 3 : 0,
});
const modules = () => [
  {
    id: 'm1',
    title: 'Birinchi',
    position: 1,
    lessons: [lesson('a', 'm1', 'Dars A', 1), lesson('b', 'm1', 'Dars B', 2)],
  },
  { id: 'm2', title: 'Ikkinchi', position: 2, lessons: [lesson('c', 'm2', 'Dars C', 1)] },
];
const video = (name: string, type = 'video/mp4') => new File([new Uint8Array(8)], name, { type });

/** jsdom has no DataTransfer; enough of one for a drag between lists. */
function dataTransfer(files: File[] = []) {
  const data: Record<string, string> = {};
  return {
    files,
    effectAllowed: '',
    get types() {
      return files.length ? ['Files'] : Object.keys(data);
    },
    setData: (k: string, v: string) => void (data[k] = v),
    getData: (k: string) => data[k] ?? '',
  };
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockReset();
  api.getCourse.mockResolvedValue({ id: 'c1', title: 'Kurs' });
  api.listModules.mockImplementation(async () => modules());
  api.createModule.mockResolvedValue({});
  api.createLesson.mockResolvedValue({ id: 'new' });
  api.createMaterial.mockResolvedValue({});
  api.moveLesson.mockResolvedValue({});
  api.uploadVideo.mockResolvedValue({ key: KEY, mimeType: 'video/mp4', sizeBytes: 8 });
});

const moduleRows = () => screen.findAllByTestId('module-row');
const lessonItem = (title: string) =>
  screen.getByRole('link', { name: new RegExp(`^\\d+\\.\\s*${title}`) }).closest('li')!;

describe('ProgramEditor', () => {
  it('adds modules one after another with Enter', async () => {
    const user = userEvent.setup();
    renderAdmin(<ProgramEditor courseId="c1" />);
    const input = await screen.findByPlaceholderText(/Yangi modul nomi/);
    await user.type(input, 'Uchinchi{Enter}');
    await waitFor(() => expect(api.createModule).toHaveBeenCalledWith('c1', { title: 'Uchinchi' }));
    await waitFor(() => expect(input).toHaveValue(''));
    expect(input).toHaveFocus();
  });

  it('adds a lesson without a test', async () => {
    const user = userEvent.setup();
    renderAdmin(<ProgramEditor courseId="c1" />);
    const [first] = await moduleRows();
    await user.type(within(first!).getByPlaceholderText(/Yangi dars nomi/), 'Dars D{Enter}');
    await waitFor(() =>
      expect(api.createLesson).toHaveBeenCalledWith('m1', {
        title: 'Dars D',
        isRequired: true,
        isPreview: false,
      }),
    );
  });

  it('drags a lesson onto a lesson of another module', async () => {
    renderAdmin(<ProgramEditor courseId="c1" />);
    await moduleRows();
    const dt = dataTransfer();
    fireEvent.dragStart(lessonItem('Dars A'), { dataTransfer: dt });
    fireEvent.dragOver(lessonItem('Dars C'), { dataTransfer: dt });
    fireEvent.drop(lessonItem('Dars C'), { dataTransfer: dt });
    await waitFor(() => expect(api.moveLesson).toHaveBeenCalledWith('a', 'm2', 1));
    expect(api.moveLesson).toHaveBeenCalledTimes(1);
    expect(api.reorderModules).not.toHaveBeenCalled();
  });

  it('drags a lesson onto a module (to its end)', async () => {
    renderAdmin(<ProgramEditor courseId="c1" />);
    const rows = await moduleRows();
    const dt = dataTransfer();
    fireEvent.dragStart(lessonItem('Dars A'), { dataTransfer: dt });
    fireEvent.drop(rows[1]!, { dataTransfer: dt });
    await waitFor(() => expect(api.moveLesson).toHaveBeenCalledWith('a', 'm2', undefined));
  });

  it('moves a lesson with the menu (keyboard, phone)', async () => {
    const user = userEvent.setup();
    renderAdmin(<ProgramEditor courseId="c1" />);
    await moduleRows();
    await user.selectOptions(
      screen.getByRole('combobox', { name: "Boshqa modulga ko'chirish: Dars A" }),
      'm2',
    );
    expect(api.moveLesson).toHaveBeenCalledWith('a', 'm2', undefined);
  });

  it('turns dropped videos into lessons in name order and skips other files', async () => {
    renderAdmin(<ProgramEditor courseId="c1" />);
    const rows = await moduleRows();
    const files = [video('10. Yakun.mp4'), video('2. Asos.mp4'), video('x.mov', 'video/quicktime')];
    fireEvent.drop(rows[1]!, { dataTransfer: dataTransfer(files) });
    await waitFor(() => expect(api.createMaterial).toHaveBeenCalledTimes(2));
    expect(api.createLesson.mock.calls.map(([m, b]) => [m, b.title])).toEqual([
      ['m2', 'Asos'],
      ['m2', 'Yakun'],
    ]);
    expect(api.createMaterial).toHaveBeenCalledWith(
      'new',
      expect.objectContaining({ type: 'VIDEO', videoKey: KEY }),
    );
    expect(api.uploadVideo).toHaveBeenCalledTimes(2);
  });

  it('turns PDFs, slides and images into lessons and refuses files that are too large', async () => {
    api.uploadFile.mockImplementation(async (f: File) => ({
      key: `key/${f.name}`,
      url: `http://files/${f.name}`,
      mimeType: 'x/y',
      sizeBytes: 8,
    }));
    renderAdmin(<ProgramEditor courseId="c1" />);
    const rows = await moduleRows();
    const huge = video('4. Katta.png', 'image/png');
    Object.defineProperty(huge, 'size', { value: 6 * 1024 * 1024 });
    const files = [
      video('1. Konspekt.pdf', 'application/pdf'),
      video('2. Slaydlar.pptx', ''),
      video('3. Sxema.png', 'image/png'),
      huge,
    ];
    fireEvent.drop(rows[1]!, { dataTransfer: dataTransfer(files) });
    await waitFor(() => expect(api.createMaterial).toHaveBeenCalledTimes(3));
    expect(api.createLesson.mock.calls.map(([, b]) => b.title)).toEqual([
      'Konspekt',
      'Slaydlar',
      'Sxema',
    ]);
    expect(api.uploadFile.mock.calls.map(([f, purpose]) => [f.name, purpose])).toEqual([
      ['1. Konspekt.pdf', 'FILE'],
      ['2. Slaydlar.pptx', 'FILE'],
      ['3. Sxema.png', 'IMAGE'],
    ]);
    expect(api.createMaterial.mock.calls.map(([, m]) => [m.type, m.title, m.fileUrl])).toEqual([
      ['FILE', '1. Konspekt.pdf', 'http://files/1. Konspekt.pdf'],
      ['FILE', '2. Slaydlar.pptx', 'http://files/2. Slaydlar.pptx'],
      ['IMAGE', null, 'http://files/3. Sxema.png'],
    ]);
    expect(api.uploadVideo).not.toHaveBeenCalled();
  });

  it('a failed video leaves no half-made lesson and can be retried', async () => {
    const user = userEvent.setup();
    api.createMaterial.mockRejectedValueOnce(new Error('x'));
    api.deleteLesson.mockResolvedValue(undefined);
    renderAdmin(<ProgramEditor courseId="c1" />);
    await moduleRows();
    fireEvent.change(screen.getAllByTestId('lesson-files-input')[0]!, {
      target: { files: [video('Kirish.mp4')] },
    });
    await user.click(await screen.findByRole('button', { name: 'Qayta urinish' }));
    expect(api.deleteLesson).toHaveBeenCalledWith('new');
    await waitFor(() => expect(api.createMaterial).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Dars yaratildi')).toBeInTheDocument();
  });

  it('shows upload progress inside the module the files were added to', async () => {
    const user = userEvent.setup();
    let finish = (_: unknown) => {};
    api.uploadVideo
      .mockImplementationOnce(async (_f: File, onProgress: (p: number) => void) => {
        onProgress(0.4);
        return new Promise((resolve) => (finish = resolve));
      })
      .mockResolvedValue({ key: KEY, mimeType: 'video/mp4', sizeBytes: 8 });
    renderAdmin(<ProgramEditor courseId="c1" />);
    const [first, second] = await moduleRows();
    fireEvent.drop(second!, { dataTransfer: dataTransfer([video('Kirish.mp4')]) });
    expect(await within(second!).findByText('40%')).toBeInTheDocument();
    expect(screen.getAllByTestId('lesson-uploads')).toHaveLength(1);

    // Another module's files wait in that module; collapsing keeps the progress visible.
    fireEvent.drop(first!, { dataTransfer: dataTransfer([video('Yakun.mp4')]) });
    expect(within(first!).getByText('Yakun.mp4')).toBeInTheDocument();
    expect(within(second!).queryByText('Yakun.mp4')).toBeNull();
    await user.click(within(second!).getByRole('button', { name: /Ikkinchi/, expanded: true }));
    expect(within(second!).getByText('40%')).toBeInTheDocument();

    finish({ key: KEY, mimeType: 'video/mp4', sizeBytes: 8 });
    expect(await within(first!).findByText('Dars yaratildi')).toBeInTheDocument();
    await user.click(within(second!).getByRole('button', { name: "Ro'yxatni yashirish" }));
    expect(within(second!).queryByTestId('lesson-uploads')).toBeNull();
    expect(within(first!).getByTestId('lesson-uploads')).toBeInTheDocument();
  });

  it('renames a lesson in place', async () => {
    const user = userEvent.setup();
    api.updateLesson.mockResolvedValue({});
    renderAdmin(<ProgramEditor courseId="c1" />);
    await moduleRows();
    await user.click(screen.getByRole('button', { name: "Dars nomini o'zgartirish: Dars A" }));
    const input = screen.getByRole('textbox', { name: 'Dars nomi' });
    await user.clear(input);
    await user.type(input, 'Yangi nom{Enter}');
    await waitFor(() => expect(api.updateLesson).toHaveBeenCalledWith('a', { title: 'Yangi nom' }));
  });

  it('deletes a lesson from the list after saying what is lost', async () => {
    const user = userEvent.setup();
    api.deleteLesson.mockResolvedValue(undefined);
    renderAdmin(<ProgramEditor courseId="c1" />);
    await moduleRows();
    await user.click(screen.getByRole('button', { name: "O'chirish: Dars A" }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('«Dars A» darsi, undagi 2 ta material');
    expect(dialog).toHaveTextContent('3 ta talabaning');
    expect(api.deleteLesson).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Tasdiqlash' }));
    await waitFor(() => expect(api.deleteLesson).toHaveBeenCalledWith('a'));
    await waitFor(() => expect(api.listModules).toHaveBeenCalledTimes(2));
  });

  it('a lesson nobody studied has no warning about results', async () => {
    const user = userEvent.setup();
    renderAdmin(<ProgramEditor courseId="c1" />);
    await moduleRows();
    await user.click(screen.getByRole('button', { name: "O'chirish: Dars B" }));
    expect(await screen.findByRole('dialog')).not.toHaveTextContent('talabaning');
  });

  describe('files of a lesson, without opening it', () => {
    const material = {
      id: 'mat1',
      lessonId: 'a',
      type: 'VIDEO',
      title: null,
      content: null,
      fileKey: null,
      fileUrl: null,
      mimeType: 'video/mp4',
      sizeBytes: 2048,
      videoUrl: null,
      videoKey: KEY,
      videoStreamUrl: '/api/v1/media/materials/mat1',
      documentUrl: null,
      position: 1,
    };

    beforeEach(() => {
      api.listMaterials.mockResolvedValue([material]);
      api.updateMaterial.mockResolvedValue({});
      api.deleteMaterial.mockResolvedValue(undefined);
    });

    const openFiles = async (user: ReturnType<typeof userEvent.setup>) => {
      renderAdmin(<ProgramEditor courseId="c1" />);
      await moduleRows();
      expect(api.listMaterials).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: '2 ta fayl: Dars A' }));
      return screen.findByTestId('material-row');
    };

    it('deletes a file', async () => {
      const user = userEvent.setup();
      const row = await openFiles(user);
      expect(api.listMaterials).toHaveBeenCalledWith('a');
      await user.click(within(row).getByRole('button', { name: "O'chirish: Video" }));
      await user.click(await screen.findByRole('button', { name: 'Tasdiqlash' }));
      await waitFor(() => expect(api.deleteMaterial).toHaveBeenCalledWith('mat1'));
      expect(api.deleteLesson).not.toHaveBeenCalled();
    });

    it('replaces a video with another video, and refuses another kind of file', async () => {
      const user = userEvent.setup();
      const row = await openFiles(user);
      const input = within(row).getByTestId('material-replace-input');
      fireEvent.change(input, { target: { files: [video('a.pdf', 'application/pdf')] } });
      expect(toast.error).toHaveBeenCalled();
      expect(api.uploadVideo).not.toHaveBeenCalled();

      fireEvent.change(input, { target: { files: [video('yangi.mp4')] } });
      await waitFor(() =>
        expect(api.updateMaterial).toHaveBeenCalledWith(
          'mat1',
          expect.objectContaining({ type: 'VIDEO', videoKey: KEY }),
        ),
      );
    });
  });

  describe('publishing with a checkbox', () => {
    it('publishes and unpublishes one lesson without opening it', async () => {
      const user = userEvent.setup();
      const data = modules();
      api.listModules.mockImplementation(async () => structuredClone(data));
      const set = (on: boolean) => async () => void (data[0]!.lessons[0]!.isPublished = on);
      api.publishLesson.mockImplementation(set(true));
      api.unpublishLesson.mockImplementation(set(false));
      renderAdmin(<ProgramEditor courseId="c1" />);
      await moduleRows();
      const box = () => screen.getByRole('checkbox', { name: 'Nashr qilingan: Dars A' });
      await user.click(box());
      expect(api.publishLesson.mock.calls).toEqual([['a']]);
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('1 ta dars nashr qilindi'));
      expect(box()).toBeChecked();
      expect(
        screen.getByRole('checkbox', { name: 'Nashr qilingan: 1/2: Birinchi' }),
      ).toBePartiallyChecked();
      await user.click(box());
      expect(api.unpublishLesson.mock.calls).toEqual([['a']]);
      await waitFor(() => expect(box()).not.toBeChecked());
    });

    it('the module checkbox publishes the rest of its lessons', async () => {
      const user = userEvent.setup();
      const data = modules();
      data[0]!.lessons[0]!.isPublished = true;
      api.listModules.mockResolvedValue(data);
      renderAdmin(<ProgramEditor courseId="c1" />);
      await moduleRows();
      await user.click(screen.getByRole('checkbox', { name: 'Nashr qilingan: 1/2: Birinchi' }));
      await waitFor(() => expect(api.publishLesson.mock.calls).toEqual([['b']]));
    });

    it('puts the box back and says why when the API refuses', async () => {
      const user = userEvent.setup();
      api.publishLesson.mockRejectedValue(new Error('x'));
      renderAdmin(<ProgramEditor courseId="c1" />);
      await moduleRows();
      const box = screen.getByRole('checkbox', { name: 'Nashr qilingan: Dars A' });
      await user.click(box);
      await waitFor(() => expect(toast.error).toHaveBeenCalled());
      await waitFor(() => expect(box).not.toBeChecked());
    });
  });

  it('says when a lesson becomes visible: at once in a published course', async () => {
    api.getCourse.mockResolvedValue({ id: 'c1', title: 'Kurs', status: 'PUBLISHED' });
    renderAdmin(<ProgramEditor courseId="c1" />);
    expect(
      await screen.findByText(/Kurs nashr qilingan\. Yangi dars qoralama/),
    ).toBeInTheDocument();
  });

  it('tests: "add" while empty, a checkbox once there are questions', async () => {
    const user = userEvent.setup();
    const data = modules();
    Object.assign(data[0]!, { questionCount: 1, ready: true, testEnabled: false });
    api.listModules.mockResolvedValue(data);
    renderAdmin(<ProgramEditor courseId="c1" />);
    await moduleRows();
    expect(screen.getByRole('link', { name: "Test qo'shish: Dars A" })).toHaveAttribute(
      'href',
      '/admin/lessons/a/practices',
    );
    expect(screen.getByRole('link', { name: 'Test yaratish: Ikkinchi' })).toHaveAttribute(
      'href',
      '/admin/modules/m2/test',
    );
    // The module test reads as its own test: worded buttons, not a bare icon.
    const moduleTest = screen.getAllByTestId('module-test')[0]!;
    expect(moduleTest).toHaveTextContent('Talabalar uchun yoqilgan');
    expect(moduleTest).toHaveTextContent('Testni tahrirlash');
    expect(moduleTest).toHaveTextContent('darslardagi testlar emas');
    expect(screen.getByRole('link', { name: 'Testni tahrirlash: Birinchi' })).toHaveAttribute(
      'href',
      '/admin/modules/m1/test',
    );
    await user.click(screen.getByRole('checkbox', { name: 'Test: Birinchi' }));
    await waitFor(() =>
      expect(api.setTestEnabled).toHaveBeenCalledWith({ kind: 'modules', id: 'm1' }, true),
    );
  });

  describe('several lessons at once', () => {
    const tick = (user: ReturnType<typeof userEvent.setup>, name: string) =>
      user.click(screen.getByRole('checkbox', { name }));

    it('shows the actions only while lessons are ticked; the module box ticks all of its lessons', async () => {
      const user = userEvent.setup();
      renderAdmin(<ProgramEditor courseId="c1" />);
      await moduleRows();
      expect(screen.queryByTestId('bulk-bar')).toBeNull();
      await tick(user, 'Moduldagi barcha darslarni tanlash: Birinchi');
      expect(screen.getByTestId('bulk-bar')).toHaveTextContent('2 ta dars tanlandi');
      expect(screen.getByRole('checkbox', { name: 'Darsni tanlash: Dars B' })).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'Tanlovni bekor qilish' }));
      expect(screen.queryByTestId('bulk-bar')).toBeNull();
    });

    it('deletes the ticked lessons after one confirmation', async () => {
      const user = userEvent.setup();
      api.deleteLesson.mockResolvedValue(undefined);
      renderAdmin(<ProgramEditor courseId="c1" />);
      await moduleRows();
      await tick(user, 'Darsni tanlash: Dars C');
      await tick(user, 'Darsni tanlash: Dars A');
      await user.click(
        within(screen.getByTestId('bulk-bar')).getByRole('button', { name: "O'chirish" }),
      );
      expect(await screen.findByRole('dialog')).toHaveTextContent('2 ta dars, ulardagi 4 ta');
      await user.click(screen.getByRole('button', { name: 'Tasdiqlash' }));
      await waitFor(() => expect(api.deleteLesson.mock.calls).toEqual([['a'], ['c']]));
      await waitFor(() => expect(screen.queryByTestId('bulk-bar')).toBeNull());
    });

    it('a lesson that cannot be published stays ticked, the others are published', async () => {
      const user = userEvent.setup();
      api.publishLesson.mockImplementation(async (id: string) => {
        if (id === 'a') throw new Error('x');
      });
      renderAdmin(<ProgramEditor courseId="c1" />);
      await moduleRows();
      await tick(user, 'Moduldagi barcha darslarni tanlash: Birinchi');
      await user.click(screen.getByRole('button', { name: 'Nashr qilish' }));
      await waitFor(() =>
        expect(screen.getByTestId('bulk-bar')).toHaveTextContent('1 ta dars tanlandi'),
      );
      expect(api.publishLesson).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('checkbox', { name: 'Darsni tanlash: Dars A' })).toBeChecked();
      expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Dars A'));
    });

    it('moves the ticked lessons, in order, and leaves those already there', async () => {
      const user = userEvent.setup();
      renderAdmin(<ProgramEditor courseId="c1" />);
      await moduleRows();
      for (const l of ['B', 'A', 'C']) await tick(user, `Darsni tanlash: Dars ${l}`);
      await user.selectOptions(
        screen.getByRole('combobox', { name: "Tanlangan darslarni ko'chirish" }),
        'm2',
      );
      await waitFor(() =>
        expect(api.moveLesson.mock.calls).toEqual([
          ['a', 'm2'],
          ['b', 'm2'],
        ]),
      );
    });
  });
});
