'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

const REORDER_MS = 760;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function clearMotion(node: HTMLElement) {
  node.style.removeProperty('transition');
  node.style.removeProperty('transform');
  node.style.removeProperty('z-index');
  node.style.removeProperty('box-shadow');
}

export function useFlipList(rootRef: RefObject<HTMLElement | null>, orderKey: string) {
  const first = useRef(new Map<string, { top: number; left: number }>());

  // The DOM still has the previous order while this render runs. Snapshot it
  // before React commits the new order so the layout effect can invert.
  if (typeof window !== 'undefined' && rootRef.current && !prefersReducedMotion()) {
    const snap = new Map<string, { top: number; left: number }>();
    for (const node of rootRef.current.querySelectorAll<HTMLElement>('[data-flip-id]')) {
      const id = node.dataset.flipId;
      if (!id) continue;
      const rect = node.getBoundingClientRect();
      snap.set(id, { top: rect.top, left: rect.left });
    }
    if (snap.size > 0) first.current = snap;
  }

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const nodes = [...root.querySelectorAll<HTMLElement>('[data-flip-id]')];
    for (const node of nodes) clearMotion(node);
    if (prefersReducedMotion()) return;

    const stops: Array<() => void> = [];
    void root.offsetHeight;
    for (const node of nodes) {
      const id = node.dataset.flipId;
      if (!id) continue;
      const before = first.current.get(id);
      if (!before) continue;
      const after = node.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      const carriesBadge = Boolean(node.querySelector('[data-testid="best-price-badge"]'));
      node.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      node.style.zIndex = carriesBadge ? '3' : '1';
      if (carriesBadge) node.style.boxShadow = '0 8px 20px rgba(16, 24, 40, 0.08)';
      let inner = 0;
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => {
          node.style.transition = `transform ${REORDER_MS}ms cubic-bezier(0.4, 0.12, 0.2, 1)`;
          node.style.transform = 'translate3d(0, 0, 0)';
        });
      });
      const onEnd = (event: TransitionEvent) => {
        if (event.propertyName !== 'transform' || event.target !== node) return;
        clearMotion(node);
        node.removeEventListener('transitionend', onEnd);
      };
      node.addEventListener('transitionend', onEnd);
      stops.push(() => {
        cancelAnimationFrame(outer);
        if (inner) cancelAnimationFrame(inner);
        node.removeEventListener('transitionend', onEnd);
      });
    }
    return () => {
      for (const stop of stops) stop();
    };
  }, [orderKey, rootRef]);
}
