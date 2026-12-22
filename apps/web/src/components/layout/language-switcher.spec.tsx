// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { LanguageRow, LanguageSwitcher } from './language-switcher';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

afterEach(() => {
  document.cookie = 'NEXT_LOCALE=; path=/; max-age=0';
  refresh.mockClear();
});

describe('<LanguageSwitcher />', () => {
  it('opens a list of uz, ru and en with the current locale selected', () => {
    renderWithIntl(<LanguageSwitcher />);
    const button = screen.getByRole('button', { name: 'Til' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).toBeNull();

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(["O'zbekcha", 'Русский', 'English']);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('stores the chosen language in a cookie and refreshes the page', () => {
    renderWithIntl(<LanguageSwitcher />);
    fireEvent.click(screen.getByTestId('language-switcher'));
    fireEvent.click(screen.getByRole('option', { name: 'Русский' }));
    expect(document.cookie).toContain('NEXT_LOCALE=ru');
    expect(document.documentElement.lang).toBe('ru');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('works from the keyboard and closes on Escape', () => {
    renderWithIntl(<LanguageSwitcher />);
    fireEvent.keyDown(screen.getByTestId('language-switcher'), { key: 'ArrowDown' });
    const list = screen.getByRole('listbox');
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    fireEvent.keyDown(list, { key: 'Enter' });
    expect(document.cookie).toContain('NEXT_LOCALE=en');

    fireEvent.keyDown(screen.getByTestId('language-switcher'), { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('does nothing when the current language is picked again', () => {
    renderWithIntl(<LanguageSwitcher />);
    fireEvent.click(screen.getByTestId('language-switcher'));
    fireEvent.click(screen.getByRole('option', { name: "O'zbekcha" }));
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('<LanguageRow />', () => {
  it('shows every language at once and switches with one tap', () => {
    renderWithIntl(<LanguageRow />);
    expect(screen.getByRole('button', { name: "O'zbekcha" })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: "O'zbekcha" }));
    expect(refresh).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(document.cookie).toContain('NEXT_LOCALE=en');
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
