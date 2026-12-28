"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useDesignReducedMotion } from "./use-design-reduced-motion";

/*
 * Runs an Atelier sculpture. A piece is a small physics model:
 *
 *   aim(nets)            new balances to move towards
 *   settle()             jump there, for reduced motion
 *   advance(time, step)  one physics step, in seconds
 *   frame()              { part: { attribute, style } } for every moving part
 *   hold, drag, release  someone has hold of it (optional)
 *   pull(point)          what would still be owed if left here (optional)
 *   landed()             who a spin just stopped on, once, or null (optional)
 *
 * It rests offscreen, in hidden tabs, and whenever `playing` is false.
 * React paints the first frame; after that the loop owns every moving part.
 */
export const DRAWING_WIDTH = 360;
export const round = (value) => value.toFixed(2);
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function spring(body, target, stiffness, damping, step) {
  body.speed += (stiffness * (target - body.at) - damping * body.speed) * step;
  body.at += body.speed * step;
}

function paint(stage, frame) {
  for (const node of stage.querySelectorAll("[data-part]")) {
    const { style, ...attributes } = frame[node.dataset.part];
    for (const name in attributes) node.setAttribute(name, attributes[name]);
    for (const name in style) node.style.setProperty(name, style[name]);
  }
}

export function useKinetics({
  create,
  nets,
  scale,
  canPull,
  onPull,
  onPulled,
  onLand,
  playing = true,
}) {
  const stage = useRef(null);
  const [piece] = useState(() => create(nets, scale));
  const [first] = useState(() => piece.frame());
  const gesture = useRef(null);
  const reducedMotion = useDesignReducedMotion();
  const still = reducedMotion !== false;
  const key = nets.join();

  useEffect(() => piece.aim(key.split(",").map(Number)), [piece, key]);
  const land = useEffectEvent((index) => onLand?.(index));
  // No loop here, so every render is drawn at rest.
  useEffect(() => {
    if (!still) return;
    piece.settle();
    paint(stage.current, piece.frame());
  });

  useEffect(() => {
    if (still) return;
    const node = stage.current;
    let frame;
    let last;
    let inView = false;
    function tick(now) {
      // A slow or resumed frame is split up, never taken in one big leap.
      let left = Math.min(0.1, (now - (last ?? now)) / 1000);
      last = now;
      while (left > 0) {
        const step = Math.min(left, 1 / 90);
        piece.advance(now / 1000, step);
        left -= step;
      }
      paint(node, piece.frame());
      const winner = piece.landed?.() ?? null;
      if (winner !== null) land(winner);
      frame = requestAnimationFrame(tick);
    }
    function update() {
      cancelAnimationFrame(frame);
      last = undefined;
      const running = playing && inView && !document.hidden;
      if (running) frame = requestAnimationFrame(tick);
      node.dataset.motion = running ? "running" : "paused";
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      delete node.dataset.motion;
    };
  }, [piece, still, playing]);

  function pointOf(event) {
    const box = stage.current.getBoundingClientRect();
    const unit = box.width / DRAWING_WIDTH;
    return {
      x: (event.clientX - box.left) / unit,
      y: (event.clientY - box.top) / unit,
    };
  }
  function letGo() {
    const held = gesture.current;
    if (held?.down && held.moving) {
      piece.release?.();
      if (held.pulling) onPulled?.();
    }
    // `moving` is kept so the click that ends a drag can be told apart.
    if (gesture.current) gesture.current.down = false;
  }

  const handlers = {
    onPointerDown(event) {
      if (!event.isPrimary || event.button) return;
      const handle = event.target.closest("[data-grab]");
      const index = handle ? Number(handle.dataset.index) : -1;
      gesture.current = {
        down: true,
        moving: false,
        index,
        pulling: handle?.dataset.grab === "pull" && Boolean(canPull?.(index)),
        from: { x: event.clientX, y: event.clientY },
      };
    },
    onPointerMove(event) {
      const held = gesture.current;
      if (!held?.down) return;
      const point = pointOf(event);
      if (!held.moving) {
        const { from } = held;
        if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < 6)
          return;
        held.moving = true;
        stage.current.setPointerCapture(event.pointerId);
        piece.hold?.(held.index, point, held.pulling);
      }
      if (held.pulling) onPull(held.index, piece.pull(point));
      else if (!still) piece.drag?.(point);
    },
    onPointerUp: letGo,
    onPointerCancel: letGo,
    onClickCapture(event) {
      // Letting go of a disc is not a tap on it. Keyboard clicks have no detail.
      if (event.detail && gesture.current?.moving) event.stopPropagation();
    },
  };

  return { stage, piece, first, handlers, still };
}
