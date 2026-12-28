"use client";

import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { receiptLoadingTiming } from "./motion-tokens";
import styles from "./receipt-review-transition.module.css";

function containedRect(bounds, ratio) {
  const width = Math.min(bounds.width, bounds.height * ratio);
  const height = width / ratio;
  return {
    left: bounds.left + (bounds.width - width) / 2,
    top: bounds.top + (bounds.height - height) / 2,
    width,
    height,
  };
}

/** Leave out `phone` where the page itself, not a frame, holds the photo. */
export function captureReceiptPhoto(image, phone) {
  if (!image?.naturalWidth || !image.naturalHeight) return null;
  const ratio = image.naturalWidth / image.naturalHeight;
  const bounds = image.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return null;
  return {
    ratio,
    rect: containedRect(bounds, ratio),
    phoneHeight: phone?.getBoundingClientRect().height,
  };
}

export function ReceiptReviewTransition({
  source,
  photo,
  targetRef,
  phoneRef,
  onComplete,
  reducedMotion,
}) {
  const flying = useRef(null);

  useLayoutEffect(() => {
    const node = flying.current;
    const target = targetRef.current;
    const phone = phoneRef.current;
    if (!node || !target || !phone || reducedMotion !== false) {
      onComplete();
      return;
    }
    const destination = containedRect(
      target.getBoundingClientRect(),
      source.ratio,
    );
    const scale = destination.width / source.rect.width;
    if (!Number.isFinite(scale) || scale <= 0) {
      onComplete();
      return;
    }
    const targetVisibility = target.style.visibility;
    target.style.visibility = "hidden";
    const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
    const travel = {
      duration: receiptLoadingTiming.photoTravel,
      easing,
      fill: "both",
    };
    const animations = [];
    const resizes = source.phoneHeight !== undefined;
    const destinationHeight = phone.getBoundingClientRect().height;
    const originalHeight = phone.style.height;
    if (resizes) phone.style.height = `${source.phoneHeight}px`;
    let cancelled = false;
    function settle() {
      if (!cancelled) onComplete();
    }
    function visibility() {
      if (document.hidden) settle();
    }
    // Start before the next paint; a Strict Mode cleanup can cancel this frame
    // without briefly playing and restarting the shared photo.
    const frame = requestAnimationFrame(() => {
      animations.push(
        node.animate(
          [
            { transform: "translate(0, 0) scale(1)", borderRadius: "0px" },
            {
              transform: `translate(${destination.left - source.rect.left}px, ${destination.top - source.rect.top}px) scale(${scale})`,
              borderRadius: `${5 / scale}px`,
            },
          ],
          travel,
        ),
      );
      if (resizes)
        animations.push(
          phone.animate(
            [
              { height: `${source.phoneHeight}px` },
              { height: `${destinationHeight}px` },
            ],
            travel,
          ),
        );
      const heading = phone.querySelector("[data-review-heading]");
      if (heading)
        animations.push(
          heading.animate([{ opacity: 0 }, { opacity: 1 }], {
            ...travel,
            duration: 200,
          }),
        );
      const card = phone.querySelector("[data-receipt-card]");
      if (card)
        animations.push(
          card.animate([{ opacity: 0 }, { opacity: 1 }], {
            ...travel,
            duration: 180,
          }),
        );
      for (const group of phone.querySelectorAll("[data-review-reveal]")) {
        animations.push(
          group.animate(
            [
              { opacity: 0, transform: "translateY(6px)" },
              { opacity: 1, transform: "translateY(0)" },
            ],
            {
              ...travel,
              duration: receiptLoadingTiming.reviewReveal,
              delay: receiptLoadingTiming.reviewDelay,
            },
          ),
        );
      }
      Promise.all(animations.map((animation) => animation.finished))
        .then(settle)
        .catch(() => {});
    });
    window.addEventListener("resize", settle);
    window.addEventListener("scroll", settle, { capture: true, passive: true });
    window.visualViewport?.addEventListener("resize", settle);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      animations.forEach((animation) => animation.cancel());
      if (resizes) phone.style.height = originalHeight;
      target.style.visibility = targetVisibility;
      window.removeEventListener("resize", settle);
      window.removeEventListener("scroll", settle, true);
      window.visualViewport?.removeEventListener("resize", settle);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [source, targetRef, phoneRef, onComplete, reducedMotion]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={flying}
      className={styles.photo}
      data-receipt-photo-transition
      aria-hidden="true"
      style={{
        left: source.rect.left,
        top: source.rect.top,
        width: source.rect.width,
        height: source.rect.height,
      }}
    >
      <Image
        src={photo.src}
        alt=""
        fill
        unoptimized
        sizes="400px"
        className={styles.image}
      />
    </div>,
    document.body,
  );
}
