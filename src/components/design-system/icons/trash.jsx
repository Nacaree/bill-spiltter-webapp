"use client";

// Paths adapted from Lucide trash-2 (ISC).
// Source and license: ./README.md and ./lucide-LICENSE.txt.
import { motion } from "motion/react";
import { navigationIconTiming } from "../motion-tokens";
import { useDesignReducedMotion } from "../use-design-reduced-motion";

export function Trash({ size = 20, animate = false, ...props }) {
  const reducedMotion = useDesignReducedMotion();
  const active = animate && reducedMotion === false;

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      data-icon="trash"
      {...props}
    >
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <motion.g
        initial={{ y: 0 }}
        animate={
          active ? { y: [0, -navigationIconTiming.receiptLift, 0] } : { y: 0 }
        }
        transition={{
          duration: active ? navigationIconTiming.duration : 0,
          times: [0, 0.4, 1],
          ease: "easeInOut",
        }}
      >
        <path d="M3 6h18" />
        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      </motion.g>
    </motion.svg>
  );
}
