"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createSettlementAction,
  openOwnerQrAction,
  removeSettlementAction,
} from "@/app/settlement-actions";
import { AtelierOrbit } from "@/components/design-system/atelier-orbit";
import { AtelierSettle } from "@/components/design-system/atelier-settle";
import {
  describeSettling,
  recordedText,
} from "@/components/design-system/settle-ledger";
import { UndoNotice } from "@/components/design-system/undo-notice";
import { localDate } from "@/lib/local-date";
import { formatMoney, moneyInputValue } from "@/lib/money";
import { OWNER_QR_SETTINGS_ID } from "./owner-qr-settings";
import styles from "./live-settle.module.css";

const offline =
  "We couldn’t reach the bill. Check your connection and try again.";
const uncertain =
  "The connection dropped, so this may not be saved. Try again: the same payment is never recorded twice.";

function formOf(fields) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return form;
}

/** Runs a server action, and says in a sentence what went wrong, if anything. */
async function attempt(action, fields) {
  try {
    const result = await action({}, formOf(fields));
    return { ...result, problem: Object.values(result.errors ?? {})[0] };
  } catch {
    return { lost: true, problem: offline };
  }
}

/** The owner’s QR, which the server hands out for a minute at a time. */
function usePayeeQr({ shareToken, currency, transfers }) {
  const [state, setState] = useState({});
  const request = useRef(0);
  const { qr } = state;
  useEffect(() => {
    if (!qr) return;
    const timer = setTimeout(
      () =>
        setState({
          name: qr.recipientLabel,
          problem: "That QR has timed out. Put it away, then open it again.",
        }),
      Math.max(0, qr.expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [qr]);

  return {
    canShow: (transfer) =>
      transfers.some(
        (item) =>
          item.fromParticipantId === transfer.fromParticipantId &&
          item.toParticipantId === transfer.toParticipantId &&
          item.amountMinor === transfer.amountMinor,
      ),
    async open({ fromParticipantId, toParticipantId, amountMinor }) {
      const turn = ++request.current;
      setState({});
      const result = await attempt(openOwnerQrAction, {
        shareToken,
        fromParticipantId,
        toParticipantId,
        amountMinor,
      });
      // Someone may have put it away and opened another one by now.
      if (turn !== request.current) return;
      setState(
        result.qr ? { qr: result.qr } : { problem: result.problem ?? offline },
      );
    },
    image: qr?.imageUrl,
    downloadUrl: qr?.downloadUrl,
    name: qr?.recipientLabel ?? state.name ?? "Payment QR",
    note: qr && `Send ${formatMoney(qr.amountMinor, qr.currency)}`,
    problem: state.problem,
    help: `Check the name, ${currency} and the amount in your bank app before you send. Showing this does not record a payment.`,
  };
}

/**
 * Atelier Orbit on a real bill. `ledger` is the server’s word on who paid what;
 * a payment made here joins it straight away, and the server’s copy takes over
 * as soon as the page has caught up.
 */
export function LiveSettle({
  ledger,
  currency,
  currentId,
  shareToken,
  qrTransfers,
  hasOwnerQr,
}) {
  const router = useRouter();
  const heading = useRef(null);
  // A payment that failed, or whose reply was lost, so it may be on the bill.
  const [unsure, setUnsure] = useState(null);
  const [run, setRun] = useState(0);
  const [added, setAdded] = useState([]);
  const [removed, setRemoved] = useState([]);
  const [notice, setNotice] = useState(null);
  const [undoProblem, setUndoProblem] = useState("");
  const payeeQr = usePayeeQr({ shareToken, currency, transfers: qrTransfers });

  const known = new Set(ledger.settlements.map((item) => item.id));
  if (unsure && known.has(unsure.id)) {
    // It did arrive. Say so, and start the form afresh.
    setUnsure(null);
    setNotice({ id: unsure.id, text: unsure.text });
    setRun(run + 1);
  }
  const settlements = [
    ...added.filter((item) => !known.has(item.id)),
    ...ledger.settlements,
  ].filter((item) => !removed.includes(item.id));
  const { people } = ledger;
  const settling = describeSettling({
    ...ledger,
    settlements,
    currentId,
    currency,
  });
  // Undo needs the server’s copy of the payment, so it waits for that.
  const saved = ledger.settlements.find((item) => item.id === notice?.id);

  async function record(transfer, amountMinor) {
    const payment = {
      from_participant_id: transfer.fromParticipantId,
      to_participant_id: transfer.toParticipantId,
      amount_minor: amountMinor,
    };
    const settledDate = localDate();
    const key = [...Object.values(payment), settledDate].join();
    // Trying the same payment again must never put it on the bill twice.
    const id = unsure?.key === key ? unsure.id : crypto.randomUUID();
    const text = recordedText(transfer, amountMinor, currency);
    setUndoProblem("");
    const result = await attempt(createSettlementAction, {
      shareToken,
      settlementId: id,
      fromParticipantId: transfer.fromParticipantId,
      toParticipantId: transfer.toParticipantId,
      amount: moneyInputValue(amountMinor, currency),
      settledDate,
      notes: "",
      // The button says “I’ve paid”, which is the confirmation.
      confirmed: "yes",
    });
    // Refreshing without a connection would throw the whole page away.
    if (!result.lost) router.refresh();
    if (!result.success) {
      setUnsure({ key, id, text });
      return result.lost ? uncertain : (result.problem ?? offline);
    }
    setUnsure(null);
    setAdded((current) => [...current, { id, ...payment }]);
    setNotice({ id, text });
  }

  async function undo() {
    const { id, updated_at: expectedUpdatedAt } = saved;
    setNotice(null);
    setRemoved((current) => [...current, id]);
    const result = await attempt(removeSettlementAction, {
      shareToken,
      settlementId: id,
      expectedUpdatedAt,
    });
    if (!result.success) {
      setRemoved((current) => current.filter((item) => item !== id));
      setUndoProblem(
        `The payment is still on the bill. ${result.problem ?? offline}`,
      );
    }
    if (!result.lost) router.refresh();
  }

  function manageQr() {
    const settings = document.getElementById(OWNER_QR_SETTINGS_ID);
    settings.open = true;
    settings.querySelector("summary").focus({ preventScroll: true });
    settings.scrollIntoView({ block: "center" });
  }

  const start =
    ledger.expenses.length || settlements.length
      ? undefined
      : {
          title:
            people.length > 1 ? "Nothing to settle yet." : "Just you so far.",
          text:
            people.length > 1
              ? "Add the first expense, and this shows who owes who."
              : "Share the bill with the people you’re splitting it with.",
        };

  return (
    <div className={styles.room}>
      <h2 ref={heading} tabIndex={-1} className={styles.heading}>
        Settle up
      </h2>
      <AtelierSettle
        // A new seat, or a new pair of eyes, starts the screen afresh.
        key={[run, currentId, ...people.map((person) => person.id)].join()}
        demo={{ ...settling, record }}
        payeeQr={payeeQr}
        hasOwnerQr={hasOwnerQr}
        onManageQr={manageQr}
        start={start}
        Sculpture={AtelierOrbit}
        hint="Slide, or pull them to the ring."
        showPayments={false}
        headingLevel="h3"
      />
      {undoProblem && (
        <p role="alert" className={styles.problem}>
          {undoProblem}
        </p>
      )}
      {notice && saved && (
        <UndoNotice
          key={notice.id}
          className={styles.notice}
          onUndo={undo}
          onDismiss={() => setNotice(null)}
          returnFocusRef={heading}
        >
          <span aria-hidden="true">✓</span>
          {notice.text}
        </UndoNotice>
      )}
    </div>
  );
}
