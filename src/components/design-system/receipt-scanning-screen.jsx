"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import Image from "next/image";
import { DesignButton } from "./primitives";
import { receiptLoadingTiming } from "./motion-tokens";
import {
  ReceiptLoadingPhotoEffect,
  ReceiptLoadingStatus,
} from "./receipt-loading";
import { captureReceiptPhoto } from "./receipt-review-transition";
import { useDesignReducedMotion } from "./use-design-reduced-motion";
import receiptPhotoExample from "./assets/receipt-photo-example.webp";
import styles from "./receipt-scanning-screen.module.css";

/**
 * The chosen loading motion on a bill's own page. The scan is an example, so it
 * runs for a set time, then hands over the photo's place for the review to use.
 */
export function ReceiptScanningScreen({
  photo = { src: receiptPhotoExample, sample: true },
  playing,
  finishing,
  onFinishing,
  onScanned,
  onCancel,
}) {
  const image = useRef(null);
  const [failed, setFailed] = useState(false);
  const reducedMotion = useDesignReducedMotion();
  const read = useEffectEvent(() => {
    if (reducedMotion === false) onFinishing();
    else onScanned(null);
  });
  const leave = useEffectEvent(() =>
    onScanned(failed ? null : captureReceiptPhoto(image.current)),
  );

  useEffect(() => {
    // Nothing moves on underneath an open drawer.
    if (!playing || finishing) return;
    const timer = setTimeout(() => read(), receiptLoadingTiming.exampleRead);
    return () => clearTimeout(timer);
  }, [playing, finishing]);
  useEffect(() => {
    if (!finishing) return;
    const timer = setTimeout(() => leave(), receiptLoadingTiming.finish);
    return () => clearTimeout(timer);
  }, [finishing]);

  return (
    <section
      className={styles.scanning}
      aria-label="Receipt scan"
      data-finishing={finishing || undefined}
      style={{ "--receipt-exit": `${receiptLoadingTiming.finish}ms` }}
    >
      <div className={styles.stage}>
        {failed ? (
          <p className={styles.unavailable}>
            <strong>Photo preview unavailable</strong>
            We can still read it.
          </p>
        ) : (
          <Image
            ref={image}
            src={photo.src}
            alt={
              photo.sample
                ? "Example restaurant receipt photo"
                : "Your receipt photo"
            }
            fill
            unoptimized
            sizes="(max-width: 600px) 100vw, 560px"
            onError={() => setFailed(true)}
          />
        )}
        <ReceiptLoadingPhotoEffect
          motion="scan-frame"
          playing={playing}
          finishing={finishing}
        />
      </div>
      <div className={styles.status}>
        <ReceiptLoadingStatus
          motion="scan-frame"
          playing={playing}
          finishing={finishing}
        />
      </div>
      <DesignButton
        variant="ghost"
        className={styles.cancel}
        disabled={finishing}
        onClick={onCancel}
      >
        Cancel scan
      </DesignButton>
    </section>
  );
}
