import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { messages, renderWithIntl } from '@/test/render';

const reportClientError = vi.fn();
vi.mock('@/lib/monitoring/client', () => ({
  reportClientError: (e: unknown) => reportClientError(e),
}));

const { default: ErrorPage } = await import('./error');

afterEach(() => reportClientError.mockReset());

describe('app/error.tsx', () => {
  it('shows the translated message, the error code and reports the error', () => {
    const error = Object.assign(new Error('boom'), { digest: 'abc123' });
    renderWithIntl(<ErrorPage error={error} reset={() => undefined} />);

    expect(screen.getByRole('heading', { name: messages.errorPage.title })).toBeInTheDocument();
    expect(screen.getByText(messages.errorPage.description)).toBeInTheDocument();
    expect(
      screen.getByText(messages.errorPage.code.replace('{code}', 'abc123')),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: messages.errorPage.home })).toHaveAttribute(
      'href',
      '/',
    );
    expect(reportClientError).toHaveBeenCalledWith(error);
  });

  it('retries with reset and hides the code when there is no digest', () => {
    const reset = vi.fn();
    renderWithIntl(<ErrorPage error={new Error('boom')} reset={reset} />);

    fireEvent.click(screen.getByRole('button', { name: messages.errorPage.retry }));
    expect(reset).toHaveBeenCalledOnce();
    expect(screen.queryByText(/abc123/)).not.toBeInTheDocument();
  });
});
