"use client";

import { cn } from "@/lib/cn";
import { DialogPanel } from "./form-dialog";
import { DesignButton } from "./primitives";
import { Avatar, money, people } from "./receipt-review-parts";
import styles from "./receipt-review-concepts.module.css";

const everyone = people.map((person) => person.id);

export function Tick({ mixed = false }) {
  return (
    <span className={styles.tick} aria-hidden="true">
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={mixed ? "M6 12h12" : "m5 12 4 4L19 6"} />
      </svg>
    </span>
  );
}

/** Large, thumb-reachable name rows for one item or a batch of items. */
export function AssignSheet({
  open,
  onOpenChange,
  onCloseAutoFocus,
  itemNames,
  peopleIds,
  onChange,
  onDone,
}) {
  const batch = itemNames.length > 1;
  const all = peopleIds.length === everyone.length;
  const mixed = !all && peopleIds.length > 0;
  return (
    <DialogPanel
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
      closeLabel={batch ? "Close without changes" : "Close"}
      title={
        batch ? `Who shared these ${itemNames.length} items?` : "Who shared it?"
      }
      description={itemNames.join(", ")}
    >
      <div className={styles.sheetBody}>
        <button
          type="button"
          role="checkbox"
          aria-checked={mixed ? "mixed" : all}
          className={cn(styles.sheetPerson, styles.sheetEveryone)}
          onClick={() => onChange(all ? [] : everyone)}
        >
          <span>Everyone</span>
          <Tick mixed={mixed} />
        </button>
        <ul className={styles.sheetPeople}>
          {people.map((person) => {
            const on = peopleIds.includes(person.id);
            return (
              <li key={person.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  className={styles.sheetPerson}
                  onClick={() =>
                    onChange(
                      everyone.filter((id) =>
                        id === person.id ? !on : peopleIds.includes(id),
                      ),
                    )
                  }
                >
                  <Avatar person={person} />
                  <span>{person.name}</span>
                  <Tick />
                </button>
                <button
                  type="button"
                  className={styles.sheetOnly}
                  aria-label={`Only ${person.name}`}
                  onClick={() => onChange([person.id])}
                >
                  Only
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className={styles.sheetFooter}>
        <DesignButton disabled={!peopleIds.length} onClick={onDone}>
          {!peopleIds.length
            ? "Choose at least one person"
            : batch
              ? `Apply to ${itemNames.length} items`
              : "Done"}
        </DesignButton>
      </div>
    </DialogPanel>
  );
}

/** The amounts disagree, so adding the expense has to be a deliberate choice. */
export function MismatchSheet({
  open,
  onOpenChange,
  onCloseAutoFocus,
  mismatch,
  custom,
  onFix,
  onAccept,
}) {
  const { kind, linesMinor, printedMinor } = mismatch;
  const difference = printedMinor - linesMinor;
  const amount = money(Math.abs(difference));
  const total = kind === "total";
  const consequence = !total
    ? "An item may be missing or misread. The total and everyone’s share stay as shown."
    : custom
      ? "The difference is already included in your custom amounts."
      : difference > 0
        ? "If you share it, everyone’s part goes up a little."
        : "If you take it off, everyone’s part goes down a little.";
  return (
    <DialogPanel
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
      closeLabel="Close"
      title={
        total
          ? `The receipt says ${amount} ${difference > 0 ? "more" : "less"}`
          : `The items are ${amount} ${difference > 0 ? "under" : "over"}`
      }
      description={consequence}
    >
      <div className={styles.sheetBody}>
        <dl className={styles.sheetAmounts}>
          <div>
            <dt>{total ? "Items and charges" : "Items added up"}</dt>
            <dd>{money(linesMinor)}</dd>
          </div>
          <div>
            <dt>{total ? "Printed total" : "Printed subtotal"}</dt>
            <dd>{money(printedMinor)}</dd>
          </div>
        </dl>
      </div>
      <div className={styles.sheetFooter}>
        <DesignButton onClick={onFix}>Fix items</DesignButton>
        <DesignButton variant="secondary" onClick={onAccept}>
          {!total || custom
            ? "Add it anyway"
            : difference > 0
              ? `Share the ${amount} anyway`
              : `Take ${amount} off anyway`}
        </DesignButton>
      </div>
    </DialogPanel>
  );
}
