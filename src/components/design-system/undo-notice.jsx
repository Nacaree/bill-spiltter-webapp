"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

/**
 * Confirms something that can be taken back. Give it a key per event: it takes
 * focus when it appears, because the form that held focus is usually gone.
 */
export function UndoNotice({
  className,
  onUndo,
  onDismiss,
  returnFocusRef,
  children,
}) {
  const notice = useRef(null);
  const [held, setHeld] = useState(false);
  useEffect(() => notice.current.focus({ preventScroll: true }), []);

  const handBack = () => returnFocusRef.current?.focus({ preventScroll: true });
  const dismiss = useEffectEvent(() => {
    if (notice.current?.contains(document.activeElement)) handBack();
    onDismiss();
  });
  // Undo steps aside after a while, but never while someone is on it.
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => dismiss(), 8000);
    return () => clearTimeout(timer);
  }, [held]);

  return (
    <div
      ref={notice}
      tabIndex={-1}
      role="status"
      className={className}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
    >
      {children}
      <button
        type="button"
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        onClick={() => {
          onUndo();
          handBack();
        }}
      >
        Undo
      </button>
    </div>
  );
}
