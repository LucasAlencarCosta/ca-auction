import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { startPassRenewal, type PassStatus } from './turnstile';

const TurnstileContext = createContext<{ status: PassStatus }>({ status: 'pending' });

/** Obtains the read pass when the app starts and renews it before it expires. */
export function TurnstileProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<PassStatus>('pending');
  useEffect(() => startPassRenewal(setStatus), []);
  return <TurnstileContext.Provider value={{ status }}>{children}</TurnstileContext.Provider>;
}

export const useTurnstileStatus = (): PassStatus => useContext(TurnstileContext).status;
