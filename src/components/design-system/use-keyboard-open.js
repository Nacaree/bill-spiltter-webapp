"use client";

import { useSyncExternalStore } from "react";

// Phones shrink the visual viewport for the keyboard, not the layout viewport.
// Browser toolbars also change it, but by far less than any keyboard.
const KEYBOARD_MIN_HEIGHT = 150;

function subscribe(notify) {
  const viewport = window.visualViewport;
  viewport?.addEventListener("resize", notify);
  return () => viewport?.removeEventListener("resize", notify);
}
function keyboardOpen() {
  const viewport = window.visualViewport;
  if (!viewport) return false;
  // Undo pinch zoom, which shrinks the visual viewport as well.
  const visible = viewport.height * viewport.scale;
  return window.innerHeight - visible > KEYBOARD_MIN_HEIGHT;
}

export function useKeyboardOpen() {
  return useSyncExternalStore(subscribe, keyboardOpen, () => false);
}
