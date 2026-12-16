/**
 * @file Shared Portal, ModalOverlay, FloatingPopover, and ToastPortal primitives
 * enforcing TYYOJ's strict root stacking hierarchy without backdrop-filter/overflow traps.
 *
 * Layering scale:
 * - `-z-10`: TwilightBackdrop background canvas
 * - `z-0`: Normal page cards and app shell
 * - `z-20`: Sticky in-page subheaders and save bars
 * - `z-30`: Sticky sidebars cleanly offset below Navbar
 * - `z-40`: Global sticky Navbar (`h-14`)
 * - `z-50`: Floating popovers, dropdown menus, and tooltips (via FloatingPopover)
 * - `z-[60]`: Portaled modals, dialogs, drawers, command palette, and fullscreen workspace
 * - `z-[70]`: Portaled global toast notifications
 */

import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const escapeCloseStack: Array<() => void> = [];
let keyListenerAttached = false;

function handleGlobalEscapeKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || escapeCloseStack.length === 0) return;
  const topHandler = escapeCloseStack[escapeCloseStack.length - 1];
  if (topHandler) {
    e.preventDefault();
    topHandler();
  }
}

function registerEscapeHandler(handler: () => void): () => void {
  escapeCloseStack.push(handler);
  if (!keyListenerAttached && typeof document !== 'undefined') {
    document.addEventListener('keydown', handleGlobalEscapeKey);
    keyListenerAttached = true;
  }
  return () => {
    const idx = escapeCloseStack.lastIndexOf(handler);
    if (idx !== -1) {
      escapeCloseStack.splice(idx, 1);
    }
    if (escapeCloseStack.length === 0 && keyListenerAttached && typeof document !== 'undefined') {
      document.removeEventListener('keydown', handleGlobalEscapeKey);
      keyListenerAttached = false;
    }
  };
}

export const Portal: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
};

export interface ModalOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  role?: 'dialog' | 'alertdialog';
  ariaLabel?: string;
  alignTop?: boolean;
  zClass?: string;
  backdropClass?: string;
  containerClassName?: string;
  children: React.ReactNode;
}

export const ModalOverlay: React.FC<ModalOverlayProps> = ({
  isOpen,
  onClose,
  role = 'dialog',
  ariaLabel,
  alignTop = false,
  zClass = 'z-[60]',
  backdropClass = 'bg-slate-950/60 dark:bg-black/75 backdrop-blur-sm',
  containerClassName = 'max-w-lg',
  children,
}) => {
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    return registerEscapeHandler(() => closeRef.current());
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <Portal>
      <div
        role={role}
        aria-modal="true"
        aria-label={ariaLabel}
        className={`fixed inset-0 ${zClass} flex ${
          alignTop ? 'items-start justify-center pt-[12vh]' : 'items-center justify-center'
        } p-4`}
      >
        <div
          aria-hidden="true"
          onMouseDown={onClose}
          className={`absolute inset-0 z-0 ${backdropClass}`}
        />
        <div
          className={`relative z-10 w-full ${containerClassName} max-w-[calc(100vw-2rem)]`}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {children}
        </div>
      </div>
    </Portal>
  );
};

export interface FloatingPopoverProps {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  align?: 'left' | 'right';
  matchWidth?: boolean;
  minWidth?: number;
  offsetY?: number;
  className?: string;
  role?: string;
  dataMenuAttr?: string;
  children: React.ReactNode;
}

export const FloatingPopover: React.FC<FloatingPopoverProps> = ({
  isOpen,
  anchorRef,
  onClose,
  align = 'left',
  matchWidth = false,
  minWidth,
  offsetY = 6,
  className = '',
  role,
  dataMenuAttr,
  children,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useLayoutEffect(() => {
    if (!isOpen) return undefined;

    const updatePosition = () => {
      const anchor = anchorRef.current;
      const menu = menuRef.current;
      if (!anchor || !menu) return;

      const rect = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const edgePad = 8;

      if (matchWidth) {
        const w = Math.max(rect.width, minWidth ?? 0);
        menu.style.minWidth = `${Math.round(w)}px`;
      } else if (minWidth) {
        menu.style.minWidth = `${minWidth}px`;
      }

      const menuRect = menu.getBoundingClientRect();
      const menuW = Math.min(menuRect.width || 240, vw - edgePad * 2);
      const menuH = menuRect.height || 0;

      let left = align === 'right' ? rect.right - menuW : rect.left;
      left = Math.max(edgePad, Math.min(vw - menuW - edgePad, left));

      let top = rect.bottom + offsetY;
      const spaceBelow = vh - rect.bottom - edgePad;
      const spaceAbove = rect.top - edgePad;
      if (menuH > 0 && spaceBelow < menuH && spaceAbove > spaceBelow) {
        top = Math.max(edgePad, rect.top - menuH - offsetY);
      } else {
        top = Math.max(edgePad, Math.min(vh - Math.min(menuH || 80, vh - edgePad * 2) - edgePad, top));
      }

      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
      menu.style.maxWidth = `${vw - edgePad * 2}px`;
      menu.style.visibility = 'visible';
    };

    updatePosition();
    const rafId = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, anchorRef, align, matchWidth, minWidth, offsetY]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeRef.current();
    };

    document.addEventListener('mousedown', handlePointerDown);
    const unregisterEsc = registerEscapeHandler(() => closeRef.current());
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      unregisterEsc();
    };
  }, [isOpen, anchorRef]);

  if (!isOpen) return null;

  const extraAttrs = dataMenuAttr ? { [dataMenuAttr]: 'true' } : {};

  return (
    <Portal>
      <div
        ref={menuRef}
        role={role}
        {...extraAttrs}
        style={{ position: 'fixed', top: 0, left: 0, visibility: 'hidden' }}
        className={`z-50 ${className}`}
      >
        {children}
      </div>
    </Portal>
  );
};

export const ToastPortal: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Portal>
    <div className="fixed bottom-5 right-4 left-4 sm:left-auto sm:right-6 z-[70] pointer-events-none flex justify-end">
      <div className="pointer-events-auto max-w-[calc(100vw-2rem)]">{children}</div>
    </div>
  </Portal>
);
