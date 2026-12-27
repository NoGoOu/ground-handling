"use client";

import { useEffect, useEffectEvent, useRef, type MouseEvent, type PointerEvent } from "react";

/** Below this many pixels it is a click. */
const SLACK_PX = 4;

export interface Drag {
  /** Pixels from where it started. */
  dx: number;
  x: number;
  y: number;
}

/**
 * Dragging with a mouse, a pen or a finger: `start` goes on the pointer down of
 * what is dragged, `bind` on the same element. Escape gives it up.
 */
export function useDrag<T>({ onMove, onDrop, onCancel }: {
  onMove: (what: T, drag: Drag) => void;
  onDrop: (what: T, drag: Drag) => void;
  onCancel: () => void;
}) {
  const held = useRef<{ what: T; x: number; y: number; moving: boolean } | null>(null);
  /** The click that ends a drag is not a click. */
  const dragged = useRef(false);

  const cancel = () => {
    if (held.current?.moving) onCancel();
    held.current = null;
  };
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape" && held.current?.moving) {
      event.stopPropagation();
      cancel();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onEscape(event);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  const of = (event: PointerEvent, from: { x: number }): Drag => ({ dx: event.clientX - from.x, x: event.clientX, y: event.clientY });

  return {
    start(event: PointerEvent, what: T) {
      if (event.button !== 0 || !event.isPrimary) return;
      held.current = { what, x: event.clientX, y: event.clientY, moving: false };
      dragged.current = false;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    bind: {
      onPointerMove(event: PointerEvent) {
        const current = held.current;
        if (!current) return;
        if (!current.moving && Math.hypot(event.clientX - current.x, event.clientY - current.y) < SLACK_PX) return;
        current.moving = true;
        dragged.current = true;
        onMove(current.what, of(event, current));
      },
      onPointerUp(event: PointerEvent) {
        const current = held.current;
        held.current = null;
        if (current?.moving) onDrop(current.what, of(event, current));
      },
      onPointerCancel: cancel,
      onClickCapture(event: MouseEvent) {
        if (!dragged.current) return;
        dragged.current = false;
        event.stopPropagation();
        event.preventDefault();
      },
    },
  };
}
