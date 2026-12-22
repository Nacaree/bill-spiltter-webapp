"use client";

import { Collapsible } from "radix-ui";
import { AnimatedMoney } from "@/components/ui/animated-money";
import { Avatar, CURRENCY, money, people } from "./receipt-review-parts";
import styles from "./receipt-review-concepts.module.css";

const signed = (amountMinor) =>
  `${amountMinor < 0 ? "−" : ""}${money(Math.abs(amountMinor))}`;

function Summary({ person, paid, children, chevron }) {
  return (
    <>
      <Avatar person={person} />
      <span>
        {person.name}
        {paid && <small>Paid the bill</small>}
      </span>
      <strong>{children}</strong>
      <svg
        className={styles.foldChevron}
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke={chevron ? "currentColor" : "none"}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </>
  );
}

/** Each share opens to the exact amounts it is made of. */
export function ShareBreakdown({ result, payerId }) {
  const { amounts, assignments = [], adjustments, rows, shares } = result;
  const difference =
    result.mismatch?.kind === "total"
      ? result.mismatch.printedMinor - result.mismatch.linesMinor
      : 0;
  const extras = [
    amounts.tax > 0 && "tax",
    amounts.service > 0 && "service",
    amounts.discount > 0 && "discount",
    difference !== 0 && `the ${money(Math.abs(difference))} difference`,
  ].filter(Boolean);
  const extrasLabel =
    extras.length > 1
      ? `${extras.slice(0, -1).join(", ")} and ${extras.at(-1)}`
      : (extras[0] ?? "extras");

  return (
    <ul className={styles.breakdownList}>
      {people.map((person) => {
        const items = assignments
          .filter((row) => row.participantId === person.id)
          .map((row) => ({
            ...row,
            item: rows.find((item) => item.id === row.clientKey),
          }));
        const paid = person.id === payerId;
        const amount = shares.has(person.id) ? (
          <AnimatedMoney
            amountMinor={shares.get(person.id)}
            currency={CURRENCY}
          />
        ) : (
          "—"
        );
        if (!items.length)
          return (
            <li key={person.id} className={styles.breakdownRow}>
              <Summary person={person} paid={paid}>
                {amount}
              </Summary>
            </li>
          );
        const extra = adjustments.get(person.id);
        return (
          <Collapsible.Root key={person.id} asChild>
            <li>
              <Collapsible.Trigger
                className={styles.breakdownRow}
                aria-label={`${person.name}, ${money(shares.get(person.id))}${paid ? ", paid the bill" : ""}. How this adds up`}
              >
                <Summary person={person} paid={paid} chevron>
                  {amount}
                </Summary>
              </Collapsible.Trigger>
              <Collapsible.Content className={styles.foldContent}>
                <dl className={styles.breakdown}>
                  {items.map(({ item, clientKey, amountMinor }) => (
                    <div key={clientKey}>
                      <dt>
                        {item.name}
                        <small>
                          {item.peopleIds.length > 1
                            ? `${money(item.totalMinor)} split ${item.peopleIds.length} ways`
                            : "Not shared"}
                        </small>
                      </dt>
                      <dd>{money(amountMinor)}</dd>
                    </div>
                  ))}
                  {extra !== 0 && (
                    <div>
                      <dt>Share of {extrasLabel}</dt>
                      <dd>{signed(extra)}</dd>
                    </div>
                  )}
                </dl>
              </Collapsible.Content>
            </li>
          </Collapsible.Root>
        );
      })}
    </ul>
  );
}
