"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { calculateBalances, suggestTransfers } from "@/lib/balances";
import { cn } from "@/lib/cn";
import { formatMoney, moneyInputValue, parseMoneyToMinor } from "@/lib/money";
import { DesignButton, DesignField } from "./primitives";
import { nameOf, personById, seatOf, tables } from "./settle-tables";
import { House } from "./icons/animate-ui/house";
import { Wallet } from "./icons/animate-ui/wallet";
import { ReceiptText } from "./icons/receipt-text";
import styles from "./settle-concepts.module.css";

const CURRENCY = "USD";
export const money = (amountMinor) =>
  formatMoney(Math.abs(amountMinor), CURRENCY);

const ledger = ({ people, expenses }, settlements) =>
  calculateBalances({ participants: people, expenses, settlements });

function settleEverything(table) {
  return suggestTransfers(ledger(table, [])).map((transfer, index) => ({
    id: `settled-${index}`,
    from_participant_id: transfer.fromParticipantId,
    to_participant_id: transfer.toParticipantId,
    amount_minor: transfer.amountMinor,
    when: "30 Oct 2026",
  }));
}

/** Local ledger shared by every concept. Nothing is saved or sent. */
export function useSettleDemo({ currentId, startSettled = false, size }) {
  const table = tables[size];
  const [settlements, setSettlements] = useState(() =>
    startSettled ? settleEverything(table) : [],
  );
  const [notice, setNotice] = useState(null);
  const nextId = useRef(0);

  const starting = ledger(table, []);
  const balances = ledger(table, settlements);
  const me = balances.find((person) => person.id === currentId);
  const transfers = suggestTransfers(balances);
  const involvesMe = (from, to) => from === currentId || to === currentId;
  const mine = transfers
    .filter((item) => involvesMe(item.fromParticipantId, item.toParticipantId))
    .map((item) => {
      const sending = item.fromParticipantId === currentId;
      return {
        ...item,
        sending,
        otherId: sending ? item.toParticipantId : item.fromParticipantId,
      };
    })
    // Bill order, not largest first: a part payment must not reshuffle rows.
    .sort((a, b) => seatOf(a.otherId) - seatOf(b.otherId));
  const paid = settlements
    .filter((item) =>
      involvesMe(item.from_participant_id, item.to_participant_id),
    )
    .map((item) => ({
      ...item,
      otherId:
        item.from_participant_id === currentId
          ? item.to_participant_id
          : item.from_participant_id,
    }));
  const paidMinor = paid.reduce((sum, item) => sum + item.amount_minor, 0);
  // Everyone you pay or collect from, including those already done.
  const others = table.people
    .map((person) => person.id)
    .filter((id) => [...mine, ...paid].some((item) => item.otherId === id));

  return {
    currentId,
    balances,
    me,
    mine,
    paid,
    paidMinor,
    others,
    totalMinor: Math.abs(me.netMinor) + paidMinor,
    settled: mine.length === 0,
    // Sokha can be square while Mali still owes Nary.
    elsewhere: transfers.filter(
      (item) => !involvesMe(item.fromParticipantId, item.toParticipantId),
    ),
    settlements,
    // Before anyone paid: the largest balance, and all that was owed.
    scale: Math.max(...starting.map((person) => Math.abs(person.netMinor))),
    startingMinor: starting.reduce(
      (sum, person) => sum + Math.max(0, person.netMinor),
      0,
    ),
    /** What the balances would be after one more payment. */
    after: (transfer, amountMinor) =>
      ledger(table, [
        ...settlements,
        {
          from_participant_id: transfer.fromParticipantId,
          to_participant_id: transfer.toParticipantId,
          amount_minor: amountMinor,
        },
      ]),
    notice,
    record(transfer, amountMinor) {
      nextId.current += 1;
      const id = `payment-${nextId.current}`;
      const left = transfer.amountMinor - amountMinor;
      setSettlements((current) => [
        ...current,
        {
          id,
          from_participant_id: transfer.fromParticipantId,
          to_participant_id: transfer.toParticipantId,
          amount_minor: amountMinor,
          when: "Today",
          fresh: true,
        },
      ]);
      setNotice({
        id,
        text: `${money(amountMinor)} recorded.${left ? ` ${money(left)} left.` : ""}`,
      });
    },
    dismiss: () => setNotice(null),
    undo() {
      setSettlements((current) =>
        current.filter((item) => item.id !== notice.id),
      );
      setNotice(null);
    },
  };
}

export function useSampleQr() {
  const [image, setImage] = useState("");
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(
      "Bill Splitter settle preview. This is not a payment code.",
      { width: 352, margin: 1, color: { dark: "#30203e", light: "#ffffff" } },
    )
      .then((url) => {
        if (active) setImage(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return image;
}

export function Avatar({ id, size = "medium" }) {
  const person = personById(id);
  return (
    <span
      aria-hidden="true"
      className={cn(styles.avatar, styles[person.tone], styles[size])}
    >
      {person.initials}
    </span>
  );
}

export function Chevron() {
  return (
    <svg
      className={styles.chevron}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function PaymentQr({ image, large = false }) {
  return (
    <div className={cn(styles.qr, large && styles.qrLarge)}>
      {image ? (
        <Image
          unoptimized
          src={image}
          alt="Sample payment QR for Nary Chan"
          width={176}
          height={176}
        />
      ) : (
        <span className={styles.qrSpace} />
      )}
      <strong>NARY CHAN</strong>
      <span>ABA · USD · Sample QR</span>
    </div>
  );
}

/** Minor units, or null while the text is not an amount yet. */
export function readAmount(value) {
  try {
    return parseMoneyToMinor(value, CURRENCY, { allowZero: true });
  } catch {
    return null;
  }
}

export function amountProblem(amountMinor, limitMinor) {
  if (amountMinor === null) return "Enter an amount like 12.50.";
  if (amountMinor === 0) return "Enter an amount above $0.00.";
  if (amountMinor > limitMinor)
    return `That’s more than the ${money(limitMinor)} left.`;
  return "";
}

/** Amount and confirmation. `quiet` tucks the amount away until it is needed. */
export function RecordForm({ demo, transfer, quiet = false, onCancel }) {
  const id = useId();
  const [value, setValue] = useState(() =>
    moneyInputValue(transfer.amountMinor, CURRENCY),
  );
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(!quiet);
  const revealed = useRef(false);

  useEffect(() => {
    if (!editing || !revealed.current) return;
    document.getElementById(`${id}-amount`)?.focus({ preventScroll: true });
  }, [editing, id]);

  const amountMinor = readAmount(value);

  function submit(event) {
    event.preventDefault();
    const problem = amountProblem(amountMinor, transfer.amountMinor);
    setError(problem);
    if (problem) document.getElementById(`${id}-amount`)?.focus();
    else demo.record(transfer, amountMinor);
  }

  const label = amountMinor ? `${money(amountMinor)} ` : "";
  return (
    <form noValidate onSubmit={submit} className={styles.form}>
      {editing && (
        <DesignField
          id={`${id}-amount`}
          label="Amount (USD)"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          error={error}
          onChange={(event) => {
            setValue(event.target.value);
            setError("");
          }}
        />
      )}
      <DesignButton type="submit" icon="check" className={styles.full}>
        {transfer.sending ? `I’ve paid ${label}` : `Record ${label}received`}
      </DesignButton>
      {!editing && (
        <DesignButton
          variant="ghost"
          className={styles.full}
          onClick={() => {
            revealed.current = true;
            setEditing(true);
          }}
        >
          Different amount
        </DesignButton>
      )}
      {onCancel && (
        <DesignButton
          variant="ghost"
          className={styles.full}
          onClick={onCancel}
        >
          Cancel
        </DesignButton>
      )}
      <p className={styles.help}>
        {transfer.sending
          ? "Pay by bank app or cash first. This only updates the bill."
          : "Only record money that has already reached you."}
      </p>
    </form>
  );
}

function Fold({ title, value, media, children }) {
  return (
    <details className={styles.fold}>
      <summary>
        {media}
        <span>{title}</span>
        {value && <small>{value}</small>}
        <Chevron />
      </summary>
      <div className={styles.foldBody}>{children}</div>
    </details>
  );
}

function AddsUp({ demo }) {
  const { me } = demo;
  const owed = me.paidMinor > me.shareMinor;
  const rows = [
    ["You paid", me.paidMinor],
    ["Your share", me.shareMinor],
  ];
  if (!owed) rows.reverse();
  if (demo.paidMinor)
    rows.push([
      owed ? "Already received" : "Already sent",
      owed ? me.receivedMinor : me.sentMinor,
    ]);
  return (
    <Fold title="How this adds up">
      <ul className={styles.entries}>
        {me.entries.map((entry) => (
          <li key={entry.expenseId}>
            <span>
              {entry.description}
              {entry.paidMinor > 0 && (
                <small>You paid {money(entry.paidMinor)}</small>
              )}
            </span>
            <span>Your share {money(entry.shareMinor)}</span>
          </li>
        ))}
      </ul>
      <dl className={styles.sum}>
        {rows.map(([label, amount], index) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {index > 0 && "− "}
              {money(amount)}
            </dd>
          </div>
        ))}
        <div>
          <dt>
            {me.netMinor === 0
              ? "Left to settle"
              : owed
                ? "You’re owed"
                : "You owe"}
          </dt>
          <dd>{money(me.netMinor)}</dd>
        </div>
      </dl>
    </Fold>
  );
}

function GroupBalances({ demo }) {
  return (
    <Fold title="Everyone’s balance">
      <ul className={styles.rows}>
        {demo.balances.map((person) => (
          <li key={person.id}>
            <Avatar id={person.id} size="small" />
            <span>
              {person.display_name}
              {person.id === demo.currentId && " (you)"}
            </span>
            <strong className={cn(person.netMinor > 0 && styles.positive)}>
              {person.netMinor === 0
                ? "Settled"
                : `${person.netMinor > 0 ? "Gets" : "Owes"} ${money(person.netMinor)}`}
            </strong>
          </li>
        ))}
      </ul>
    </Fold>
  );
}

function History({ demo }) {
  if (!demo.settlements.length) return null;
  return (
    <Fold title="Payment history" value={String(demo.settlements.length)}>
      <ul className={styles.rows}>
        {demo.settlements.map((item) => (
          <li key={item.id}>
            <Avatar id={item.from_participant_id} size="small" />
            <span>
              {nameOf(item.from_participant_id)} paid{" "}
              {nameOf(item.to_participant_id)}
              <small>{item.when}</small>
            </span>
            <strong>{money(item.amount_minor)}</strong>
          </li>
        ))}
      </ul>
    </Fold>
  );
}

/** Supporting detail, kept identical so the concepts differ only up top. */
export function Details({ demo, qr }) {
  return (
    <div className={styles.folds}>
      <AddsUp demo={demo} />
      {personById(demo.currentId).is_creator && !demo.settled && (
        <Fold
          title="Your payment QR"
          media={
            qr ? (
              <Image
                unoptimized
                src={qr}
                alt=""
                width={28}
                height={28}
                className={styles.qrThumb}
              />
            ) : null
          }
        >
          <PaymentQr image={qr} />
        </Fold>
      )}
      <GroupBalances demo={demo} />
      <History demo={demo} />
    </div>
  );
}

/** Payments between other people that are still open, in a sentence. */
export function elsewhereText({ elsewhere }) {
  if (elsewhere.length > 2)
    return `${elsewhere.length} payments between the others are still open.`;
  return elsewhere
    .map(
      (item) =>
        `${nameOf(item.fromParticipantId)} still owes ${nameOf(item.toParticipantId)} ${money(item.amountMinor)}.`,
    )
    .join(" ");
}

export function Phone({ name, demo, night = false, children }) {
  const title = useRef(null);
  const notice = useRef(null);
  const noticeId = demo.notice?.id;
  const [held, setHeld] = useState(false);
  // The form that held focus is gone, so carry focus to its confirmation.
  useEffect(() => {
    if (noticeId) notice.current?.focus({ preventScroll: true });
  }, [noticeId]);

  // Undo steps aside after a while, but never while someone is on it.
  const dismiss = useEffectEvent(() => {
    if (notice.current?.contains(document.activeElement))
      title.current?.focus({ preventScroll: true });
    demo.dismiss();
  });
  useEffect(() => {
    if (!noticeId || held) return;
    const timer = setTimeout(() => dismiss(), 8000);
    return () => clearTimeout(timer);
  }, [noticeId, held]);

  return (
    <section
      className={styles.phone}
      data-night={night || undefined}
      aria-label={`${name} settle preview`}
    >
      <header className={styles.heading}>
        <p>Weekend dinner</p>
        <h4 ref={title} tabIndex={-1}>
          Settle up
        </h4>
      </header>
      <div className={styles.body}>{children}</div>
      {demo.notice && (
        <div
          ref={notice}
          tabIndex={-1}
          role="status"
          className={styles.notice}
          key={noticeId}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
        >
          <span>{demo.notice.text}</span>
          <button
            type="button"
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            onClick={() => {
              setHeld(false);
              demo.undo();
              title.current?.focus({ preventScroll: true });
            }}
          >
            Undo
          </button>
        </div>
      )}
      <div className={styles.navigation} aria-hidden="true">
        {[
          ["Overview", House],
          ["Expenses", ReceiptText],
          ["Settle", Wallet],
        ].map(([label, Icon]) => (
          <span key={label} data-selected={label === "Settle" || undefined}>
            <i>
              <Icon size={20} animate={false} />
            </i>
            {label}
          </span>
        ))}
      </div>
    </section>
  );
}
