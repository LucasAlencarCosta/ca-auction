import { useEffect, useRef, type RefObject } from 'react';

export const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export interface DialogBehaviorOptions {
  active: boolean;
  /** Called on Escape (only for the top-most active dialog). Omit to make Escape inert. */
  onEscape?: () => void;
  /** Element to focus on open; defaults to `[data-autofocus]`, then the first focusable, then the container. */
  initialFocus?: RefObject<HTMLElement>;
  /** Restore focus to the previously focused element on close. Default true. */
  restoreFocus?: boolean;
  /** Lock page scroll while active. Default true. */
  lockScroll?: boolean;
}

/** Stack of active dialogs: only the last one reacts to keys (a confirm dialog opened over a drawer, etc.). */
const stack: symbol[] = [];
let scrollLocks = 0;
let previousOverflow = '';

function lockBodyScroll(): () => void {
  if (scrollLocks++ === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  return () => {
    if (--scrollLocks === 0) document.body.style.overflow = previousOverflow;
  };
}

/**
 * Shared modal behavior (Modal, ConfirmDialog, mobile navigation drawer): moves focus in, traps Tab/Shift+Tab,
 * closes on Escape, locks page scroll and gives focus back to the opener. WCAG 2.1.2 / 2.4.3.
 */
export function useDialogBehavior(containerRef: RefObject<HTMLElement>, { active, onEscape, initialFocus, restoreFocus = true, lockScroll = true }: DialogBehaviorOptions): void {
  // callbacks live in refs so a re-render of the parent never re-runs the effect (which would steal focus again)
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;
  const initialRef = useRef(initialFocus);
  initialRef.current = initialFocus;

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;
    const id = Symbol('dialog');
    stack.push(id);
    const opener = document.activeElement;
    const unlock = lockScroll ? lockBodyScroll() : undefined;

    const focusables = () => [...container.querySelectorAll<HTMLElement>(FOCUSABLE)];
    (initialRef.current?.current ?? container.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0] ?? container).focus();

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === 'Escape' && escapeRef.current) {
        e.stopPropagation();
        escapeRef.current();
      } else if (e.key === 'Tab') {
        const nodes = focusables();
        if (nodes.length === 0) return e.preventDefault();
        const first = nodes[0]!;
        const last = nodes[nodes.length - 1]!;
        const current = document.activeElement;
        if (!container.contains(current)) (e.preventDefault(), first.focus());
        else if (e.shiftKey && (current === first || current === container)) (e.preventDefault(), last.focus());
        else if (!e.shiftKey && current === last) (e.preventDefault(), first.focus());
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(id), 1);
      unlock?.();
      if (restoreFocus && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [active, containerRef, lockScroll, restoreFocus]);
}
