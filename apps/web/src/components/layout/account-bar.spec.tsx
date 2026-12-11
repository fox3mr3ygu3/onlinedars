// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { AccountBar } from './account-bar';

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

function order() {
  return Array.from(
    screen.getByTestId('account-bar').querySelectorAll('[data-testid^="header-"]'),
  ).map((el) => el.getAttribute('data-testid'));
}

const props = {
  user: { fullName: 'Admin User', avatarUrl: null },
  profileHref: '/admin',
  panel: { href: '/admin', label: 'Boshqaruv paneli' },
};

describe('<AccountBar /> panel link position', () => {
  it('puts the panel link after the profile menu by default', () => {
    renderWithIntl(<AccountBar {...props} />);
    expect(order()).toEqual(['header-profile', 'header-panel']);
  });

  it('moves the panel link into the profile menu with panelPosition="menu"', () => {
    renderWithIntl(<AccountBar {...props} panelPosition="menu" />);
    expect(order()).toEqual(['header-profile']);
    fireEvent.click(screen.getByTestId('header-profile'));
    const items = screen.getAllByRole('menuitem');
    expect(items.map((el) => el.textContent)).toEqual([
      'Boshqaruv paneli',
      'Mening profilim',
      'Chiqish',
    ]);
    expect(items[0]).toHaveAttribute('href', '/admin');
  });
});
