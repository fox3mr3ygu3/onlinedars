// jsdom: reads <meta> tags from the document.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const init = vi.fn();
const captureException = vi.fn();
vi.mock('@sentry/nextjs', () => ({ init, captureException }));

async function freshModule() {
  vi.resetModules();
  return import('./client');
}

function setMeta(name: string, content: string) {
  const el = document.createElement('meta');
  el.name = name;
  el.content = content;
  document.head.appendChild(el);
}

beforeEach(() => {
  document.head.innerHTML = '';
});
afterEach(() => {
  init.mockReset();
  captureException.mockReset();
});

describe('client monitoring', () => {
  it('stays off and loads nothing without a DSN meta tag', async () => {
    const { initClientMonitoring, reportClientError } = await freshModule();
    await expect(initClientMonitoring()).resolves.toBeNull();
    reportClientError(new Error('x'));
    await Promise.resolve();
    expect(init).not.toHaveBeenCalled();
    expect(captureException).not.toHaveBeenCalled();
  });

  it('starts Sentry once with the DSN and environment from the page', async () => {
    setMeta('sentry-dsn', 'https://key@o1.ingest.sentry.io/1');
    setMeta('sentry-environment', 'staging');
    const { initClientMonitoring, reportClientError } = await freshModule();

    await initClientMonitoring();
    await initClientMonitoring();
    expect(init).toHaveBeenCalledOnce();
    expect(init.mock.calls[0]![0]).toMatchObject({
      dsn: 'https://key@o1.ingest.sentry.io/1',
      environment: 'staging',
      sendDefaultPii: false,
    });

    const error = new Error('page crashed');
    reportClientError(error);
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledWith(error));
  });
});
