import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type ToastTone = 'info' | 'ok' | 'bad';

export interface ToastOptions {
  tone?: ToastTone;
  title?: string;
  /** Already translated message. */
  message: string;
  durationMs?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
}

interface ToastApi {
  show: (toast: ToastOptions) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);
const DEFAULT_DURATION_MS = 5000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((i) => i.id !== id)), []);
  const show = useCallback((toast: ToastOptions) => {
    const id = nextId.current++;
    setItems((list) => [...list, { ...toast, id }]);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message, title) => show({ tone: 'ok', message, title }),
      error: (message, title) => show({ tone: 'bad', message, title }),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* The region is always mounted so assistive tech registers the live region BEFORE toasts are added (polite; errors are alerts). */}
      <div className="toast-region" role="region" aria-label={t('a11y.toastRegion')} aria-live="polite" aria-relevant="additions" data-testid="toast-region">
        {items.map((item) => (
          <ToastView key={item.id} item={item} onDismiss={dismiss} dismissLabel={t('a11y.dismiss')} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** One toast. Auto-dismiss pauses while hovered or focused (WCAG 2.2.1 timing adjustable). */
function ToastView({ item, onDismiss, dismissLabel }: { item: ToastItem; onDismiss: (id: number) => void; dismissLabel: string }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onDismiss(item.id), item.durationMs ?? DEFAULT_DURATION_MS);
    return () => clearTimeout(timer);
  }, [paused, item.id, item.durationMs, onDismiss]);
  const tone = item.tone ?? 'info';
  return (
    <div
      className={`toast ${tone}`}
      role={tone === 'bad' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      data-testid="toast"
      data-tone={tone}
    >
      <div>
        {item.title && <b>{item.title} </b>}
        {item.message}
      </div>
      <button type="button" className="close" aria-label={dismissLabel} onClick={() => onDismiss(item.id)}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
