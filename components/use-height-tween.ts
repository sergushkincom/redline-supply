'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

export const LAYOUT_MS = 380;

const EASE = `height ${LAYOUT_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`;

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function finishHeight(node: HTMLElement, to: number) {
  node.style.transition = 'none';
  node.style.height = `${to}px`;
}

export function tweenHeight(node: HTMLElement, from: number, to: number, onDone?: () => void): () => void {
  let settled = false;
  let timer = 0;
  const done = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    node.removeEventListener('transitionend', onEnd);
    onDone?.();
  };
  const onEnd = (event: TransitionEvent) => {
    if (event.target !== node || event.propertyName !== 'height') return;
    done();
  };

  if (prefersReducedMotion() || Math.abs(to - from) < 1) {
    finishHeight(node, to);
    onDone?.();
    return () => {
      settled = true;
    };
  }

  node.style.transition = 'none';
  node.style.overflow = 'hidden';
  node.style.height = `${from}px`;
  void node.offsetHeight;

  let inner = 0;
  const outer = requestAnimationFrame(() => {
    inner = requestAnimationFrame(() => {
      if (settled) return;
      node.style.transition = EASE;
      node.style.height = `${to}px`;
    });
  });
  node.addEventListener('transitionend', onEnd);
  timer = window.setTimeout(done, LAYOUT_MS + 80);

  return () => {
    settled = true;
    window.clearTimeout(timer);
    cancelAnimationFrame(outer);
    if (inner) cancelAnimationFrame(inner);
    node.removeEventListener('transitionend', onEnd);
  };
}

export function clearTween(node: HTMLElement) {
  node.style.removeProperty('height');
  node.style.removeProperty('overflow');
  node.style.removeProperty('transition');
}

// Snapshot heights before React commits, then ease to the new ones so the
// rows below slide instead of jumping. Same idea as FormKit AutoAnimate.
export function useHeightTween(rootRef: RefObject<HTMLElement | null>, version: string) {
  const before = useRef(new Map<string, number>());

  if (typeof window !== 'undefined' && rootRef.current && !prefersReducedMotion()) {
    const snap = new Map<string, number>();
    for (const node of rootRef.current.querySelectorAll<HTMLElement>('[data-height-id]')) {
      const id = node.dataset.heightId;
      if (!id) continue;
      snap.set(id, node.getBoundingClientRect().height);
    }
    if (snap.size > 0) before.current = snap;
  }

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) return;
    const nodes = [...root.querySelectorAll<HTMLElement>('[data-height-id]')];
    for (const node of nodes) {
      node.style.transition = 'none';
      node.style.height = '';
      node.style.overflow = '';
    }
    void root.offsetHeight;

    const stops: Array<() => void> = [];
    for (const node of nodes) {
      const id = node.dataset.heightId;
      if (!id) continue;
      const prev = before.current.get(id);
      if (prev === undefined) continue;
      const next = node.getBoundingClientRect().height;
      if (Math.abs(next - prev) < 1) continue;
      stops.push(
        tweenHeight(node, prev, next, () => {
          clearTween(node);
        }),
      );
    }
    return () => {
      for (const stop of stops) stop();
    };
  }, [version, rootRef]);
}
