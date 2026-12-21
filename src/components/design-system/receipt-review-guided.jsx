"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Collapsible } from "radix-ui";
import { AnimatedMoney } from "@/components/ui/animated-money";
import { DatePicker, formatPickerDate } from "@/components/ui/date-picker";
import { SelectControl } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { moneyInputValue, parseMoneyToMinor } from "@/lib/money";
import {
  parseReceiptQuantity,
  receiptLineTotal,
} from "@/lib/receipt-item-price";
import { allocateReceiptReview } from "@/lib/receipt-review";
import { DesignButton } from "./primitives";
import { expenseCategories, getExpenseCategory } from "./expense-categories";
import {
  Confirmed,
  CURRENCY,
  money,
  people,
  PeopleToggles,
  personById,
  PhoneHeader,
  ShareList,
} from "./receipt-review-parts";
import receiptPhotoExample from "./assets/receipt-photo-example.webp";
import styles from "./receipt-review-concepts.module.css";

const everyone = people.map((person) => person.id);
const payerOptions = people.map(({ id, name, initials, tone }) => ({
  value: id,
  label: name,
  initials,
  tone,
}));
const categoryOptions = expenseCategories.map(({ id, label }) => ({
  value: id,
  label,
}));
const splitMethods = [
  { value: "proportional", label: "By item share" },
  { value: "equal", label: "Split evenly" },
  { value: "custom", label: "Custom amounts" },
];
const extraFields = [
  ["subtotal", "Subtotal"],
  ["tax", "Tax"],
  ["service", "Service charge"],
  ["discount", "Discount"],
  ["total", "Printed total"],
];
const samples = {
  clear: { label: "Clear scan", total: "44.90", flagged: [] },
  check: { label: "Needs a check", total: "49.90", flagged: ["greens"] },
};

function startingDraft(sample) {
  return {
    items: [
      ["amok", "Fish amok", "22.00"],
      ["greens", "Morning glory", "8.00"],
      ["tea", "Iced tea", "9.00"],
    ].map(([id, name, price]) => ({
      id,
      name,
      quantity: "1",
      price,
      total: price,
      peopleIds: everyone,
      flagged: samples[sample].flagged.includes(id),
    })),
    details: {
      merchant: "Malis Phnom Penh",
      date: "2026-10-29",
      payerId: people[0].id,
      category: "meals",
    },
    extras: {
      subtotal: "39.00",
      tax: "3.90",
      service: "2.00",
      discount: "0.00",
      total: samples[sample].total,
    },
    method: "proportional",
    custom: {},
  };
}

function toMinor(value, options) {
  try {
    return parseMoneyToMinor(value, CURRENCY, options);
  } catch {
    return null;
  }
}
// Custom amounts may be negative, so a person can take more of a discount.
function toSignedMinor(value) {
  const input = String(value ?? "").trim();
  const negative = input.startsWith("-");
  const amount = toMinor(negative ? input.slice(1) : input, {
    allowZero: true,
  });
  return amount === null ? null : negative ? -amount : amount;
}
function signedInput(amountMinor) {
  return `${amountMinor < 0 ? "-" : ""}${moneyInputValue(Math.abs(amountMinor), CURRENCY)}`;
}
function validQuantity(value) {
  try {
    parseReceiptQuantity(value);
    return true;
  } catch {
    return false;
  }
}

/** The same amounts, checks and allocation as the live receipt form. */
function review({ items, extras, method, custom, details }) {
  const rows = items.map((item) => {
    const totalMinor = toMinor(item.total);
    return {
      ...item,
      totalMinor: totalMinor ?? 0,
      invalid:
        totalMinor === null ||
        !item.name.trim() ||
        !validQuantity(item.quantity) ||
        (item.price.trim() !== "" &&
          toMinor(item.price, { allowZero: true }) === null),
    };
  });
  const amounts = Object.fromEntries(
    extraFields.map(([name]) => [
      name,
      toMinor(extras[name], { allowZero: name !== "total" }),
    ]),
  );
  const extrasValid = Object.values(amounts).every((value) => value !== null);
  const itemTotal = rows.reduce((sum, row) => sum + row.totalMinor, 0);
  const unassigned = rows.filter((row) => !row.peopleIds.length).length;
  const involved = everyone.filter((id) =>
    rows.some((row) => row.peopleIds.includes(id)),
  );
  const base = {
    rows,
    amounts,
    extrasValid,
    itemTotal,
    involved,
    totalMinor: amounts.total ?? 0,
    shares: new Map(),
    ready: false,
    extrasNeedCheck: !extrasValid,
  };
  if (!rows.length) return { ...base, message: "Add at least one item." };
  if (rows.some((row) => row.invalid))
    return { ...base, message: "Finish the highlighted item." };
  if (unassigned)
    return {
      ...base,
      message: `${unassigned} item${unassigned > 1 ? "s" : ""} still need${unassigned > 1 ? "" : "s"} someone.`,
    };
  if (!extrasValid)
    return {
      ...base,
      message: "Check the amounts in Tax, service & discount.",
    };

  const toShare = amounts.total - itemTotal;
  let customLeft = 0;
  if (method === "custom") {
    const entered = involved.map((id) => toSignedMinor(custom[id] ?? "0.00"));
    if (entered.includes(null))
      return {
        ...base,
        extrasNeedCheck: true,
        message: "Enter a valid custom amount for everyone.",
      };
    customLeft = toShare - entered.reduce((sum, value) => sum + value, 0);
    if (customLeft !== 0)
      return {
        ...base,
        extrasNeedCheck: true,
        message: `Custom amounts are ${money(Math.abs(customLeft))} ${customLeft > 0 ? "short" : "over"}.`,
      };
  }
  let allocation;
  try {
    allocation = allocateReceiptReview({
      adjustmentMethod: method,
      customAdjustments: involved.map((participantId) => ({
        participantId,
        amountMinor: toSignedMinor(custom[participantId] ?? "0.00"),
      })),
      items: rows.map((row) => ({
        clientKey: row.id,
        participantIds: row.peopleIds,
        totalMinor: row.totalMinor,
      })),
      totalMinor: amounts.total,
    });
  } catch (error) {
    return { ...base, extrasNeedCheck: true, message: error.message };
  }
  const shares = new Map(everyone.map((id) => [id, 0]));
  allocation.finalShares.forEach((row) =>
    shares.set(row.participantId, row.amountMinor),
  );
  // How much of the extras each person takes: the starting custom amounts.
  const adjustments = new Map(shares);
  allocation.itemAssignments.forEach((row) =>
    adjustments.set(
      row.participantId,
      adjustments.get(row.participantId) - row.amountMinor,
    ),
  );

  const expected = itemTotal + amounts.tax + amounts.service - amounts.discount;
  const difference = amounts.total - expected;
  const subtotalDifference = itemTotal - amounts.subtotal;
  const flagged = rows.filter((row) => row.flagged).length;
  const ready = Boolean(details.date);
  const done = { ...base, shares, adjustments, ready };
  if (!ready) return { ...done, message: "Choose a date." };
  if (difference !== 0)
    return {
      ...done,
      extrasNeedCheck: true,
      message: `The printed total is ${money(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than these lines. If you add it now, the difference is shared too.`,
    };
  if (subtotalDifference !== 0)
    return {
      ...done,
      extrasNeedCheck: true,
      message: `Items are ${money(Math.abs(subtotalDifference))} ${subtotalDifference > 0 ? "over" : "under"} the printed subtotal.`,
    };
  if (flagged)
    return {
      ...done,
      message: `${flagged} line${flagged > 1 ? "s were" : " was"} hard to read. Take a quick look.`,
    };
  return { ...done, good: true, message: "Everything matches the receipt." };
}

function Disclosure({ label, summary, amount, warn, defaultOpen, children }) {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  return (
    <Collapsible.Root
      className={cn(styles.fold, warn && styles.foldWarn)}
      open={open}
      onOpenChange={setOpen}
    >
      <Collapsible.Trigger className={styles.foldTrigger}>
        <span className={styles.foldLabel}>
          <span>
            {label}
            {warn && <em className={styles.checkBadge}>Check</em>}
          </span>
          <small>{summary}</small>
        </span>
        {amount && <strong>{amount}</strong>}
        <svg
          className={styles.foldChevron}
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
      </Collapsible.Trigger>
      <Collapsible.Content className={styles.foldContent}>
        <div className={styles.foldFields}>{children}</div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}

function Field({ label, invalid, ...props }) {
  const id = useId();
  return (
    <div className={styles.guidedField}>
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={invalid || undefined} {...props} />
    </div>
  );
}

function LineEditor({ item, update, draft, onRemove, onDone }) {
  const root = useRef(null);
  useEffect(() => {
    root.current?.querySelector("input")?.focus({ preventScroll: true });
  }, []);

  // Match the live form: quantity and unit price refill the line total.
  function reprice(patch) {
    const next = { ...item, ...patch };
    const unit = toMinor(next.price, { allowZero: true });
    if (unit !== null && validQuantity(next.quantity))
      patch.total = moneyInputValue(
        receiptLineTotal(unit, next.quantity),
        CURRENCY,
      );
    update(patch);
  }
  return (
    <div ref={root} className={cn(styles.editor, styles.guidedEditor)}>
      <Field
        label="Item"
        value={item.name}
        maxLength={160}
        placeholder="What was it?"
        onChange={(event) => update({ name: event.target.value })}
      />
      <div className={styles.lineGrid}>
        <Field
          label="Quantity"
          inputMode="decimal"
          value={item.quantity}
          invalid={!validQuantity(item.quantity)}
          onChange={(event) => reprice({ quantity: event.target.value })}
        />
        <Field
          label="Each"
          inputMode="decimal"
          value={item.price}
          placeholder="0.00"
          invalid={
            item.price.trim() !== "" &&
            toMinor(item.price, { allowZero: true }) === null
          }
          onChange={(event) => reprice({ price: event.target.value })}
        />
        <Field
          label="Line total"
          inputMode="decimal"
          value={item.total}
          placeholder="0.00"
          invalid={item.total.trim() !== "" && toMinor(item.total) === null}
          onChange={(event) => update({ total: event.target.value })}
        />
      </div>
      <span className={styles.editorLabel}>Shared by</span>
      <PeopleToggles draft={draft} item={item} />
      <div className={styles.editorActions}>
        <DesignButton
          variant="secondary"
          className={styles.removeButton}
          onClick={onRemove}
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

function GuidedPhone({ sample }) {
  const [state, setState] = useState(() => startingDraft(sample));
  const [editing, setEditing] = useState(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const photoId = useId();
  const addButton = useRef(null);
  const lines = useRef(new Map());
  const nextId = useRef(1);
  const result = useMemo(() => review(state), [state]);
  const { details, extras, method, custom } = state;
  const category = getExpenseCategory(details.category);

  const setDetail = (patch) =>
    setState((now) => ({ ...now, details: { ...now.details, ...patch } }));
  const updateItem = (id, patch) =>
    setState((now) => ({
      ...now,
      items: now.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    }));
  const draft = {
    shares: result.shares,
    totalMinor: result.totalMinor,
    payerId: details.payerId,
    merchant: details.merchant.trim() || "Receipt",
    togglePerson(itemId, personId) {
      const item = state.items.find((row) => row.id === itemId);
      updateItem(itemId, {
        peopleIds: everyone.filter((id) =>
          id === personId
            ? !item.peopleIds.includes(id)
            : item.peopleIds.includes(id),
        ),
      });
    },
    reset() {
      setState(startingDraft(sample));
      setEditing(null);
      setPhotoOpen(false);
      setConfirmed(false);
    },
  };

  function addItem() {
    const id = `new-${nextId.current++}`;
    setState((now) => ({
      ...now,
      items: [
        ...now.items,
        {
          id,
          name: "",
          quantity: "1",
          price: "",
          total: "",
          peopleIds: everyone,
          flagged: false,
        },
      ],
    }));
    setEditing(id);
  }
  function finishItem(id) {
    updateItem(id, { flagged: false });
    setEditing(null);
    requestAnimationFrame(() => lines.current.get(id)?.focus());
  }
  function removeItem(id) {
    setState((now) => ({
      ...now,
      items: now.items.filter((item) => item.id !== id),
    }));
    setEditing(null);
    requestAnimationFrame(() => addButton.current?.focus());
  }
  function changeMethod(next) {
    setState((now) => ({
      ...now,
      method: next,
      // Start from the current split, so custom amounts already add up.
      custom:
        next === "custom" && result.adjustments
          ? Object.fromEntries(
              everyone.map((id) => [
                id,
                signedInput(result.adjustments.get(id)),
              ]),
            )
          : now.custom,
    }));
  }

  if (confirmed)
    return (
      <>
        <PhoneHeader eyebrow="DONE" title="Added to the bill." />
        <Confirmed draft={draft} />
      </>
    );

  const { amounts } = result;
  const extrasSummary = [
    amounts.tax > 0 && `${money(amounts.tax)} tax`,
    amounts.service > 0 && `${money(amounts.service)} service`,
    amounts.discount > 0 && `${money(amounts.discount)} off`,
  ].filter(Boolean);
  const net = result.extrasValid
    ? amounts.tax + amounts.service - amounts.discount
    : null;
  const methodLabel = splitMethods.find((row) => row.value === method).label;

  return (
    <>
      <PhoneHeader
        eyebrow="ALMOST THERE"
        title="Check the receipt."
        caption="Tap a line to fix it. Tap a face to share it."
      />
      <div className={styles.body}>
        <Disclosure
          label={draft.merchant}
          summary={`${personById(details.payerId).name} paid · ${formatPickerDate(details.date)} · ${category.label}`}
        >
          <Field
            label="Merchant"
            value={details.merchant}
            maxLength={120}
            onChange={(event) => setDetail({ merchant: event.target.value })}
          />
          <div className={styles.guidedField}>
            <span>Paid by</span>
            <SelectControl
              person
              aria-label="Paid by"
              options={payerOptions}
              value={details.payerId}
              onValueChange={(payerId) => setDetail({ payerId })}
            />
          </div>
          <DatePicker
            label="Date"
            value={details.date}
            onValueChange={(date) => setDetail({ date })}
          />
          <div className={styles.guidedField}>
            <span>Category</span>
            <SelectControl
              aria-label="Category"
              options={categoryOptions}
              value={details.category}
              onValueChange={(next) => setDetail({ category: next })}
            />
          </div>
        </Disclosure>

        <div className={styles.paper}>
          <div className={styles.paperHead}>
            <strong>ITEMS</strong>
            <button
              type="button"
              className={styles.photoToggle}
              aria-expanded={photoOpen}
              aria-controls={photoId}
              onClick={() => setPhotoOpen((open) => !open)}
            >
              {photoOpen ? "Hide receipt photo" : "View receipt photo"}
            </button>
            <div id={photoId} hidden={!photoOpen}>
              <Image
                src={receiptPhotoExample}
                alt="Original receipt photo"
                sizes="340px"
                className={styles.photoLarge}
              />
            </div>
          </div>
          <ul className={styles.paperItems}>
            {result.rows.map((item) =>
              editing === item.id ? (
                <li key={item.id}>
                  <LineEditor
                    item={item}
                    draft={draft}
                    update={(patch) => updateItem(item.id, patch)}
                    onRemove={() => removeItem(item.id)}
                    onDone={() => finishItem(item.id)}
                  />
                </li>
              ) : (
                <li key={item.id} className={styles.paperRow}>
                  <button
                    type="button"
                    ref={(node) => {
                      if (node) lines.current.set(item.id, node);
                      else lines.current.delete(item.id);
                    }}
                    className={cn(
                      styles.paperLine,
                      item.invalid && styles.invalid,
                    )}
                    onClick={() => setEditing(item.id)}
                    aria-label={`Edit ${item.name || "new item"}, ${money(item.totalMinor)}${item.flagged ? ", hard to read" : ""}`}
                  >
                    <span>
                      {item.quantity.trim() !== "1" && (
                        <em>{item.quantity}×</em>
                      )}
                      {item.name || "New item"}
                    </span>
                    {item.flagged && (
                      <span className={styles.checkBadge}>Check</span>
                    )}
                    <span className={styles.leader} aria-hidden="true" />
                    <strong>{money(item.totalMinor)}</strong>
                  </button>
                  <PeopleToggles draft={draft} item={item} compact />
                </li>
              ),
            )}
          </ul>
          <button
            ref={addButton}
            type="button"
            className={styles.addLine}
            onClick={addItem}
          >
            + Add a line
          </button>
          <Disclosure
            label="Tax, service & discount"
            summary={`${extrasSummary.join(" · ") || "None"}${extrasSummary.length ? ` · ${methodLabel}` : ""}`}
            amount={
              net ? `${net < 0 ? "−" : "+"}${money(Math.abs(net))}` : undefined
            }
            warn={result.extrasNeedCheck}
            defaultOpen={result.extrasNeedCheck}
          >
            <div className={styles.extrasGrid}>
              {extraFields.map(([name, label]) => (
                <Field
                  key={name}
                  label={label}
                  inputMode="decimal"
                  value={extras[name]}
                  invalid={amounts[name] === null}
                  onChange={(event) => {
                    const value = event.target.value;
                    setState((now) => ({
                      ...now,
                      extras: { ...now.extras, [name]: value },
                    }));
                  }}
                />
              ))}
            </div>
            <div className={styles.guidedField}>
              <span>How to share the extras</span>
              <SelectControl
                aria-label="How to share the extras"
                options={splitMethods}
                value={method}
                onValueChange={changeMethod}
              />
            </div>
            {method === "custom" && (
              <div className={styles.lineGrid}>
                {result.involved.map((id) => (
                  <Field
                    key={id}
                    label={personById(id).name}
                    // Phones' decimal keypads have no minus sign.
                    inputMode="text"
                    value={custom[id] ?? "0.00"}
                    invalid={toSignedMinor(custom[id] ?? "0.00") === null}
                    onChange={(event) => {
                      const value = event.target.value;
                      setState((now) => ({
                        ...now,
                        custom: { ...now.custom, [id]: value },
                      }));
                    }}
                  />
                ))}
              </div>
            )}
          </Disclosure>
          <dl className={styles.paperTotals}>
            <div className={styles.paperTotal}>
              <dt>TOTAL USD</dt>
              <dd>{money(result.totalMinor)}</dd>
            </div>
          </dl>
        </div>

        <section className={styles.sharesBlock} aria-label="Shares">
          <h5>Who pays what</h5>
          <ShareList draft={draft} />
        </section>
      </div>
      <div className={cn(styles.confirmBar, styles.guidedConfirm)}>
        <p
          aria-live="polite"
          className={cn(
            styles.match,
            result.good ? styles.matchGood : styles.matchWarn,
          )}
        >
          <span aria-hidden="true">{result.good ? "✓" : "!"}</span>
          {result.message}
        </p>
        <div>
          <span>Total</span>
          <strong>
            <AnimatedMoney
              amountMinor={result.totalMinor}
              currency={CURRENCY}
            />
          </strong>
        </div>
        <DesignButton
          icon="check"
          disabled={!result.ready}
          onClick={() => setConfirmed(true)}
        >
          Add expense
        </DesignButton>
      </div>
    </>
  );
}

/* 4 · Items first: everything else folds away until it needs attention. */
export function GuidedReview() {
  const [sample, setSample] = useState("clear");
  const [run, setRun] = useState(0);
  return (
    <figure className={cn(styles.option, styles.featured)}>
      <figcaption className={styles.featuredCaption}>
        <span className={styles.explorationLabel}>04 · NEW</span>
        <h3>Items first</h3>
        <p>
          Items and who shared them stay front and centre. The receipt details
          and the extras each fold into one row, and the extras open by
          themselves when the totals don’t add up.
        </p>
        <div
          className={styles.sampleSwitch}
          role="group"
          aria-label="Sample scan"
        >
          {Object.entries(samples).map(([id, { label }]) => (
            <button
              key={id}
              type="button"
              aria-pressed={sample === id}
              onClick={() => setSample(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <DesignButton
          variant="ghost"
          icon="replay"
          className={styles.reset}
          onClick={() => setRun((count) => count + 1)}
        >
          Reset sample
        </DesignButton>
      </figcaption>
      <section className={styles.phone} aria-label="Items first review preview">
        <GuidedPhone key={`${sample}-${run}`} sample={sample} />
      </section>
    </figure>
  );
}
