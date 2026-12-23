"use client";

import { DialogPanel } from "./form-dialog";
import { DesignButton, DesignCheckbox } from "./primitives";
import { Avatar, money, people } from "./receipt-review-parts";
import styles from "./receipt-review-concepts.module.css";

const everyone = people.map((person) => person.id);

/** Large, thumb-reachable name rows; the item updates as you tap. */
export function AssignSheet({
  open,
  onOpenChange,
  onCloseAutoFocus,
  itemName,
  peopleIds,
  onChange,
  onDone,
}) {
  const all = peopleIds.length === everyone.length;
  const mixed = !all && peopleIds.length > 0;
  return (
    <DialogPanel
      open={open}
      onOpenChange={onOpenChange}
      onCloseAutoFocus={onCloseAutoFocus}
      closeLabel="Close"
      title="Who shared it?"
      description={itemName}
    >
      <div className={styles.sheetBody}>
        <div className={styles.sheetEveryone}>
          <DesignCheckbox
            ref={(input) => {
              if (input) input.indeterminate = mixed;
            }}
            checked={all}
            onChange={() => onChange(all ? [] : everyone)}
          >
            Everyone
          </DesignCheckbox>
        </div>
        <ul className={styles.sheetPeople}>
          {people.map((person) => {
            const on = peopleIds.includes(person.id);
            return (
              <li key={person.id}>
                <DesignCheckbox
                  checked={on}
                  onChange={() =>
                    onChange(
                      everyone.filter((id) =>
                        id === person.id ? !on : peopleIds.includes(id),
                      ),
                    )
                  }
                >
                  <Avatar person={person} />
                  {person.name}
                </DesignCheckbox>
                <DesignButton
                  variant="ghost"
                  className={styles.sheetOnly}
                  aria-label={`Only ${person.name}`}
                  onClick={() => onChange([person.id])}
                >
                  Only
                </DesignButton>
              </li>
            );
          })}
        </ul>
      </div>
      <div className={styles.sheetFooter}>
        <DesignButton
          icon="check"
          disabled={!peopleIds.length}
          onClick={onDone}
        >
          {peopleIds.length ? "Done" : "Choose at least one person"}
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
        <DesignButton icon="pencil" onClick={onFix}>
          Fix items
        </DesignButton>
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
