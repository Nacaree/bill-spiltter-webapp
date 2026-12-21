"use client";

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import { ReceiptReviewForm } from "@/components/receipt-review-form";
import { parseAddParticipant } from "@/lib/bill-input";
import { formatMoney, parseMoneyToMinor } from "@/lib/money";
import { parseReceiptConfirmation } from "@/lib/receipt-input";
import { DesignButton } from "./primitives";
import { ReceiptArt } from "./receipt-art";
import { Check } from "./icons/animate-ui/check";
import { Upload } from "./icons/animate-ui/upload";
import {
  ReceiptLoadingGallery,
  ReceiptLoadingPhotoEffect,
  ReceiptLoadingStatus,
} from "./receipt-loading";
import { receiptLoadingTiming } from "./motion-tokens";
import { useDesignReducedMotion } from "./use-design-reduced-motion";
import {
  captureReceiptPhoto,
  ReceiptReviewTransition,
} from "./receipt-review-transition";
import receiptPhotoExample from "./assets/receipt-photo-example.webp";
import styles from "./receipt-scan-showcase.module.css";

const directions = [
  {
    id: "spotlight",
    name: "Receipt spotlight",
    description: "A little breathing room. One clear next step.",
    note: "A natural companion to the Add to bill drawer, with a softer introduction to scanning.",
  },
  {
    id: "guided",
    name: "A little guidance",
    description: "See the steps before you start.",
    note: "A visible path from photo to shared expense, with helpful guidance along the way.",
  },
  {
    id: "camera",
    name: "Ready for a close-up",
    description: "The receipt gets the whole stage.",
    note: "A photo-led layout that puts taking a picture first and keeps uploading close by.",
  },
];
const stages = ["Upload", "Scanning", "Review"];
const sampleItems = [
  { id: "amok", name: "Fish amok", amount: "22.00" },
  { id: "greens", name: "Morning glory", amount: "8.00" },
  { id: "tea", name: "Iced tea", amount: "9.00" },
];
const money = (amount) => formatMoney(amount, "USD");
const sampleParticipants = ["Nary", "Sokha", "Mali"].map((name, index) => ({
  display_name: name,
  id: `00000000-0000-4000-8000-00000000000${index + 1}`,
}));
const sampleBill = {
  currency: "USD",
  currentParticipantId: sampleParticipants[0].id,
  participants: sampleParticipants,
  shareToken: "receipt-review-preview".padEnd(43, "_"),
};
const sampleScan = {
  id: "00000000-0000-4000-8000-000000000004",
  merchant_name: "Malis Phnom Penh",
  items: sampleItems.map(({ id, name, amount }) => {
    const minor = parseMoneyToMinor(amount, sampleBill.currency);
    return {
      id,
      description: name,
      quantity: 1,
      unit_price_minor: minor,
      total_minor: minor,
    };
  }),
  total_minor: 3900,
};
const sampleConfirmationKey = "00000000-0000-4000-8000-000000000005";
const subscribeReady = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

function addSampleParticipant(_previous, formData, participants) {
  const { data, errors } = parseAddParticipant(formData);
  if (!data) return { errors };
  const name = data.participantName;
  if (
    participants.some(
      (person) => person.display_name.toLowerCase() === name.toLowerCase(),
    )
  ) {
    return {
      errors: {
        participantName: "That name is already being used in this bill.",
      },
    };
  }
  return {
    success: true,
    participant: { display_name: name, id: crypto.randomUUID() },
  };
}

function ScanIcon({ name, size = 20 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "camera" ? (
        <>
          <path d="M8 5 6.5 8H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-2.5L16 5Z" />
          <circle cx="12" cy="14" r="4" />
        </>
      ) : name === "back" ? (
        <path d="m14 6-6 6 6 6M8 12h13" />
      ) : (
        <>
          <path d="M4 8V4h4m8 0h4v4M4 16v4h4m8 0h4v-4M4 12h16" />
        </>
      )}
    </svg>
  );
}

function PaperReceipt({ playing, scanning }) {
  return (
    <ReceiptArt
      className={styles.paperArt}
      playing={playing}
      scanning={scanning}
    >
      <span className={styles.paper} data-receipt-paper>
        <span className={styles.merchant}>MALIS</span>
        <span className={styles.location}>PHNOM PENH</span>
        <span className={styles.paperRule} data-receipt-line />
        {sampleItems.map((item) => (
          <span key={item.id} className={styles.paperItem}>
            <span>{item.name}</span>
            <b>{item.amount}</b>
          </span>
        ))}
        <span className={styles.paperRule} data-receipt-line />
        <span className={styles.paperTotal}>
          <span>TOTAL</span>
          <b>$39.00</b>
        </span>
        <span className={styles.thanks}>A LITTLE MEAL, WELL SHARED.</span>
        {scanning && <span className={styles.scanBeam} data-receipt-scan />}
      </span>
    </ReceiptArt>
  );
}

function ScanConcept({ direction, playing, previewRef }) {
  const [stage, setStage] = useState("Upload");
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [filename, setFilename] = useState("");
  const [photo, setPhoto] = useState(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(null);
  const [loadingMotion, setLoadingMotion] = useState(
    direction.id === "camera" ? "scan-frame" : "original",
  );
  const [finishing, setFinishing] = useState(false);
  const [scanRun, setScanRun] = useState(0);
  const [reviewTransition, setReviewTransition] = useState(null);
  const phone = useRef(null);
  const scanPhoto = useRef(null);
  const reviewThumbnail = useRef(null);
  const reviewForm = useRef(null);
  const finishTimer = useRef(null);
  const reducedMotion = useDesignReducedMotion();
  const fileInput = useRef(null);
  const cameraInput = useRef(null);
  const heading = useRef(null);
  const focusNext = useRef(false);

  useImperativeHandle(previewRef, () => ({
    showLoading(motion, autoFinish = false) {
      setLoadingMotion(motion);
      setScanRun((run) => run + 1);
      if (!photo || photoFailed) {
        setPhoto({ src: receiptPhotoExample, example: true });
        setFilename("Example receipt photo");
        setPhotoFailed(false);
      }
      changeStage("Scanning");
      setAutoAdvance(autoFinish);
      requestAnimationFrame(() => {
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView({
          block: "center",
          behavior: "instant",
        });
      });
    },
  }));

  const finishReview = useCallback(
    (focus = true) => {
      clearTimeout(finishTimer.current);
      setAutoAdvance(false);
      function reveal() {
        finishTimer.current = null;
        const source =
          direction.id === "camera" &&
          loadingMotion === "scan-frame" &&
          !photoFailed &&
          reducedMotion === false
            ? captureReceiptPhoto(scanPhoto.current, phone.current)
            : null;
        setReviewTransition(source);
        setFinishing(false);
        focusNext.current = focus;
        setStage("Review");
      }
      if (loadingMotion !== "scan-frame" || reducedMotion !== false) {
        reveal();
        return;
      }
      setFinishing(true);
      finishTimer.current = setTimeout(reveal, receiptLoadingTiming.finish);
    },
    [loadingMotion, reducedMotion, direction.id, photoFailed],
  );

  const completeReviewTransition = useCallback(
    () => setReviewTransition(null),
    [],
  );

  useEffect(() => () => clearTimeout(finishTimer.current), []);

  useEffect(() => {
    const source = photo?.src;
    return () => {
      if (typeof source === "string" && source.startsWith("blob:"))
        URL.revokeObjectURL(source);
    };
  }, [photo]);

  useEffect(() => {
    if (!autoAdvance || stage !== "Scanning") return;
    const timer = setTimeout(
      () => finishReview(),
      loadingMotion === "scan-frame" ? receiptLoadingTiming.exampleRead : 2400,
    );
    return () => clearTimeout(timer);
  }, [autoAdvance, stage, loadingMotion, finishReview, scanRun]);

  useEffect(() => {
    if (focusNext.current && !reviewTransition) {
      if (
        !reviewForm.current?.contains(document.activeElement) &&
        !document.body.hasAttribute("data-scroll-locked")
      )
        heading.current?.focus({ preventScroll: true });
      focusNext.current = false;
    }
  }, [stage, added, reviewTransition]);

  function changeStage(next, focus = false) {
    clearTimeout(finishTimer.current);
    setReviewTransition(null);
    if (next === "Review" && stage === "Scanning") {
      finishReview(true);
      return;
    }
    setFinishing(false);
    if (
      next === "Scanning" &&
      direction.id === "camera" &&
      loadingMotion !== "original" &&
      (!photo || photoFailed)
    ) {
      setPhoto({ src: receiptPhotoExample, example: true });
      setFilename("Example receipt photo");
      setPhotoFailed(false);
    }
    focusNext.current = focus;
    setAutoAdvance(false);
    setError("");
    setAdded(null);
    setStage(next);
  }

  function scanExample() {
    clearTimeout(finishTimer.current);
    setReviewTransition(null);
    setFinishing(false);
    setScanRun((run) => run + 1);
    focusNext.current = true;
    setError("");
    setAdded(null);
    if (direction.id === "camera" && (!photo || photoFailed)) {
      setPhoto({ src: receiptPhotoExample, example: true });
      setFilename("Example receipt photo");
      setPhotoFailed(false);
    }
    setStage("Scanning");
    setAutoAdvance(true);
  }

  function selectFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError("Choose an image that’s 10 MB or smaller.");
      return;
    }
    if (
      !/\.(jpe?g|png|hei[cf])$/i.test(file.name) &&
      !/^image\/(jpeg|png|heic|heif)$/.test(file.type)
    ) {
      setError("Choose a JPG, PNG or HEIC image.");
      return;
    }
    setError("");
    setFilename(file.name);
    setPhoto({ src: URL.createObjectURL(file), example: false });
    setPhotoFailed(false);
  }

  function showPhotoExample() {
    setPhoto({ src: receiptPhotoExample, example: true });
    setFilename("Example receipt photo");
    setPhotoFailed(false);
    changeStage("Upload", true);
  }

  function resetReceipt() {
    setFilename("");
    setPhoto(null);
    setPhotoFailed(false);
    changeStage("Upload", true);
  }

  function confirmSampleReceipt(_previous, formData) {
    // The studio hides Expense description; the merchant names the expense.
    formData.set(
      "description",
      String(formData.get("merchantName") ?? "").trim() || "Receipt",
    );
    const { data, errors } = parseReceiptConfirmation(
      formData,
      sampleBill.currency,
    );
    if (!data) return { errors };
    setReviewTransition(null);
    focusNext.current = true;
    setAdded(data);
    return { success: true };
  }

  const title = added
    ? "All shared. All set."
    : stage === "Review"
      ? "Review receipt"
      : stage === "Scanning"
        ? "Finding the little details…"
        : photo
          ? "Ready for a quick scan."
          : direction.id === "guided"
            ? "From receipt to shared."
            : "One receipt. Less typing.";
  const help = added
    ? "Your receipt is ready in the bill."
    : stage === "Review"
      ? "Check the items and choose who shared what."
      : stage === "Scanning"
        ? "Reading the items and adding up the total."
        : photo
          ? "Make sure the items and total are easy to read."
          : "Bring the receipt. We’ll help with everyone’s share.";
  const textFirst = direction.id === "camera" && !added;
  const headingContent = (
    <div
      className={styles.heading}
      data-review-exit={finishing || undefined}
      data-review-heading={stage === "Review" || undefined}
    >
      <span className={styles.eyebrow}>
        {added
          ? "RECEIPT ADDED"
          : stage === "Review"
            ? "LOOKING GOOD"
            : stage === "Scanning"
              ? "A LITTLE HELP WITH THE MATH"
              : "SCAN A RECEIPT"}
      </span>
      <h4 ref={heading} tabIndex={-1}>
        {title}
      </h4>
      <p>{help}</p>
    </div>
  );

  return (
    <figure
      className={styles.option}
      data-scan-concept={direction.id}
      data-scan-finishing={finishing}
    >
      <figcaption className={styles.caption}>
        <span className={styles.optionNumber}>
          0{directions.indexOf(direction) + 1}
        </span>
        <h3>{direction.name}</h3>
        <p>{direction.description}</p>
      </figcaption>
      <div
        className={styles.stagePicker}
        role="group"
        aria-label={`${direction.name} preview stage`}
      >
        {stages.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={stage === item && !added}
            disabled={
              (finishing || Boolean(reviewTransition)) && item === "Review"
            }
            onClick={() => changeStage(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <section
        ref={phone}
        className={`${styles.phone} ${styles[direction.id]}`}
        data-review-transition={Boolean(reviewTransition)}
        style={{ "--receipt-review-exit": `${receiptLoadingTiming.finish}ms` }}
        aria-label={`${direction.name} interactive preview`}
      >
        <header className={styles.pageHeader}>
          <button
            type="button"
            className={styles.back}
            aria-label={
              stage === "Upload"
                ? "Reset receipt preview"
                : "Back to receipt upload"
            }
            onClick={resetReceipt}
          >
            <ScanIcon name="back" />
          </button>
          <span>WEEKEND DINNER</span>
          <span className={styles.headerMark}>
            <ScanIcon name="scan" size={18} />
          </span>
        </header>
        {direction.id === "guided" && (
          <ol className={styles.steps} aria-label="Receipt steps">
            {["Add receipt", "Check items", "Share"].map((step, index) => (
              <li
                key={step}
                aria-current={
                  index === (added ? 2 : stage === "Review" ? 1 : 0)
                    ? "step"
                    : undefined
                }
              >
                <span>{index + 1}</span>
                {step}
              </li>
            ))}
          </ol>
        )}
        <div className={styles.pageContent}>
          {textFirst && headingContent}
          {stage !== "Review" && !added && (
            <div
              className={styles.receiptScene}
              data-photo={Boolean(photo)}
              data-review-exit={finishing || undefined}
              data-loading-motion={
                stage === "Scanning" ? loadingMotion : undefined
              }
            >
              {direction.id === "camera" && (
                <>
                  <span className={styles.frameCorner} />
                  <span className={styles.frameCorner} />
                  <span className={styles.frameCorner} />
                  <span className={styles.frameCorner} />
                  {stage !== "Scanning" && (
                    <span className={styles.frameLabel}>
                      {photo
                        ? "YOUR RECEIPT · FULL PHOTO"
                        : "KEEP ALL FOUR CORNERS IN VIEW"}
                    </span>
                  )}
                </>
              )}
              {photo ? (
                <div className={styles.receiptPhoto}>
                  <div className={styles.photoViewport}>
                    {photoFailed ? (
                      <div className={styles.photoUnavailable}>
                        <ScanIcon name="scan" size={28} />
                        <strong>Photo preview unavailable</strong>
                        <span>Try a JPG or PNG image.</span>
                      </div>
                    ) : (
                      <>
                        <Image
                          ref={scanPhoto}
                          src={photo.src}
                          alt={
                            photo.example
                              ? "Example restaurant receipt photo"
                              : "Your selected receipt photo"
                          }
                          fill
                          unoptimized
                          sizes="(max-width: 700px) 340px, 300px"
                          className={styles.photoImage}
                          onError={() => setPhotoFailed(true)}
                        />
                        {stage === "Scanning" &&
                          loadingMotion === "original" && (
                            <span
                              className={styles.photoSweep}
                              data-playing={playing}
                              aria-hidden="true"
                            />
                          )}
                        {stage === "Scanning" &&
                          loadingMotion !== "original" && (
                            <ReceiptLoadingPhotoEffect
                              key={scanRun}
                              motion={loadingMotion}
                              playing={playing}
                              finishing={finishing}
                            />
                          )}
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <PaperReceipt
                  playing={playing}
                  scanning={stage === "Scanning"}
                />
              )}
              {direction.id === "spotlight" && !photo && (
                <span className={styles.sceneBadge}>
                  <ScanIcon name="scan" size={18} />
                </span>
              )}
            </div>
          )}
          {added && (
            <div className={styles.successMark}>
              <Check size={32} animate={playing} />
            </div>
          )}
          {!textFirst && headingContent}
          {added ? (
            <div className={styles.successSummary}>
              <span>
                {added.description}
                <small>{added.itemRows.length} items · shared your way</small>
              </span>
              <strong>{money(added.totalMinor)}</strong>
            </div>
          ) : stage === "Review" ? (
            <div ref={reviewForm} className={styles.review}>
              {photo && !photoFailed && (
                <details
                  className={styles.originalReceipt}
                  data-receipt-card
                  onToggle={() => {
                    focusNext.current = false;
                    setReviewTransition(null);
                  }}
                >
                  <summary>
                    <span className={styles.photoThumbnailFrame}>
                      <Image
                        ref={reviewThumbnail}
                        src={photo.src}
                        alt=""
                        width={32}
                        height={42}
                        unoptimized
                        className={styles.photoThumbnail}
                      />
                    </span>
                    <span data-receipt-caption>
                      Original receipt<small>{filename}</small>
                    </span>
                    <span className={styles.viewPhoto}>View photo</span>
                  </summary>
                  <div className={styles.reviewPhoto}>
                    <Image
                      src={photo.src}
                      alt="Original receipt for comparison"
                      fill
                      unoptimized
                      sizes="(max-width: 700px) 340px, 300px"
                      className={styles.photoImage}
                    />
                  </div>
                </details>
              )}
              <div data-review-reveal>
                <p className={styles.exampleNotice}>
                  This preview uses example items and people.
                </p>
                <div className={`app-panel @container ${styles.reviewPanel}`}>
                  <ReceiptReviewForm
                    bill={sampleBill}
                    scan={sampleScan}
                    confirmationKey={sampleConfirmationKey}
                    showDescription={false}
                    tipLabel="Service charge"
                    previewActions={{
                      confirm: confirmSampleReceipt,
                      addParticipant: addSampleParticipant,
                      cancel: () => changeStage("Upload", true),
                    }}
                  />
                </div>
              </div>
            </div>
          ) : stage === "Scanning" && loadingMotion !== "original" ? (
            <ReceiptLoadingStatus
              motion={loadingMotion}
              playing={playing}
              finishing={finishing}
            />
          ) : stage === "Scanning" ? (
            <div className={styles.scanProgress} role="status">
              <span className={styles.progressTrack} data-playing={playing}>
                <span />
              </span>
              <span>
                Finding items
                <small>You’ll check everything before it’s added.</small>
              </span>
            </div>
          ) : (
            <div className={styles.uploadDetails}>
              {filename ? (
                <div className={styles.selectedFile}>
                  <Upload size={18} animate={false} />
                  <span>
                    {filename}
                    <small>Ready for the sample scan</small>
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInput.current?.click()}
                  >
                    Change
                  </button>
                </div>
              ) : direction.id === "guided" ? (
                <div className={styles.photoTip}>
                  <span className={styles.tipIcon}>
                    <ScanIcon name="camera" />
                  </span>
                  <p>
                    <strong>A clear photo goes a long way.</strong>
                    <span>
                      Lay it flat, find good light, and include the total.
                    </span>
                  </p>
                </div>
              ) : direction.id !== "camera" ? (
                <p className={styles.fileHint}>
                  A clear photo is all you need.
                </p>
              ) : null}
            </div>
          )}
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
        </div>
        {(stage !== "Review" || added) && (
          <footer className={styles.pageFooter}>
            {added ? (
              <DesignButton
                variant="secondary"
                icon="replay"
                onClick={resetReceipt}
              >
                Try another receipt
              </DesignButton>
            ) : stage === "Scanning" ? (
              <DesignButton
                variant="ghost"
                onClick={() => changeStage("Upload", true)}
              >
                Cancel scan
              </DesignButton>
            ) : (
              <>
                <DesignButton
                  icon={
                    photoFailed
                      ? "upload"
                      : filename
                        ? "arrow"
                        : direction.id === "spotlight"
                          ? "upload"
                          : undefined
                  }
                  onClick={() =>
                    photoFailed
                      ? fileInput.current?.click()
                      : filename
                        ? scanExample()
                        : (direction.id === "spotlight"
                            ? fileInput
                            : cameraInput
                          ).current?.click()
                  }
                >
                  {!filename &&
                    !photoFailed &&
                    direction.id !== "spotlight" && <ScanIcon name="camera" />}
                  {photoFailed
                    ? "Choose a different image"
                    : filename
                      ? "Scan receipt"
                      : direction.id === "spotlight"
                        ? "Choose receipt image"
                        : "Take a photo"}
                </DesignButton>
                {direction.id !== "spotlight" && !filename && (
                  <DesignButton
                    variant="ghost"
                    icon="upload"
                    onClick={() => fileInput.current?.click()}
                  >
                    Choose from photos
                  </DesignButton>
                )}
                {photo && !photoFailed && (
                  <DesignButton
                    variant="ghost"
                    onClick={() => cameraInput.current?.click()}
                  >
                    <ScanIcon name="camera" /> Retake photo
                  </DesignButton>
                )}
                <span className={styles.footerHint}>
                  JPG, PNG or HEIC · up to 10 MB
                </span>
              </>
            )}
          </footer>
        )}
        <input
          ref={fileInput}
          hidden
          type="file"
          accept=".jpg,.jpeg,.png,.heic,.heif,image/jpeg,image/png,image/heic,image/heif"
          aria-label="Choose receipt image"
          onChange={selectFile}
        />
        <input
          ref={cameraInput}
          hidden
          type="file"
          accept="image/jpeg,image/png,image/heic,image/heif"
          capture="environment"
          aria-label="Take receipt photo"
          onChange={selectFile}
        />
      </section>
      {reviewTransition && photo && (
        <ReceiptReviewTransition
          source={reviewTransition}
          photo={photo}
          targetRef={reviewThumbnail}
          phoneRef={phone}
          onComplete={completeReviewTransition}
          reducedMotion={reducedMotion}
        />
      )}
      <div className={styles.optionFooter}>
        <p>{direction.note}</p>
        {direction.id === "camera" && (
          <DesignButton
            variant="secondary"
            icon="upload"
            onClick={showPhotoExample}
          >
            Preview a receipt photo
          </DesignButton>
        )}
        <DesignButton variant="secondary" icon="replay" onClick={scanExample}>
          Try an example receipt
        </DesignButton>
      </div>
    </figure>
  );
}

export function ReceiptScanShowcase() {
  const [playing, setPlaying] = useState(true);
  const [loadingMotion, setLoadingMotion] = useState("scan-frame");
  const cameraPreview = useRef(null);
  const ready = useSyncExternalStore(subscribeReady, clientReady, serverReady);
  return (
    <fieldset className={styles.showcase} disabled={!ready}>
      <legend className={styles.srOnly}>
        Receipt scanning design previews
      </legend>
      <div className={styles.intro}>
        <div>
          <span className={styles.explorationLabel}>
            THREE DIRECTIONS · ONE SHARED BILL
          </span>
          <p>
            Compare the first impression, watch a scan, and edit the sample
            items. Selected files stay in your browser; every preview uses
            example items.
          </p>
        </div>
        <DesignButton
          variant="ghost"
          aria-pressed={!playing}
          onClick={() => setPlaying((value) => !value)}
        >
          {playing ? "Pause motion" : "Play motion"}
        </DesignButton>
      </div>
      <div className={styles.gallery}>
        {directions.map((direction) => (
          <ScanConcept
            key={direction.id}
            direction={direction}
            playing={playing}
            previewRef={direction.id === "camera" ? cameraPreview : undefined}
          />
        ))}
      </div>
      <ReceiptLoadingGallery
        playing={playing}
        onPlayingChange={setPlaying}
        selected={loadingMotion}
        onPreview={(motion, autoFinish = false) => {
          setLoadingMotion(motion);
          cameraPreview.current?.showLoading(motion, autoFinish);
        }}
      />
      <p className={styles.previewNote}>
        Design explorations · confirming a receipt here only updates the
        preview.
      </p>
    </fieldset>
  );
}
