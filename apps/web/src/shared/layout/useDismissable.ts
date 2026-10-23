import { useEffect, type RefObject } from 'react';

/**
 * Popup behaviour for header dropdowns (WCAG 2.1.1 / 2.4.3): closes on outside press, on Escape (giving focus back to the trigger)
 * and when keyboard focus leaves the popup's container.
 */
export function useDismissable(containerRef: RefObject<HTMLElement>, triggerRef: RefObject<HTMLElement>, open: boolean, close: () => void): void {
  useEffect(() => {
    if (!open) return;
    const container = containerRef.current;
    const onPointer = (e: MouseEvent) => {
      if (!container?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close();
        triggerRef.current?.focus();
      }
    };
    const onFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && !container?.contains(next)) close();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    container?.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
      container?.removeEventListener('focusout', onFocusOut);
    };
  }, [open, close, containerRef, triggerRef]);
}
