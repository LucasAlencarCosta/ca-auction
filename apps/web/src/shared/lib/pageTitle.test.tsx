import { cleanup, render } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it } from 'vitest';
import { i18n } from '@/shared/i18n';
import { hasExplicitTitle, usePageTitle } from './pageTitle';

function Page({ title, description }: { title?: string; description?: string }) {
  usePageTitle(title, description);
  return null;
}
const renderPage = (props: Parameters<typeof Page>[0]) =>
  render(
    <I18nextProvider i18n={i18n}>
      <Page {...props} />
    </I18nextProvider>,
  );

afterEach(() => {
  cleanup();
  document.title = '';
  document.head.querySelectorAll('meta[name="description"]').forEach((m) => m.remove());
});

describe('usePageTitle', () => {
  it('sets "<page> · <site>" and the meta description, and marks the title as explicit while mounted', () => {
    const { unmount } = renderPage({ title: 'Wallet', description: 'Your balance' });
    expect(document.title).toBe('Wallet · Casa Áurea Auctions');
    expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute('content', 'Your balance');
    expect(hasExplicitTitle()).toBe(true);
    unmount();
    expect(hasExplicitTitle()).toBe(false);
  });

  it('falls back to the translated tagline as description and does nothing without a title', () => {
    renderPage({ title: 'Home' });
    expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute('content', expect.stringContaining('Online auctions'));
    cleanup();
    document.title = 'untouched';
    renderPage({});
    expect(document.title).toBe('untouched');
    expect(hasExplicitTitle()).toBe(false);
  });
});
