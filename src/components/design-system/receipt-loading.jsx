"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { DesignButton } from "./primitives";
import { useDesignReducedMotion } from "./use-design-reduced-motion";
import { receiptLoadingTiming } from "./motion-tokens";
import receiptPhoto from "./assets/receipt-photo-example.webp";
import styles from "./receipt-loading.module.css";

export const receiptLoadingOptions = [
  {
    id: "pass",
    name: "One-way scan",
    description:
      "Light reads down the photo, fades out, then starts again at the top.",
  },
  {
    id: "shimmer",
    name: "Soft shimmer",
    description: "A broad diagonal highlight passes gently across the receipt.",
  },
  {
    id: "frame",
    name: "Breathing frame",
    description: "The corners brighten and soften while the photo stays still.",
  },
  {
    id: "orbit",
    name: "Circular loader",
    description: "A small rotating arc does the work beneath a still receipt.",
  },
  {
    id: "dots",
    name: "Pulsing dots",
    description: "Three soft pulses keep the loading state simple and quiet.",
  },
  {
    id: "scan-frame",
    name: "Scan + breathing frame",
    description:
      "Thin lavender light and coordinated corners. Preview the finish to see the photo settle into review.",
  },
];

function useLoadingPlayback(playing) {
  const root = useRef(null);
  const [visible, setVisible] = useState(false);
  const reducedMotion = useDesignReducedMotion();
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    const forcedColors = window.matchMedia("(forced-colors: active)");
    let inView = false;
    function update() {
      setVisible(
        inView &&
          !document.hidden &&
          !forcedColors.matches &&
          !document.body.hasAttribute("data-scroll-locked"),
      );
    }
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(node);
    const dialogs = new MutationObserver(update);
    dialogs.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-scroll-locked"],
    });
    document.addEventListener("visibilitychange", update);
    forcedColors.addEventListener("change", update);
    return () => {
      observer.disconnect();
      dialogs.disconnect();
      document.removeEventListener("visibilitychange", update);
      forcedColors.removeEventListener("change", update);
    };
  }, []);
  return { root, active: playing && visible && reducedMotion === false };
}

export function ReceiptLoadingPhotoEffect({
  motion,
  playing,
  finishing = false,
}) {
  const { root, active } = useLoadingPlayback(playing);
  return (
    <span
      ref={root}
      className={styles.photoEffect}
      data-loading-effect={motion}
      data-playing={active && !finishing}
      data-finishing={finishing}
      style={
        motion === "scan-frame"
          ? {
              "--receipt-loading-cycle": `${receiptLoadingTiming.cycle}ms`,
              "--receipt-loading-finish": `${receiptLoadingTiming.finish}ms`,
            }
          : undefined
      }
      aria-hidden="true"
    >
      {(motion === "pass" || motion === "scan-frame") && (
        <span className={styles.scanLine} />
      )}
      {motion === "shimmer" && <span className={styles.shimmer} />}
      {(motion === "frame" || motion === "scan-frame") && (
        <svg
          className={styles.frame}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <path
            d="M4 18V7Q4 4 7 4H18M82 4H93Q96 4 96 7V18M96 82V93Q96 96 93 96H82M18 96H7Q4 96 4 93V82"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
          />
        </svg>
      )}
    </span>
  );
}

export function ReceiptLoadingStatus({ motion, playing, finishing = false }) {
  const { root, active } = useLoadingPlayback(playing);
  return (
    <div
      ref={root}
      className={styles.status}
      data-playing={active && !finishing}
      data-finishing={finishing}
      style={{ "--receipt-loading-finish": `${receiptLoadingTiming.finish}ms` }}
      role="status"
    >
      <div className={styles.statusLine}>
        {motion === "orbit" ? (
          <svg
            className={styles.orbit}
            width="24"
            height="24"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              cx="12"
              cy="12"
              r="9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              opacity="0.15"
            />
            <circle
              cx="12"
              cy="12"
              r="9"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="32 25"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <span className={styles.dots} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        )}
        <span>Reading your receipt</span>
      </div>
      <small>You’ll check everything before it’s added.</small>
    </div>
  );
}

export function ReceiptLoadingGallery({
  playing,
  onPlayingChange,
  selected,
  onPreview,
}) {
  const id = "receipt-loading";
  return (
    <section id={id} className={styles.gallery} aria-labelledby={`${id}-title`}>
      <div className={styles.intro}>
        <div>
          <span className={styles.eyebrow}>DESIGN 03 · LOADING MOTION</span>
          <h3 id={`${id}-title`}>Receipt loading animations</h3>
          <p>
            Five individual styles, plus scan and breathing frame together. Try
            them in Ready for a close-up.
          </p>
        </div>
        <DesignButton
          variant="secondary"
          aria-pressed={!playing}
          onClick={() => onPlayingChange(!playing)}
        >
          {playing ? "Pause comparisons" : "Play comparisons"}
        </DesignButton>
      </div>
      <div className={styles.grid}>
        {receiptLoadingOptions.map((option, index) => (
          <article
            key={option.id}
            id={`receipt-loading-${option.id}`}
            className={styles.card}
            data-loading-option={option.id}
            data-selected={selected === option.id}
          >
            <div className={styles.caption}>
              <span>0{index + 1}</span>
              <h4>{option.name}</h4>
            </div>
            <div className={styles.photo}>
              <Image
                src={receiptPhoto}
                alt="Example restaurant receipt photo"
                fill
                unoptimized
                sizes="(max-width: 700px) 340px, 300px"
              />
              <ReceiptLoadingPhotoEffect motion={option.id} playing={playing} />
            </div>
            <ReceiptLoadingStatus motion={option.id} playing={playing} />
            <p className={styles.description}>{option.description}</p>
            <DesignButton
              variant="secondary"
              icon="arrow"
              iconPosition="end"
              aria-label={`Preview in design 3: ${option.name}`}
              aria-pressed={selected === option.id}
              onClick={() => onPreview(option.id)}
            >
              Preview in design 3
            </DesignButton>
            {option.id === "scan-frame" && (
              <DesignButton
                variant="secondary"
                icon="check"
                aria-label="Preview scan to review: Scan + breathing frame"
                onClick={() => onPreview(option.id, true)}
              >
                Preview scan to review
              </DesignButton>
            )}
          </article>
        ))}
      </div>
      <div className={styles.footer}>
        <span role="status">
          Viewing in design 3:{" "}
          {receiptLoadingOptions.find((option) => option.id === selected)
            ?.name ?? "Original back-and-forth"}
        </span>
        <DesignButton variant="ghost" onClick={() => onPreview("original")}>
          Compare original motion
        </DesignButton>
      </div>
    </section>
  );
}
