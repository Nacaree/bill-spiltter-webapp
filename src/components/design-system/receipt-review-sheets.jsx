"use client";

import { DialogPanel } from "./form-dialog";
import { DesignButton, DesignCheckbox } from "./primitives";
import { Avatar, useReviewPeople } from "./receipt-review-parts";
import styles from "./receipt-review-concepts.module.css";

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
  const people = useReviewPeople();
  const everyone = people.map((person) => person.id);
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
        {people.length > 1 && (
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
        )}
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
                {people.length > 1 && (
                  <DesignButton
                    variant="ghost"
                    className={styles.sheetOnly}
                    aria-label={`Only ${person.name}`}
                    onClick={() => onChange([person.id])}
                  >
                    Only
                  </DesignButton>
                )}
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
