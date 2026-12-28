"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence } from "motion/react";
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
import { DesignBadge, DesignButton } from "./primitives";
import { motionTiming } from "./motion-tokens";
import { expenseCategories, getExpenseCategory } from "./expense-categories";
import {
  AvatarStack,
  CURRENCY,
  money,
  people,
  PhoneHeader,
  useFindPerson,
  useReviewPeople,
} from "./receipt-review-parts";
import { ScanIcon } from "./receipt-scan-icon";
import { Chevron, DrawnCheck, Reveal, Rise } from "./receipt-review-motion";
import { AssignSheet } from "./receipt-review-sheets";
import {
  checksLabel,
  CheckTray,
  mismatchKey,
  reviewChecks,
} from "./receipt-review-checks";
import { ReviewDone } from "./receipt-review-done";
import { ShareBreakdown } from "./receipt-review-shares";
import { useDesignReducedMotion } from "./use-design-reduced-motion";
import { useKeyboardOpen } from "./use-keyboard-open";
import receiptPhotoExample from "./assets/receipt-photo-example.webp";
import styles from "./receipt-review-concepts.module.css";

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

/** What a scan read, shared by everyone until someone says otherwise. */
export function createReviewDraft(scan, { peopleIds, payerId }) {
  const { items, extras, flagged = [], ...details } = scan;
  return {
    items: items.map(({ id, name, amount }) => ({
      id,
      name,
      quantity: "1",
      price: amount,
      total: amount,
      peopleIds,
      flagged: flagged.includes(id),
    })),
    details: { ...details, payerId },
    extras,
    method: "proportional",
    custom: {},
    // The mismatch someone has already said to keep.
    acceptedKey: null,
  };
}

function startingDraft(sample) {
  const { total, flagged } = samples[sample];
  return createReviewDraft(
    {
      merchant: "Malis Phnom Penh",
      date: "2026-10-29",
      category: "meals",
      items: [
        { id: "amok", name: "Fish amok", amount: "22.00" },
        { id: "greens", name: "Morning glory", amount: "8.00" },
        { id: "tea", name: "Iced tea", amount: "9.00" },
      ],
      extras: {
        subtotal: "39.00",
        tax: "3.90",
        service: "2.00",
        discount: "0.00",
        total,
      },
      flagged,
    },
    { peopleIds: people.map((person) => person.id), payerId: people[0].id },
  );
}

const samplePhoto = { src: receiptPhotoExample, sample: true };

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

function sharedByLabel(ids, group) {
  if (!ids.length) return "Choose who shared it";
  const names = group
    .filter(({ id }) => ids.includes(id))
    .map(({ name }) => name);
  if (names.length === 1) return `Only ${names[0]}`;
  if (names.length === group.length) return "Everyone";
  return names.length === 2 ? names.join(" & ") : `${names.length} people`;
}

/** The same amounts, checks and allocation as the live receipt form. */
function review({ items, extras, method, custom, details }, everyone) {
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
  if (!rows.length)
    return {
      ...base,
      message: "Add at least one item.",
      target: { type: "add" },
    };
  const invalid = rows.find((row) => row.invalid);
  if (invalid)
    return {
      ...base,
      message: "Finish the highlighted item.",
      target: { type: "item", id: invalid.id },
    };
  if (unassigned)
    return {
      ...base,
      message: `${unassigned} item${unassigned > 1 ? "s" : ""} still need${unassigned > 1 ? "" : "s"} someone.`,
      target: {
        type: "people",
        id: rows.find((row) => !row.peopleIds.length).id,
      },
    };
  if (!extrasValid)
    return {
      ...base,
      message: "Check the amounts in Tax, service & discount.",
      target: { type: "extras" },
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
        target: { type: "extras" },
      };
    customLeft = toShare - entered.reduce((sum, value) => sum + value, 0);
    if (customLeft !== 0)
      return {
        ...base,
        extrasNeedCheck: true,
        message: `Custom amounts are ${money(Math.abs(customLeft))} ${customLeft > 0 ? "short" : "over"}.`,
        target: { type: "extras" },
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
    return {
      ...base,
      extrasNeedCheck: true,
      message: error.message,
      target: { type: "extras" },
    };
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
  const ready = Boolean(details.date);
  const done = {
    ...base,
    shares,
    adjustments,
    assignments: allocation.itemAssignments,
    ready,
  };
  if (!ready)
    return {
      ...done,
      message: "Choose a date.",
      target: { type: "details" },
    };
  // These don't block the expense; `reviewChecks` asks about them.
  if (difference !== 0)
    return {
      ...done,
      mismatch: {
        kind: "total",
        linesMinor: expected,
        printedMinor: amounts.total,
      },
    };
  if (subtotalDifference !== 0)
    return {
      ...done,
      mismatch: {
        kind: "subtotal",
        linesMinor: itemTotal,
        printedMinor: amounts.subtotal,
      },
    };
  if (rows.some((row) => row.flagged)) return done;
  return { ...done, good: true, message: "Everything matches the receipt." };
}

function Disclosure({
  label,
  summary,
  amount,
  warn,
  open,
  onOpenChange,
  triggerRef,
  children,
}) {
  return (
    <Collapsible.Root
      className={cn(styles.fold, warn && styles.foldWarn)}
      open={open}
      onOpenChange={onOpenChange}
    >
      <Collapsible.Trigger ref={triggerRef} className={styles.foldTrigger}>
        <span className={styles.foldLabel}>
          <span>
            {label}
            {warn && <DesignBadge tone="warning">Check</DesignBadge>}
          </span>
          <small>{summary}</small>
        </span>
        {amount && <strong>{amount}</strong>}
        <Chevron />
      </Collapsible.Trigger>
      <Collapsible.Content className={styles.foldContent}>
        <div className={styles.foldFields}>{children}</div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}

function Field({ label, hideLabel, invalid, ...props }) {
  const id = useId();
  return (
    <div className={styles.guidedField}>
      <label htmlFor={id} className={hideLabel ? styles.srOnly : undefined}>
        {label}
      </label>
      <input id={id} aria-invalid={invalid || undefined} {...props} />
    </div>
  );
}

/** What one person pays for the item itself, before tax and service. */
function amountEach({ peopleIds, totalMinor, invalid }) {
  if (peopleIds.length < 2 || invalid) return null;
  return {
    text: `${money(Math.round(totalMinor / peopleIds.length))} each`,
    // Someone takes the odd cent when it doesn't divide evenly.
    exact: totalMinor % peopleIds.length === 0,
  };
}

function SharedBy({ item, onOpen, showAmount = true }) {
  const label = sharedByLabel(item.peopleIds, useReviewPeople());
  const chosen = item.peopleIds.length > 0;
  const each = showAmount ? amountEach(item) : null;
  return (
    <DesignButton
      variant="ghost"
      icon={chosen ? undefined : "people"}
      className={cn(styles.sharedBy, !chosen && styles.sharedByEmpty)}
      aria-haspopup="dialog"
      onClick={(event) => onOpen(item, event.currentTarget)}
    >
      {/* Named by what it shows, so asking for it by voice works too. */}
      <span className={styles.srOnly}>
        {item.name || "New item"} shared by:
      </span>{" "}
      {chosen && <AvatarStack ids={item.peopleIds} max={3} />}
      <span className={styles.sharedNames}>{label}</span>{" "}
      {each && (
        <span className={styles.sharedEach}>
          {!each.exact && (
            <>
              <span className={styles.srOnly}>about</span>{" "}
              <span aria-hidden="true">~</span>
            </>
          )}
          {each.text}
        </span>
      )}
      <Chevron />
    </DesignButton>
  );
}

/** A chosen file is shown as it is; some phone formats have no preview. */
function ReceiptPhoto({ photo }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <p className={styles.photoFailed}>This photo can’t be shown here.</p>
    );
  return (
    <Image
      src={photo.src}
      alt="Original receipt photo"
      {...(photo.sample
        ? { sizes: "(max-width: 600px) 100vw, 560px" }
        : { width: 900, height: 1125, unoptimized: true })}
      className={styles.photoLarge}
      onError={() => setFailed(true)}
    />
  );
}

/** Where a scanned photo comes to rest, in place of the button's icon. */
function PhotoThumbnail({ photo, ref }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <Image
      ref={ref}
      src={photo.src}
      alt=""
      width={26}
      height={32}
      unoptimized
      className={styles.photoTarget}
      onError={() => setFailed(true)}
    />
  );
}

const UNDO_MS = 8000;
const DOUBLE_TAP_MS = 500;

function UndoRemoval({ name, onUndo, onExpire }) {
  const [held, setHeld] = useState(false);
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  });
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => expire.current(), UNDO_MS);
    return () => clearTimeout(timer);
  }, [held]);
  return (
    <Rise
      className={styles.undo}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <p>
        <span>{name}</span> removed
      </p>
      <DesignButton variant="ghost" icon="replay" onClick={onUndo}>
        Undo
      </DesignButton>
    </Rise>
  );
}

function LineEditor({ item, isNew, update, onAssign, onRemove, onDone }) {
  const root = useRef(null);
  useEffect(() => {
    // Only a new item needs typing straight away. Focusing a field on an
    // existing one would raise the phone keyboard over half the screen.
    const target = isNew ? root.current?.querySelector("input") : root.current;
    target?.focus({ preventScroll: true });
  }, [isNew]);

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
  // The total can be corrected on its own (a discount, say). Drop the equals
  // sign then, so the line never states a sum that is wrong.
  const unit = toMinor(item.price, { allowZero: true });
  const unfinished = !item.price.trim() || !item.total.trim();
  const addsUp =
    validQuantity(item.quantity) &&
    (unfinished ||
      (unit !== null &&
        receiptLineTotal(unit, item.quantity) === toMinor(item.total)));
  return (
    <div
      ref={root}
      role="group"
      tabIndex={-1}
      aria-label={`Edit ${item.name || "new item"}`}
      className={cn(styles.editor, styles.guidedEditor)}
    >
      <Field
        label="Item"
        hideLabel
        value={item.name}
        maxLength={160}
        placeholder="What was it?"
        onChange={(event) => update({ name: event.target.value })}
      />
      <div className={styles.sumGrid}>
        <Field
          label="Qty"
          inputMode="decimal"
          value={item.quantity}
          invalid={!validQuantity(item.quantity)}
          onChange={(event) => reprice({ quantity: event.target.value })}
        />
        <span aria-hidden="true">×</span>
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
        <span aria-hidden="true">{addsUp ? "=" : ""}</span>
        <Field
          label="Line total"
          inputMode="decimal"
          value={item.total}
          placeholder="0.00"
          invalid={item.total.trim() !== "" && toMinor(item.total) === null}
          onChange={(event) => update({ total: event.target.value })}
        />
      </div>
      <div className={styles.editorShare}>
        <span className={styles.editorLabel}>Shared by</span>
        <SharedBy item={item} onOpen={onAssign} showAmount={false} />
      </div>
      <div className={styles.editorActions}>
        <DesignButton
          variant="ghost"
          icon="trash"
          className={styles.removeButton}
          onClick={onRemove}
        >
          Remove item
        </DesignButton>
        <DesignButton icon="check" onClick={onDone}>
          Done
        </DesignButton>
      </div>
    </div>
  );
}

/**
 * Items first itself: the page under its heading, and its bottom bar. The page
 * owns the draft, so leaving the review and coming back loses nothing.
 */
export function ItemsFirstReview({
  draft: state,
  onDraftChange: setState,
  photo = samplePhoto,
  photoRef,
  heading: Heading = "h5",
  onAdd,
}) {
  const group = useReviewPeople();
  const findPerson = useFindPerson();
  const everyone = useMemo(() => group.map((person) => person.id), [group]);
  const [editing, setEditing] = useState(null);
  const [newItemId, setNewItemId] = useState(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [removed, setRemoved] = useState(null); // { item, index } until undone
  // Contents outlive `open`, so a closing sheet doesn't change mid-animation.
  const [sheet, setSheet] = useState({ open: false, itemId: null });
  const keyboardOpen = useKeyboardOpen();
  const reducedMotion = useDesignReducedMotion();
  const revealTimer = useRef(null);
  useEffect(() => () => clearTimeout(revealTimer.current), []);
  const sheetTrigger = useRef(null);
  const detailsTrigger = useRef(null);
  const extrasTrigger = useRef(null);
  const itemNodes = useRef(new Map());
  const addButton = useRef(null);
  const checksNode = useRef(null);
  const confirmButton = useRef(null);
  const justAnswered = useRef(false);
  const lines = useRef(new Map());
  const result = useMemo(() => review(state, everyone), [state, everyone]);
  const { details, extras, method, custom, acceptedKey } = state;
  const category = getExpenseCategory(details.category);
  const checks = reviewChecks(result, {
    acceptedKey,
    custom: method === "custom",
  });
  const amountCheck = checks.find((check) => check.type === "amount");
  const allChecked = result.ready && !checks.length;
  const statusMessage = checks.length
    ? `${checksLabel(checks.length)}.`
    : allChecked && !result.good
      ? "All checked."
      : result.message;

  const setDetail = (patch) =>
    setState((now) => ({ ...now, details: { ...now.details, ...patch } }));
  const updateItem = (id, patch) =>
    setState((now) => ({
      ...now,
      items: now.items.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      ),
    }));
  const merchant = details.merchant.trim() || "Receipt";

  // Bring a problem to the top of the screen, clear of the bottom bar.
  function reveal(find, focus) {
    const still = reducedMotion !== false;
    // Rows opening and closing move the target and can cut a scroll short, so
    // wait for them to settle first.
    const wait = still ? 0 : motionTiming.reveal * 1000 + 60;
    clearTimeout(revealTimer.current);
    revealTimer.current = setTimeout(() => {
      const node = find();
      if (!node) return;
      node.scrollIntoView({
        block: "start",
        behavior: still ? "auto" : "smooth",
      });
      if (focus) node.focus({ preventScroll: true });
    }, wait);
  }
  function goTo(target) {
    if (target.type === "item" || target.type === "people") {
      if (target.type === "item") setEditing(target.id);
      else {
        const item = state.items.find((row) => row.id === target.id);
        const node = itemNodes.current.get(target.id);
        openAssign(item, node?.querySelector("[aria-haspopup]"));
      }
      // The editor takes focus itself as it opens.
      reveal(() => itemNodes.current.get(target.id));
    } else if (target.type === "extras") {
      setExtrasOpen(true);
      reveal(() => extrasTrigger.current, true);
    } else if (target.type === "details") {
      setDetailsOpen(true);
      reveal(() => detailsTrigger.current, true);
    } else reveal(() => addButton.current, true);
  }

  function openAssign(item, trigger) {
    sheetTrigger.current = trigger;
    setSheet({ open: true, itemId: item.id });
  }
  function closeSheet() {
    setSheet((now) => ({ ...now, open: false }));
  }
  function handleSheetClosed(event) {
    event.preventDefault();
    const target = sheetTrigger.current?.isConnected
      ? sheetTrigger.current
      : addButton.current;
    target?.focus({ preventScroll: true });
  }
  function answerCheck(check, answer) {
    // The next question lands under the same finger, so a double tap mustn't
    // answer that one too.
    if (justAnswered.current) return;
    justAnswered.current = true;
    setTimeout(() => {
      justAnswered.current = false;
    }, DOUBLE_TAP_MS);
    if (answer === "edit") {
      setTrayOpen(false);
      return goTo(
        check.item ? { type: "item", id: check.item.id } : { type: "extras" },
      );
    }
    if (check.item) updateItem(check.item.id, { flagged: false });
    else if (answer === "keep") {
      const key = mismatchKey(result.mismatch);
      setState((now) => ({ ...now, acceptedKey: key }));
    } else
      setState((now) => ({
        ...now,
        extras: { ...now.extras, ...check.fix.extras },
      }));
    // The answered question leaves, so hand focus to the next step.
    const last = checks.length === 1;
    if (last) setTrayOpen(false);
    requestAnimationFrame(() =>
      (last ? confirmButton : checksNode).current?.focus({
        preventScroll: true,
      }),
    );
  }
  // An amount in doubt needs an answer before the expense is added.
  function submit() {
    if (!amountCheck)
      return onAdd({
        merchant,
        date: details.date,
        category: details.category,
        payerId: details.payerId,
        totalMinor: result.totalMinor,
        items: result.rows,
        // Only the people who had something, as the ledger records it.
        shares: new Map(
          result.involved.map((id) => [id, result.shares.get(id)]),
        ),
      });
    setTrayOpen(true);
    requestAnimationFrame(() => checksNode.current?.focus());
  }

  function addItem() {
    const id = `new-${Date.now()}`;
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
    setNewItemId(id);
    setEditing(id);
  }
  function finishItem(id) {
    updateItem(id, { flagged: false });
    setNewItemId(null);
    setEditing(null);
    requestAnimationFrame(() => lines.current.get(id)?.focus());
  }
  function removeItem(id) {
    const index = state.items.findIndex((item) => item.id === id);
    const item = state.items[index];
    // Backing out of an untouched new line leaves nothing worth restoring.
    const blank = !item.name.trim() && !item.price.trim() && !item.total.trim();
    setState((now) => ({
      ...now,
      items: now.items.filter((row) => row.id !== id),
    }));
    setRemoved(blank ? null : { item, index });
    setNewItemId(null);
    setEditing(null);
    requestAnimationFrame(() =>
      addButton.current?.focus({ preventScroll: true }),
    );
  }
  function undoRemove() {
    const { item, index } = removed;
    setState((now) =>
      now.items.some((row) => row.id === item.id)
        ? now
        : { ...now, items: now.items.toSpliced(index, 0, item) },
    );
    setRemoved(null);
    requestAnimationFrame(() => lines.current.get(item.id)?.focus());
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

  const { amounts } = result;
  const undo = removed && (
    <UndoRemoval
      key={removed.item.id}
      name={removed.item.name.trim() || "Item"}
      onUndo={undoRemove}
      onExpire={() => setRemoved(null)}
    />
  );
  const sheetItem = state.items.find((item) => item.id === sheet.itemId);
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
      <div className={styles.body}>
        <Disclosure
          label={merchant}
          summary={`${findPerson(details.payerId).name} paid · ${formatPickerDate(details.date)} · ${category.label}`}
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
          triggerRef={detailsTrigger}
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
              options={group.map(({ id, name, initials, tone }) => ({
                value: id,
                label: name,
                initials,
                tone,
              }))}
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
            <Collapsible.Root
              className={styles.photo}
              open={photoOpen}
              onOpenChange={setPhotoOpen}
            >
              <Collapsible.Trigger asChild>
                <DesignButton
                  variant="ghost"
                  icon={photoRef ? undefined : "receipt"}
                >
                  {photoRef && <PhotoThumbnail ref={photoRef} photo={photo} />}
                  {photoOpen ? "Hide receipt photo" : "View receipt photo"}
                </DesignButton>
              </Collapsible.Trigger>
              <Collapsible.Content className={styles.foldContent}>
                <ReceiptPhoto photo={photo} />
              </Collapsible.Content>
            </Collapsible.Root>
          </div>
          <ul className={styles.paperItems}>
            <AnimatePresence initial={false}>
              {result.rows.map((item) => (
                <Reveal
                  as="li"
                  key={item.id}
                  ref={(node) => {
                    if (node) itemNodes.current.set(item.id, node);
                    else itemNodes.current.delete(item.id);
                  }}
                  className={styles.revealTarget}
                >
                  <AnimatePresence initial={false}>
                    {editing === item.id ? (
                      <Reveal key="edit">
                        <LineEditor
                          item={item}
                          isNew={newItemId === item.id}
                          onAssign={openAssign}
                          update={(patch) => updateItem(item.id, patch)}
                          onRemove={() => removeItem(item.id)}
                          onDone={() => finishItem(item.id)}
                        />
                      </Reveal>
                    ) : (
                      <Reveal key="line">
                        <div className={styles.paperRow}>
                          <DesignButton
                            variant="ghost"
                            icon="pencil"
                            ref={(node) => {
                              if (node) lines.current.set(item.id, node);
                              else lines.current.delete(item.id);
                            }}
                            className={cn(
                              styles.lineButton,
                              item.invalid && styles.invalid,
                            )}
                            onClick={() => setEditing(item.id)}
                            aria-label={`Edit ${item.name || "new item"}, ${money(item.totalMinor)}${item.flagged ? ", hard to read" : ""}`}
                          >
                            {(icon) => (
                              <>
                                <span>
                                  {item.quantity.trim() !== "1" && (
                                    <em>{item.quantity}×</em>
                                  )}
                                  {item.name || "New item"}
                                </span>
                                <span
                                  className={styles.leader}
                                  aria-hidden="true"
                                />
                                <strong
                                  className={cn(item.flagged && styles.marked)}
                                >
                                  {money(item.totalMinor)}
                                </strong>
                                {icon}
                              </>
                            )}
                          </DesignButton>
                          <SharedBy item={item} onOpen={openAssign} />
                        </div>
                      </Reveal>
                    )}
                  </AnimatePresence>
                </Reveal>
              ))}
            </AnimatePresence>
          </ul>
          <DesignButton
            ref={addButton}
            variant="ghost"
            icon="plus"
            className={styles.addItem}
            onClick={addItem}
          >
            Add a line
          </DesignButton>
          <Disclosure
            label="Tax, service & discount"
            summary={`${extrasSummary.join(" · ") || "None"}${extrasSummary.length ? ` · ${methodLabel}` : ""}`}
            amount={
              net ? `${net < 0 ? "−" : "+"}${money(Math.abs(net))}` : undefined
            }
            warn={result.extrasNeedCheck}
            open={extrasOpen}
            onOpenChange={setExtrasOpen}
            triggerRef={extrasTrigger}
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
                    label={findPerson(id).name}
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
              <dd>
                <span
                  className={
                    amountCheck && result.mismatch.kind === "total"
                      ? styles.marked
                      : undefined
                  }
                >
                  {money(result.totalMinor)}
                </span>
              </dd>
            </div>
          </dl>
        </div>

        <section className={styles.sharesBlock} aria-label="Shares">
          <Heading>Who pays what</Heading>
          {result.shares.size > 0 && (
            <p className={styles.sharesHint}>
              Tap a name to see how it adds up.
            </p>
          )}
          <ShareBreakdown result={result} payerId={details.payerId} />
        </section>
      </div>
      <p role="status" className={styles.srOnly}>
        {removed
          ? `${removed.item.name.trim() || "Item"} removed. Undo is available.`
          : statusMessage}
      </p>
      <div
        className={cn(styles.confirmBar, styles.guidedConfirm)}
        data-compact={keyboardOpen || undefined}
      >
        <AnimatePresence>{undo}</AnimatePresence>
        <div className={styles.barPanel}>
          <div className={styles.status}>
            {checks.length > 0 ? (
              <CheckTray
                ref={checksNode}
                checks={checks}
                cropped={photo.sample}
                heading={Heading}
                open={trayOpen && !keyboardOpen}
                onOpenChange={setTrayOpen}
                onAnswer={answerCheck}
              />
            ) : result.target ? (
              <DesignButton
                variant="ghost"
                icon="arrow"
                className={styles.statusButton}
                onClick={() => goTo(result.target)}
              >
                {(icon) => (
                  <>
                    <span className={styles.statusText}>{result.message}</span>
                    <span className={styles.statusShow}>
                      <span>Show</span> {icon}
                    </span>
                  </>
                )}
              </DesignButton>
            ) : (
              <p
                aria-hidden="true"
                className={cn(styles.match, styles.matchGood)}
              >
                <DrawnCheck size={14} />
                {statusMessage}
              </p>
            )}
          </div>
          <div className={styles.barTotal}>
            <span className={styles.srOnly}>Total</span>
            {/* The hidden status above already says this to screen readers. */}
            <small
              aria-hidden="true"
              className={cn(allChecked && styles.barGood)}
            >
              {allChecked ? (
                <>
                  <DrawnCheck size={13} />{" "}
                  {result.good ? "Matches receipt" : "All checked"}
                </>
              ) : (
                "Total"
              )}
            </small>
            <strong>
              <AnimatedMoney
                amountMinor={result.totalMinor}
                currency={CURRENCY}
              />
            </strong>
          </div>
          <DesignButton
            ref={confirmButton}
            className={styles.barAdd}
            disabled={!result.ready}
            onClick={submit}
          >
            Add expense
          </DesignButton>
        </div>
      </div>
      {sheetItem && (
        <AssignSheet
          open={sheet.open}
          onOpenChange={(open) => !open && closeSheet()}
          onCloseAutoFocus={handleSheetClosed}
          itemName={sheetItem.name || "New item"}
          peopleIds={sheetItem.peopleIds}
          onChange={(peopleIds) => updateItem(sheetItem.id, { peopleIds })}
          onDone={() => closeSheet()}
        />
      )}
    </>
  );
}

function GuidedPhone({ sample }) {
  const [draft, setDraft] = useState(() => startingDraft(sample));
  const [added, setAdded] = useState(null);
  if (added)
    return (
      <>
        <PhoneHeader title="Added to the bill" back={null} centered />
        <ReviewDone {...added}>
          <DesignButton
            variant="ghost"
            icon="replay"
            onClick={() => {
              setDraft(startingDraft(sample));
              setAdded(null);
            }}
          >
            Review again
          </DesignButton>
        </ReviewDone>
      </>
    );
  return (
    <>
      <PhoneHeader
        eyebrow="ALMOST THERE"
        title="Check the receipt"
        caption="Tap a line to fix it. Tap the names to share it."
        back={<ScanIcon name="back" />}
      />
      <ItemsFirstReview
        draft={draft}
        onDraftChange={setDraft}
        onAdd={setAdded}
      />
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
          and the extras each fold into one row. When the scan isn’t sure, the
          bottom bar asks one question at a time.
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
      <section
        className={cn(styles.phone, styles.guided)}
        aria-label="Items first review preview"
      >
        <GuidedPhone key={`${sample}-${run}`} sample={sample} />
      </section>
    </figure>
  );
}
