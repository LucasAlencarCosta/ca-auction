import { ensurePass } from '@/shared/lib/turnstile';

/** Retries the invisible verification (forces a new read pass). Resolves when it succeeded. */
export const retryVerification = (): Promise<void> => ensurePass(true);
