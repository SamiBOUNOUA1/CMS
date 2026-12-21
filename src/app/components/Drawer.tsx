'use client';

import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  /** Buttons row rendered at the bottom of the panel. */
  footer?: ReactNode;
  /** Tailwind width class for the panel, e.g. 'w-[min(100vw,1100px)]'. */
  widthCls?: string;
  /** Close when clicking the dark backdrop (default true). */
  closeOnBackdrop?: boolean;
  /** 'end' slides in from the trailing edge (right in LTR, left in RTL). Default 'end'. */
  side?: 'start' | 'end';
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Side drawer: Esc closes, focus moves into the panel and stays there (Tab cycles),
 * and focus returns to the element that opened it. Same semantics as Modal.tsx.
 */
export default function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  widthCls = 'w-[min(100vw,1100px)]',
  closeOnBackdrop = true,
  side = 'end',
}: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>('input, select, textarea') ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null);
      if (items.length === 0) { e.preventDefault(); return; }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const sideCls = side === 'start' ? 'justify-start' : 'justify-end';

  return (
    <div
      className={`fixed inset-0 bg-black/40 flex ${sideCls} z-[200]`}
      onMouseDown={e => { if (closeOnBackdrop && e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={`bg-g-surface h-full ${widthCls} shadow-google-2 flex flex-col outline-none`}
      >
        {title && (
          <div className="flex items-center justify-between px-6 py-4 border-b border-g-border">
            <h3 id={titleId} className="text-lg font-medium text-g-text m-0">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-9 h-9 rounded-full hover:bg-g-bg flex items-center justify-center text-g-text-2"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
              </svg>
            </button>
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-auto">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-6 py-4 border-t border-g-border">{footer}</div>}
      </div>
    </div>
  );
}
