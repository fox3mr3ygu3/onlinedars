// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { PublicHeader } from './public-header';

type User = { fullName: string; role: string; avatarUrl: string | null };
const session = vi.hoisted(() => ({
  value: { user: null, isLoading: false } as { user: User | null; isLoading: boolean },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/lib/auth', async (orig) => ({
  ...(await orig<typeof import('@/lib/auth')>()),
  useSession: () => session.value,
}));

beforeEach(() => {
  session.value = { user: null, isLoading: false };
});

describe('<PublicHeader /> account area', () => {
  it('anonymous: login only (no sign-up), no profile icon', () => {
    renderWithIntl(<PublicHeader />);
    expect(screen.getByRole('link', { name: 'Kirish' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('link', { name: /ro'yxatdan/i })).toBeNull();
    expect(screen.queryByTestId('header-profile')).toBeNull();
  });

  it('student: profile button opens a menu with the profile link and sign out', () => {
    session.value = {
      user: { fullName: 'Ali Valiyev', role: 'STUDENT', avatarUrl: null },
      isLoading: false,
    };
    renderWithIntl(<PublicHeader />);
    const profile = screen.getByRole('button', { name: 'Profil: Ali Valiyev' });
    expect(profile).toHaveTextContent('AV');
    expect(profile).toHaveTextContent('Ali');
    expect(profile).toHaveAttribute('aria-haspopup', 'menu');
    expect(profile).toHaveAttribute('aria-expanded', 'false');
    // Sign out is hidden until the menu is opened.
    expect(screen.queryByRole('menuitem', { name: 'Chiqish' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Kirish' })).toBeNull();

    fireEvent.click(profile);
    expect(profile).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitem', { name: 'Mening profilim' })).toHaveAttribute(
      'href',
      '/cabinet/profile',
    );
    expect(screen.getByRole('menuitem', { name: 'Chiqish' })).toBeInTheDocument();
  });

  it('closes the profile menu on Escape and on an outside click', () => {
    session.value = {
      user: { fullName: 'Ali Valiyev', role: 'STUDENT', avatarUrl: null },
      isLoading: false,
    };
    renderWithIntl(<PublicHeader />);
    const profile = screen.getByRole('button', { name: 'Profil: Ali Valiyev' });

    fireEvent.click(profile);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(profile);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('shows the uploaded avatar photo when there is one', () => {
    session.value = {
      user: { fullName: 'Ali Valiyev', role: 'STUDENT', avatarUrl: 'https://cdn.test/a.png' },
      isLoading: false,
    };
    const { container } = renderWithIntl(<PublicHeader />);
    expect(container.querySelector('[data-testid="header-profile"] img')).toHaveAttribute(
      'src',
      'https://cdn.test/a.png',
    );
  });

  it('staff: the profile menu item goes to the staff profile page', () => {
    session.value = {
      user: { fullName: 'Admin User', role: 'ADMIN', avatarUrl: null },
      isLoading: false,
    };
    renderWithIntl(<PublicHeader />);
    fireEvent.click(screen.getByTestId('header-profile'));
    expect(screen.getByTestId('account-menu-profile')).toHaveAttribute('href', '/admin/profile');
  });

  it('signed-in controls are ordered: profile menu first, then the panel link', () => {
    session.value = {
      user: { fullName: 'Ali Valiyev', role: 'ADMIN', avatarUrl: null },
      isLoading: false,
    };
    renderWithIntl(<PublicHeader />);
    const bar = screen.getAllByTestId('account-bar')[0]!;
    const order = Array.from(bar.querySelectorAll('[data-testid]')).map((el) =>
      el.getAttribute('data-testid'),
    );
    expect(order).toEqual(['header-profile', 'header-panel']);
    expect(screen.getByTestId('header-panel')).toHaveAttribute('href', '/admin');
    expect(screen.getByTestId('header-panel')).toHaveTextContent('Boshqaruv paneli');
  });

  it('phone menu: nothing pops up, the languages and account links are plain rows', () => {
    session.value = {
      user: { fullName: 'Ali Valiyev', role: 'STUDENT', avatarUrl: null },
      isLoading: false,
    };
    const { container } = renderWithIntl(<PublicHeader />);
    fireEvent.click(screen.getByRole('button', { name: 'Menyuni ochish' }));
    const menu = container.querySelector<HTMLElement>('#mobile-nav')!;
    expect(menu.querySelector('[aria-haspopup]')).toBeNull();
    expect(menu.querySelectorAll('[data-testid="language-row"] button')).toHaveLength(3);
    expect(
      Array.from(menu.querySelectorAll('[data-testid="account-rows"] a')).map((a) =>
        a.getAttribute('href'),
      ),
    ).toEqual(['/cabinet', '/cabinet/profile']);
  });
});
