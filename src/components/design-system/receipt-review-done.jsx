"use client";

import { AnimatedMoney } from "@/components/ui/animated-money";
import { formatPickerDate } from "@/components/ui/date-picker";
import { cn } from "@/lib/cn";
import { ConfirmationMark, Rise } from "./receipt-review-motion";
import {
  Avatar,
  CURRENCY,
  money,
  useFindPerson,
  useReviewPeople,
} from "./receipt-review-parts";
import styles from "./receipt-review-concepts.module.css";

/** The added expense, on the receipt it came from. `children` is what’s next. */
export function ReviewDone({
  merchant,
  date,
  payerId,
  totalMinor,
  shares,
  heading: Heading = "h5",
  children,
}) {
  const people = useReviewPeople();
  const payer = useFindPerson()(payerId);
  const owedMinor = totalMinor - (shares.get(payerId) ?? 0);

  function standing(person) {
    if (person.id === payerId)
      return owedMinor > 0 ? `Paid · gets back ${money(owedMinor)}` : "Paid";
    return shares.get(person.id) > 0
      ? `Owes ${payer.name}`
      : "Didn’t share this one";
  }

  return (
    <div className={styles.done}>
      <div className={styles.doneHero}>
        <Rise className={cn(styles.paper, styles.doneReceipt)}>
          <div className={styles.doneSummary}>
            <strong>{merchant}</strong>
            <p className={styles.doneAmount} role="status">
              <span className={styles.srOnly}>Expense added: </span>
              <AnimatedMoney amountMinor={totalMinor} currency={CURRENCY} />
            </p>
            <p className={styles.doneMeta}>
              Paid by {payer.name} · {formatPickerDate(date)}
            </p>
          </div>
          <Heading>Everyone’s share</Heading>
          <ul>
            {people.map((person) => (
              <li key={person.id}>
                <Avatar person={person} />
                <span>
                  {person.name}
                  <small>{standing(person)}</small>
                </span>
                <strong>{money(shares.get(person.id) ?? 0)}</strong>
              </li>
            ))}
          </ul>
        </Rise>
        <ConfirmationMark className={styles.doneMark} />
      </div>
      {children}
    </div>
  );
}
