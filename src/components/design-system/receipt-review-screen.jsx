"use client";

import { useMemo } from "react";
import { cn } from "@/lib/cn";
import { DesignButton } from "./primitives";
import { ItemsFirstReview } from "./receipt-review-guided";
import { ReviewDone } from "./receipt-review-done";
import { ReviewPeopleProvider } from "./receipt-review-parts";
import styles from "./receipt-review-concepts.module.css";

/** Items first on a bill's own page, edge to edge, with that bill's people. */
function ReviewScreen({ people, label, children }) {
  const group = useMemo(
    () =>
      people.map(({ id, display_name, initials, tone = "purple" }) => ({
        id,
        name: display_name,
        initials,
        tone,
      })),
    [people],
  );
  return (
    <ReviewPeopleProvider value={group}>
      <section
        className={cn(styles.phone, styles.guided, styles.screen)}
        aria-label={label}
        data-review-reveal
      >
        {children}
      </section>
    </ReviewPeopleProvider>
  );
}

export function ReceiptReviewScreen({ people, ...review }) {
  return (
    <ReviewScreen people={people} label="Receipt review">
      <ItemsFirstReview heading="h2" {...review} />
    </ReviewScreen>
  );
}

export function ReceiptAddedScreen({ people, added, onDone }) {
  return (
    <ReviewScreen people={people} label="Added expense">
      <ReviewDone {...added} heading="h2">
        <DesignButton icon="arrow" iconPosition="end" onClick={onDone}>
          See all expenses
        </DesignButton>
      </ReviewDone>
    </ReviewScreen>
  );
}
