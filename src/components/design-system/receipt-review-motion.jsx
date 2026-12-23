"use client";

import { useId, useState } from "react";
import { motion, useIsPresent } from "motion/react";
import { cn } from "@/lib/cn";
import {
  expenseFilterSpring,
  motionTiming,
  motionTransition,
  navigationIconTiming,
} from "./motion-tokens";
import { useDesignReducedMotion } from "./use-design-reduced-motion";
import styles from "./receipt-review-concepts.module.css";

/** The system's list reveal. Use inside AnimatePresence. */
export function Reveal({ as = "div", ...props }) {
  const still = useDesignReducedMotion() !== false;
  // Anything on its way out can no longer be tapped or focused.
  const present = useIsPresent();
  // Clip only while moving, so resting focus rings and shadows stay whole.
  const [moving, setMoving] = useState(false);
  const Element = motion[as];
  return (
    <Element
      inert={!present}
      style={{ overflow: moving ? "hidden" : "visible" }}
      onAnimationStart={() => setMoving(true)}
      onAnimationComplete={() => setMoving(false)}
      initial={still ? false : { opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={motionTransition(still, motionTiming.reveal)}
      {...props}
    />
  );
}

/** The system's short rise for messages. Use inside AnimatePresence. */
export function Rise(props) {
  const present = useIsPresent();
  const still = useDesignReducedMotion() !== false;
  return (
    <motion.div
      inert={!present}
      initial={still ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{
        opacity: 0,
        y: 4,
        transition: motionTransition(still, motionTiming.exit),
      }}
      transition={motionTransition(still)}
      {...props}
    />
  );
}

/** The drawn check from the motion playground's calm confirmation. */
export function DrawnCheck({ size = 24, transition }) {
  const still = useDesignReducedMotion() !== false;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <motion.path
        d="m5 12 4 4L19 6"
        initial={still ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={
          still || !transition
            ? motionTransition(still, motionTiming.reveal)
            : transition
        }
      />
    </svg>
  );
}

/** A soft scalloped edge: 18 shallow waves around a circle. */
const sealPoints = Array.from({ length: 216 }, (_, index) => {
  const angle = (index / 216) * Math.PI * 2;
  const radius = 46 + 1.5 * Math.cos(angle * 18);
  return [Math.cos(angle), Math.sin(angle)]
    .map((axis) => (50 + radius * axis).toFixed(2))
    .join(",");
}).join(" ");

/** A green seal set into a notch that follows its edge. */
function Seal() {
  const id = useId();
  return (
    <>
      <svg className={styles.confirmationNotch} viewBox="0 0 100 100">
        <polygon
          points={sealPoints}
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="15"
          strokeLinejoin="round"
        />
      </svg>
      <svg className={styles.confirmationSeal} viewBox="0 0 100 100">
        <defs>
          <linearGradient id={`${id}-fill`} x1="0.33" y1="0" x2="0.67" y2="1">
            <stop stopColor="#3b8a6f" />
            <stop offset="1" stopColor="#1d5342" />
          </linearGradient>
          <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#fff" stopOpacity="0.4" />
            <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon
          points={sealPoints}
          fill={`url(#${id}-fill)`}
          stroke={`url(#${id}-shine)`}
        />
        <circle
          cx="50"
          cy="50"
          r="38"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.3"
          strokeWidth="0.8"
        />
      </svg>
    </>
  );
}

/** The calm confirmation, given centre stage: it lands, then writes its tick. */
export function ConfirmationMark({ className }) {
  const still = useDesignReducedMotion() !== false;
  return (
    <motion.span
      className={cn(styles.confirmationMark, className)}
      aria-hidden="true"
      initial={still ? false : { opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={
        still
          ? { duration: 0 }
          : { ...expenseFilterSpring, opacity: motionTransition(false) }
      }
    >
      <Seal />
      {!still && (
        <motion.svg
          className={styles.confirmationRing}
          viewBox="0 0 100 100"
          initial={{ opacity: 0, scale: 1 }}
          animate={{ opacity: [0, 0.55, 0], scale: [1, 1.1, 1.45] }}
          transition={{ duration: 0.9, delay: 0.45, ease: "easeOut" }}
        >
          <polygon
            points={sealPoints}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        </motion.svg>
      )}
      <DrawnCheck
        size={54}
        transition={{
          duration: navigationIconTiming.receiptLineDuration,
          delay: motionTiming.standard,
          ease: navigationIconTiming.ease,
        }}
      />
    </motion.span>
  );
}

/** The chevron used by the system's expanding cards and pickers. */
export function Chevron({ className }) {
  return (
    <svg
      className={cn(styles.foldChevron, className)}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
