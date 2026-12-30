import { useCallback, useEffect, useMemo, useRef } from "react";

interface RectState {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GlideOptions {
  /** Primary travel direction for elastic pull-and-engulf stretch. */
  axis?: "x" | "y";
  /** Fraction of travel distance added as mid-flight stretch (0 = pure glide, 0.4 = tactile liquid). */
  stretchFactor?: number;
  /** Cap on extra stretch length in pixels so long jumps stay graceful and sharp. */
  maxStretchPx?: number;
  /** Animation duration in milliseconds. */
  durationMs?: number;
}

/**
 * Ref-driven, compositor-friendly elastic "pull and engulf" gliding highlight.
 * Uses the Web Animations API (`cancel()` on fast sweeps) so rapid cursor movement stays
 * instantaneous with zero React re-renders and zero queued lag, while visibly stretching
 * toward the next item before settling smoothly into it.
 */
export function useGlideIndicator(options: GlideOptions = {}) {
  const {
    axis = "y",
    stretchFactor = 0.34,
    maxStretchPx = 30,
    durationMs = 310,
  } = options;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const itemsRef = useRef<Map<string, HTMLElement>>(new Map());
  const prevRectRef = useRef<RectState | null>(null);
  const animRef = useRef<Animation | null>(null);
  const activeIdRef = useRef<string | null>(null);

  const registerItem = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) itemsRef.current.set(id, el);
      else itemsRef.current.delete(id);
    },
    [],
  );

  const applyRect = (pill: HTMLDivElement, r: RectState) => {
    pill.style.width = `${r.w}px`;
    pill.style.height = `${r.h}px`;
    pill.style.transform = `translate3d(${r.x}px, ${r.y}px, 0)`;
  };

  const moveToElement = useCallback(
    (el: HTMLElement | null | undefined, id?: string) => {
      const pill = pillRef.current;
      const container = containerRef.current;
      if (!pill || !container || !el) return;

      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      if (eRect.width <= 0 || eRect.height <= 0) return;

      const target: RectState = {
        x: eRect.left - cRect.left + container.scrollLeft,
        y: eRect.top - cRect.top + container.scrollTop,
        w: eRect.width,
        h: eRect.height,
      };

      // Skip duplicate re-trigger on the exact same hovered element while visible
      if (id && id === activeIdRef.current && prevRectRef.current) {
        return;
      }
      if (id) activeIdRef.current = id;

      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      const from = prevRectRef.current;
      prevRectRef.current = target;
      pill.setAttribute("data-visible", "true");

      // Cancel any prior flight so rapid sweeps bend smoothly toward live cursor position
      animRef.current?.cancel();
      animRef.current = null;

      if (!from || reduced || typeof pill.animate !== "function") {
        applyRect(pill, target);
        return;
      }

      // Build elastic pull-and-engulf keyframe bridging toward target along travel axis
      let mid: RectState;
      if (axis === "x") {
        const dx = target.x - from.x;
        const extra = Math.min(Math.abs(dx) * stretchFactor, maxStretchPx);
        const startX = dx >= 0 ? from.x + dx * 0.42 : target.x - extra * 0.15;
        const endX = dx >= 0 ? target.x + target.w + extra * 0.15 : from.x + from.w + dx * 0.42;
        mid = {
          x: startX,
          y: target.y + (target.h - from.h) * 0.08,
          w: Math.max(target.w, endX - startX),
          h: Math.max(from.h, target.h) * 0.94, // subtle squash in cross-axis
        };
        // Keep vertical center locked while cross-axis squashes
        mid.y = target.y + (target.h - mid.h) / 2;
      } else {
        const dy = target.y - from.y;
        const extra = Math.min(Math.abs(dy) * stretchFactor, maxStretchPx);
        const startY = dy >= 0 ? from.y + dy * 0.36 : target.y - extra * 0.12;
        const endY = dy >= 0 ? target.y + target.h + extra * 0.12 : from.y + from.h + dy * 0.36;
        mid = {
          x: target.x,
          y: startY,
          w: target.w * 0.985, // faint inward pinch on horizontal cross-axis during rush
          h: Math.max(target.h, endY - startY),
        };
        mid.x = target.x + (target.w - mid.w) / 2;
      }

      // Commit target immediately as resting style so layout remains exact when animation ends
      applyRect(pill, target);

      const anim = pill.animate(
        [
          {
            transform: `translate3d(${from.x}px, ${from.y}px, 0)`,
            width: `${from.w}px`,
            height: `${from.h}px`,
            offset: 0,
            easing: "cubic-bezier(0.22, 0.85, 0.36, 1)",
          },
          {
            transform: `translate3d(${mid.x}px, ${mid.y}px, 0)`,
            width: `${mid.w}px`,
            height: `${mid.h}px`,
            offset: 0.38,
            easing: "cubic-bezier(0.22, 1.24, 0.36, 1)",
          },
          {
            transform: `translate3d(${target.x}px, ${target.y}px, 0)`,
            width: `${target.w}px`,
            height: `${target.h}px`,
            offset: 1,
          },
        ],
        {
          duration: durationMs,
          fill: "none",
        },
      );
      animRef.current = anim;
      anim.onfinish = () => {
        if (animRef.current === anim) animRef.current = null;
      };
    },
    [axis, stretchFactor, maxStretchPx, durationMs],
  );

  const moveToId = useCallback(
    (id: string | null) => {
      if (!id) {
        activeIdRef.current = null;
        prevRectRef.current = null;
        animRef.current?.cancel();
        animRef.current = null;
        pillRef.current?.setAttribute("data-visible", "false");
        return;
      }
      const el = itemsRef.current.get(id);
      if (el) moveToElement(el, id);
    },
    [moveToElement],
  );

  const hide = useCallback(() => {
    activeIdRef.current = null;
    prevRectRef.current = null;
    animRef.current?.cancel();
    animRef.current = null;
    pillRef.current?.setAttribute("data-visible", "false");
  }, []);

  // Re-snap pill bounds automatically on container resize or font-metric reflow
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const id = activeIdRef.current;
      const pill = pillRef.current;
      if (!id || !pill) return;
      const el = itemsRef.current.get(id);
      if (!el) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      if (eRect.width <= 0 || eRect.height <= 0) return;
      const next: RectState = {
        x: eRect.left - cRect.left + container.scrollLeft,
        y: eRect.top - cRect.top + container.scrollTop,
        w: eRect.width,
        h: eRect.height,
      };
      animRef.current?.cancel();
      animRef.current = null;
      prevRectRef.current = next;
      applyRect(pill, next);
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  return useMemo(
    () => ({ containerRef, pillRef, registerItem, moveToElement, moveToId, hide }),
    [registerItem, moveToElement, moveToId, hide],
  );
}
