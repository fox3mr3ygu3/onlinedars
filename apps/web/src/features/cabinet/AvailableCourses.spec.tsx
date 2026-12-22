// @vitest-environment jsdom
import { ErrorCode, type MyAccessRequest } from '@onlinedars/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/client';
import type { CourseCard } from '@/lib/api/public';
import { renderWithProviders } from '@/test/render';
import { AVAILABLE_SHOWN, AvailableCourses } from './AvailableCourses';

const api = vi.hoisted(() => ({
  getCourses: vi.fn(),
  listMyAccessRequests: vi.fn(),
  requestCourseAccess: vi.fn(),
}));
vi.mock('@/lib/api/public', () => ({ getCourses: api.getCourses }));
vi.mock('@/lib/api/access', () => api);

const course = (id: string): CourseCard => ({
  id,
  slug: `kurs-${id}`,
  title: `Kurs ${id}`,
  shortDescription: '',
  coverImageUrl: null,
  level: 'BEGINNER',
  language: 'RU',
  lessonCount: 12,
  moduleCount: 3,
});
const request = (courseId: string, over: Partial<MyAccessRequest> = {}): MyAccessRequest => ({
  id: `r-${courseId}`,
  courseId,
  courseTitle: '',
  courseSlug: '',
  courseListed: true,
  status: 'PENDING',
  hasAccess: false,
  message: null,
  decisionReason: null,
  decidedAt: null,
  createdAt: '2026-12-13T10:00:00.000Z',
  updatedAt: '2026-12-13T10:00:00.000Z',
  ...over,
});
const page = (items: CourseCard[]) => ({ items, total: items.length, page: 1, pageSize: 100 });

beforeEach(() => {
  vi.resetAllMocks();
  api.listMyAccessRequests.mockResolvedValue([]);
});

describe('<AvailableCourses />', () => {
  it('lists only the courses the student does not have, with module and lesson counts', async () => {
    api.getCourses.mockResolvedValue(page([course('a'), course('b')]));
    renderWithProviders(<AvailableCourses ownedIds={['a']} />);
    const card = await screen.findByTestId('available-course-b');
    expect(card).toHaveTextContent('3 ta modul');
    expect(card).toHaveTextContent('12 ta dars');
    expect(within(card).getByRole('link', { name: 'Kurs b' })).toHaveAttribute(
      'href',
      '/courses/kurs-b',
    );
    expect(screen.queryByTestId('available-course-a')).toBeNull();
  });

  it('sends a request and then shows that it was sent', async () => {
    api.getCourses.mockResolvedValue(page([course('b')]));
    api.requestCourseAccess.mockResolvedValue(request('b'));
    renderWithProviders(<AvailableCourses ownedIds={[]} />);
    const button = await screen.findByRole('button', { name: "So'rov yuborish" });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    expect(api.requestCourseAccess).toHaveBeenCalledWith({ courseId: 'b' });
    expect(await screen.findByText("So'rov yuborilgan")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "So'rov yuborish" })).toBeNull();
  });

  it('a pending request has no button; a rejected one may be sent again', async () => {
    api.getCourses.mockResolvedValue(page([course('p'), course('r')]));
    api.listMyAccessRequests.mockResolvedValue([
      request('p'),
      request('r', { status: 'REJECTED', decisionReason: "Guruh to'ldi" }),
    ]);
    renderWithProviders(<AvailableCourses ownedIds={[]} />);
    expect(await screen.findByText("So'rov yuborilgan")).toBeInTheDocument();
    expect(within(screen.getByTestId('available-course-p')).queryByRole('button')).toBeNull();
    expect(within(screen.getByTestId('available-course-r')).getByRole('button')).toBeEnabled();
  });

  it('reloads the requests when the course was already asked for in another tab', async () => {
    api.getCourses.mockResolvedValue(page([course('b')]));
    api.requestCourseAccess.mockRejectedValue(
      new ApiError(409, ErrorCode.ACCESS_REQUEST_PENDING, 'pending'),
    );
    renderWithProviders(<AvailableCourses ownedIds={[]} />);
    const button = await screen.findByRole('button', { name: "So'rov yuborish" });
    await waitFor(() => expect(button).toBeEnabled());
    api.listMyAccessRequests.mockResolvedValue([request('b')]);
    await userEvent.click(button);
    expect(await screen.findByText("So'rov yuborilgan")).toBeInTheDocument();
  });

  it(`shows at most ${AVAILABLE_SHOWN} and links to the whole catalog`, async () => {
    api.getCourses.mockResolvedValue(page([...'abcdefgh'].map(course)));
    renderWithProviders(<AvailableCourses ownedIds={[]} />);
    expect(await screen.findAllByTestId(/^available-course-/)).toHaveLength(AVAILABLE_SHOWN);
    expect(screen.getByRole('link', { name: 'Barchasi' })).toHaveAttribute('href', '/courses');
  });

  it('shows nothing when the student has every course or the catalog fails to load', async () => {
    api.getCourses.mockResolvedValueOnce(page([course('a')]));
    const { container } = renderWithProviders(<AvailableCourses ownedIds={['a']} />);
    await waitFor(() => expect(api.getCourses).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    api.getCourses.mockRejectedValueOnce(new Error('down'));
    const second = renderWithProviders(<AvailableCourses ownedIds={[]} />);
    await waitFor(() => expect(api.getCourses).toHaveBeenCalledTimes(2));
    expect(second.container).toBeEmptyDOMElement();
  });
});
