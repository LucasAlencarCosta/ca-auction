import { type ReactNode } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import { AuthProvider } from '@/domains/auth';
import { i18n, initI18n } from '@/shared/i18n';
import { TurnstileProvider } from '@/shared/lib/TurnstileProvider';
import { queryClient as defaultQueryClient } from '@/shared/lib/queryClient';
import { ToastProvider } from '@/shared/ui';

initI18n();

export interface AppProvidersProps {
  children: ReactNode;
  /** Override in tests to get an isolated cache. */
  queryClient?: QueryClient;
}

/** Order matters: Query (data) > I18n > Turnstile (read pass) > Auth (needs Query + pass) > Toast. */
export function AppProviders({ children, queryClient = defaultQueryClient }: AppProvidersProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <TurnstileProvider>
          <AuthProvider>
            <ToastProvider>{children}</ToastProvider>
          </AuthProvider>
        </TurnstileProvider>
      </I18nextProvider>
    </QueryClientProvider>
  );
}
