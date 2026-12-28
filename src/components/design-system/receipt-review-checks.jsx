"use client";

import Image from "next/image";
import { AnimatePresence } from "motion/react";
import { Collapsible } from "radix-ui";
import { moneyInputValue } from "@/lib/money";
import { CircleAlert } from "./icons/animate-ui/circle-alert";
import { DesignButton } from "./primitives";
import { CURRENCY, money } from "./receipt-review-parts";
import { Chevron, Reveal } from "./receipt-review-motion";
import receiptPhotoExample from "./assets/receipt-photo-example.webp";
import styles from "./receipt-review-concepts.module.css";

// Only the sample photo's unclear line is cropped; a scan would need to say
// where each line sits on its photo.
const photoLines = new Set(["greens"]);

export const mismatchKey = (mismatch) =>
  mismatch &&
  `${mismatch.kind}:${mismatch.linesMinor}:${mismatch.printedMinor}`;

export const checksLabel = (count) =>
  `${count} thing${count === 1 ? "" : "s"} to check`;

function amountCheck(result, custom) {
  const { kind, linesMinor, printedMinor } = result.mismatch;
  const difference = printedMinor - linesMinor;
  const gap = money(Math.abs(difference));
  const lines = money(linesMinor);
  const printed = money(printedMinor);
  const check = { id: "amount", type: "amount" };
  if (kind === "subtotal")
    return {
      ...check,
      title: `Does the subtotal say ${printed}?`,
      note: `The items add up to ${lines}. One may be missing or misread.`,
      fix: {
        label: `No, it’s ${lines}`,
        extras: { subtotal: moneyInputValue(linesMinor, CURRENCY) },
      },
      keep: "Yes, keep it",
      edit: "Edit amounts",
    };
  // When the items match the printed subtotal they aren't the problem, so the
  // total itself is the likeliest slip.
  const itemsMatch = result.itemTotal === result.amounts.subtotal;
  return {
    ...check,
    title: `Does the receipt say ${printed}?`,
    note: itemsMatch
      ? `The items match, and everything adds up to ${lines}.`
      : `Everything adds up to ${lines}. A line may be missing or misread.`,
    // Custom amounts already include the gap, so a new total would undo them.
    fix:
      itemsMatch && !custom
        ? {
            label: `No, it’s ${lines}`,
            extras: { total: moneyInputValue(linesMinor, CURRENCY) },
          }
        : null,
    keep: custom
      ? "Yes, keep it"
      : difference > 0
        ? `Yes, share the extra ${gap}`
        : `Yes, take ${gap} off`,
    edit: "Edit amounts",
  };
}

/** What still needs a look, in the order worth answering. */
export function reviewChecks(result, { acceptedKey, custom }) {
  if (!result.ready) return [];
  const checks = result.rows
    .filter((row) => row.flagged)
    .map((item) => ({
      id: `item-${item.id}`,
      type: "item",
      item,
      title: `Is ${item.name} ${money(item.totalMinor)}?`,
      note: "This line was hard to read.",
      keep: "Yes, looks right",
      edit: "Change it",
    }));
  if (result.mismatch && mismatchKey(result.mismatch) !== acceptedKey)
    checks.push(amountCheck(result, custom));
  return checks;
}

function PhotoLine({ item }) {
  if (!photoLines.has(item.id)) return null;
  return (
    <div className={styles.checkPhoto}>
      <Image
        src={receiptPhotoExample}
        alt={`${item.name} on the receipt photo`}
        sizes="820px"
      />
    </div>
  );
}

function CheckActions({ check, onAnswer }) {
  return (
    <div className={styles.checkActions}>
      {check.fix && (
        <DesignButton
          variant="secondary"
          onClick={() => onAnswer(check, "fix")}
        >
          {check.fix.label}
        </DesignButton>
      )}
      <DesignButton variant="secondary" onClick={() => onAnswer(check, "keep")}>
        {check.keep}
      </DesignButton>
      <DesignButton
        variant="ghost"
        icon="pencil"
        onClick={() => onAnswer(check, "edit")}
      >
        {check.edit}
      </DesignButton>
    </div>
  );
}

function CheckQuestion({ check, cropped, heading: Heading, onAnswer }) {
  return (
    <div className={styles.checkQuestion}>
      <Heading>{check.title}</Heading>
      <p>{check.note}</p>
      {cropped && check.item && <PhotoLine item={check.item} />}
      <CheckActions check={check} onAnswer={onAnswer} />
    </div>
  );
}

/** One question at a time, opening out of the bottom bar in thumb reach. */
export function CheckTray({
  checks,
  cropped,
  heading,
  open,
  onOpenChange,
  onAnswer,
  ref,
}) {
  const [check] = checks;
  return (
    <Collapsible.Root open={open} onOpenChange={onOpenChange}>
      <Collapsible.Trigger ref={ref} className={styles.trayTrigger}>
        <CircleAlert size={18} animate={false} aria-hidden="true" />
        <span>{checksLabel(checks.length)}</span>
        <Chevron />
      </Collapsible.Trigger>
      <Collapsible.Content className={styles.foldContent}>
        <div className={styles.trayBody}>
          <AnimatePresence initial={false}>
            <Reveal key={check.id}>
              <CheckQuestion
                check={check}
                cropped={cropped}
                heading={heading}
                onAnswer={onAnswer}
              />
            </Reveal>
          </AnimatePresence>
        </div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
