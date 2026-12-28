"use client";

import { createContext, useContext, useId, useMemo, useState } from "react";
import Image from "next/image";
import { AnimatedMoney } from "@/components/ui/animated-money";
import { formatMoney, parseMoneyToMinor, splitEqually } from "@/lib/money";
import { cn } from "@/lib/cn";
import { DesignButton } from "./primitives";
import { ExpenseCategoryIcon } from "./expense-category-icon";
import { getExpenseCategory } from "./expense-categories";
import receiptPhotoExample from "./assets/receipt-photo-example.webp";
import styles from "./receipt-review-concepts.module.css";

export const CURRENCY = "USD";
const PRINTED_TOTAL = 3900;
export const people = [
  { id: "nary", name: "Nary", initials: "NA", tone: "purple" },
  { id: "sokha", name: "Sokha", initials: "SO", tone: "peach" },
  { id: "mali", name: "Mali", initials: "MA", tone: "green" },
];
const startingItems = [
  { id: "amok", name: "Fish amok", quantity: 1, price: "22.00" },
  { id: "greens", name: "Morning glory", quantity: 1, price: "8.00" },
  { id: "tea", name: "Iced tea", quantity: 1, price: "9.00" },
].map((item) => ({ ...item, peopleIds: people.map((person) => person.id) }));

export const money = (amountMinor) => formatMoney(amountMinor, CURRENCY);
export const personById = (id) => people.find((person) => person.id === id);

// Items first also runs on real bills; the sample group is only the default.
const ReviewPeople = createContext(people);
export const ReviewPeopleProvider = ReviewPeople.Provider;
export const useReviewPeople = () => useContext(ReviewPeople);
export function useFindPerson() {
  const group = useReviewPeople();
  return (id) => group.find((person) => person.id === id);
}

export function unitMinor(price) {
  try {
    return parseMoneyToMinor(price, CURRENCY, { allowZero: true });
  } catch {
    return null;
  }
}

/** Local draft shared by every concept: items, payer and derived shares. */
export function useReviewDraft() {
  const [items, setItems] = useState(startingItems);
  const [payerId, setPayerId] = useState(people[0].id);
  const [confirmed, setConfirmed] = useState(false);

  const derived = useMemo(() => {
    const rows = items.map((item) => {
      const unit = unitMinor(item.price);
      return {
        ...item,
        invalid: unit === null || item.name.trim() === "",
        totalMinor: unit === null ? 0 : unit * item.quantity,
      };
    });
    const shares = new Map(people.map((person) => [person.id, 0]));
    rows.forEach((row) => {
      if (row.totalMinor <= 0 || !row.peopleIds.length) return;
      splitEqually(row.totalMinor, row.peopleIds).forEach((share) =>
        shares.set(
          share.participantId,
          shares.get(share.participantId) + share.amountMinor,
        ),
      );
    });
    const totalMinor = rows.reduce((sum, row) => sum + row.totalMinor, 0);
    const unassigned = rows.filter((row) => !row.peopleIds.length).length;
    const invalid = rows.some((row) => row.invalid);
    return {
      rows,
      shares,
      totalMinor,
      unassigned,
      invalid,
      matches: totalMinor === PRINTED_TOTAL,
      ready:
        rows.length > 0 &&
        !invalid &&
        unassigned === 0 &&
        totalMinor === PRINTED_TOTAL,
    };
  }, [items]);

  const update = (id, patch) =>
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );

  return {
    ...derived,
    payerId,
    confirmed,
    update,
    togglePerson(itemId, personId) {
      setItems((current) =>
        current.map((item) =>
          item.id === itemId
            ? {
                ...item,
                peopleIds: item.peopleIds.includes(personId)
                  ? item.peopleIds.filter((id) => id !== personId)
                  : people
                      .map((person) => person.id)
                      .filter(
                        (id) => id === personId || item.peopleIds.includes(id),
                      ),
              }
            : item,
        ),
      );
    },
    remove: (id) =>
      setItems((current) => current.filter((item) => item.id !== id)),
    add() {
      const id = `item-${Date.now()}`;
      setItems((current) => [
        ...current,
        {
          id,
          name: "",
          quantity: 1,
          price: "0.00",
          peopleIds: people.map((person) => person.id),
        },
      ]);
      return id;
    },
    nextPayer: () =>
      setPayerId(
        (id) =>
          people[(people.findIndex((p) => p.id === id) + 1) % people.length].id,
      ),
    confirm: () => setConfirmed(true),
    reset() {
      setItems(startingItems);
      setPayerId(people[0].id);
      setConfirmed(false);
    },
  };
}

export function Avatar({ person, size = "medium", className }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        styles.avatar,
        styles[person.tone],
        styles[size],
        className,
      )}
    >
      {person.initials}
    </span>
  );
}

export function AvatarStack({ ids, max = ids.length }) {
  const findPerson = useFindPerson();
  const hidden = Math.max(ids.length - max, 0);
  return (
    <span className={styles.avatarStack} aria-hidden="true">
      {ids.slice(0, max).map((id) => (
        <Avatar key={id} person={findPerson(id)} size="tiny" />
      ))}
      {hidden > 0 && <span className={styles.avatarMore}>+{hidden}</span>}
    </span>
  );
}

export function PhoneHeader({
  eyebrow,
  title,
  caption,
  back = "←",
  centered = false,
}) {
  return (
    <>
      <div className={cn(styles.topBar, centered && styles.topBarCentered)}>
        <span aria-hidden="true" className={styles.back}>
          {back}
        </span>
        <span>WEEKEND DINNER</span>
        <span aria-hidden="true" />
      </div>
      <div className={cn(styles.heading, centered && styles.headingCentered)}>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <h4>{title}</h4>
        {caption && <p>{caption}</p>}
      </div>
    </>
  );
}

export function PhotoChip() {
  return (
    <div className={styles.photoChip}>
      <Image
        src={receiptPhotoExample}
        alt=""
        width={30}
        height={40}
        className={styles.photoThumb}
      />
      <span>
        Original receipt
        <small>Malis · 29 Oct 2026</small>
      </span>
      <span className={styles.photoLink}>View photo</span>
    </div>
  );
}

export function DetailsRow({ draft, tone = "light" }) {
  const payer = personById(draft.payerId);
  const category = getExpenseCategory("meals");
  return (
    <div className={cn(styles.details, tone === "dark" && styles.detailsDark)}>
      <button
        type="button"
        className={styles.detailChip}
        onClick={draft.nextPayer}
        aria-label={`Paid by ${payer.name}. Change payer`}
      >
        <Avatar person={payer} size="tiny" />
        Paid by {payer.name}
      </button>
      <span className={styles.detailChip}>29 Oct 2026</span>
      <span className={styles.detailChip}>
        <ExpenseCategoryIcon category="meals" size={16} />
        {category.label}
      </span>
    </div>
  );
}

export function PeopleToggles({ draft, item, compact = false }) {
  return (
    <div
      role="group"
      aria-label={`Who shared ${item.name || "this item"}`}
      className={cn(styles.toggles, compact && styles.togglesCompact)}
    >
      {people.map((person) => {
        const on = item.peopleIds.includes(person.id);
        return (
          <button
            key={person.id}
            type="button"
            aria-pressed={on}
            aria-label={compact ? person.name : undefined}
            className={cn(styles.toggle, on && styles.toggleOn)}
            onClick={() => draft.togglePerson(item.id, person.id)}
          >
            <Avatar person={person} size="tiny" />
            {!compact && person.name}
          </button>
        );
      })}
    </div>
  );
}

export function ItemEditor({ draft, item, onDone }) {
  const id = useId();
  return (
    <div className={styles.editor}>
      <label htmlFor={`${id}-name`}>Item</label>
      <input
        id={`${id}-name`}
        value={item.name}
        maxLength={80}
        placeholder="What was it?"
        onChange={(event) =>
          draft.update(item.id, { name: event.target.value })
        }
      />
      <div className={styles.editorGrid}>
        <div>
          <span id={`${id}-qty`}>Quantity</span>
          <div
            className={styles.stepper}
            role="group"
            aria-labelledby={`${id}-qty`}
          >
            <button
              type="button"
              aria-label="Decrease quantity"
              disabled={item.quantity <= 1}
              onClick={() =>
                draft.update(item.id, { quantity: item.quantity - 1 })
              }
            >
              −
            </button>
            <output aria-live="polite">{item.quantity}</output>
            <button
              type="button"
              aria-label="Increase quantity"
              disabled={item.quantity >= 99}
              onClick={() =>
                draft.update(item.id, { quantity: item.quantity + 1 })
              }
            >
              +
            </button>
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-price`}>Each (USD)</label>
          <input
            id={`${id}-price`}
            inputMode="decimal"
            value={item.price}
            aria-invalid={item.invalid || undefined}
            onChange={(event) =>
              draft.update(item.id, { price: event.target.value })
            }
          />
        </div>
      </div>
      <span className={styles.editorLabel}>Shared by</span>
      <PeopleToggles draft={draft} item={item} />
      <div className={styles.editorActions}>
        <DesignButton
          variant="secondary"
          className={styles.removeButton}
          onClick={() => {
            draft.remove(item.id);
            onDone();
          }}
        >
          Remove item
        </DesignButton>
        <DesignButton variant="secondary" onClick={onDone}>
          Done
        </DesignButton>
      </div>
    </div>
  );
}

export function MatchStatus({ draft, tone = "light" }) {
  const difference = draft.totalMinor - PRINTED_TOTAL;
  const message = draft.invalid
    ? "Check the highlighted item."
    : draft.unassigned
      ? `${draft.unassigned} item${draft.unassigned > 1 ? "s" : ""} still need someone.`
      : draft.matches
        ? "Matches the printed total"
        : `${money(Math.abs(difference))} ${difference > 0 ? "over" : "under"} the printed total`;
  return (
    <p
      aria-live="polite"
      className={cn(
        styles.match,
        draft.ready ? styles.matchGood : styles.matchWarn,
        tone === "dark" && styles.matchDark,
      )}
    >
      <span aria-hidden="true">{draft.ready ? "✓" : "!"}</span>
      {message}
    </p>
  );
}

export function ConfirmBar({ draft }) {
  return (
    <div className={styles.confirmBar}>
      <div>
        <span>Total</span>
        <strong>
          <AnimatedMoney amountMinor={draft.totalMinor} currency={CURRENCY} />
        </strong>
      </div>
      <DesignButton
        icon="check"
        disabled={!draft.ready}
        onClick={draft.confirm}
      >
        Add expense
      </DesignButton>
    </div>
  );
}

export function ShareList({ draft }) {
  return (
    <ul className={styles.shareList}>
      {people.map((person) => (
        <li key={person.id}>
          <Avatar person={person} />
          <span>
            {person.name}
            {person.id === draft.payerId && <small>Paid the bill</small>}
          </span>
          <strong>
            {draft.shares.has(person.id) ? (
              <AnimatedMoney
                amountMinor={draft.shares.get(person.id)}
                currency={CURRENCY}
              />
            ) : (
              "—"
            )}
          </strong>
        </li>
      ))}
    </ul>
  );
}

export function Confirmed({ draft }) {
  const payer = personById(draft.payerId);
  return (
    <div className={styles.confirmed} role="status">
      <span className={styles.confirmedMark} aria-hidden="true">
        ✓
      </span>
      <p>
        {draft.merchant || "Malis Phnom Penh"} · {money(draft.totalMinor)} paid
        by {payer.name}
      </p>
      <ShareList draft={draft} />
      <DesignButton variant="secondary" icon="replay" onClick={draft.reset}>
        Review again
      </DesignButton>
    </div>
  );
}
