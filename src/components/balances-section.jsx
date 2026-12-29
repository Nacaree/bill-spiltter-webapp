import { randomUUID } from "node:crypto";
import { OwnerQrSettings } from "@/components/owner-qr-settings";
import { LiveSettle } from "@/components/live-settle";
import {
  RemoveSettlementForm,
  SettlementForm,
} from "@/components/settlement-form";
import { formatMoney } from "@/lib/money";
import { paymentQrEligible } from "@/lib/payment-qr";
import { reportAppError } from "@/server/monitoring";
import { getPaymentMethod } from "@/server/payment-methods";
import { getBillLedger, PhaseThreeSetupError } from "@/server/settlements";

const initialsOf = (name) =>
  [...name.trim()].slice(0, 2).join("").toUpperCase();

export async function BalancesSection({ bill, participant, shareToken }) {
  let ledger;
  let method;
  try {
    [ledger, method] = await Promise.all([
      getBillLedger(shareToken),
      getPaymentMethod(bill.id),
    ]);
  } catch (error) {
    const setup = error instanceof PhaseThreeSetupError;
    if (!setup) reportAppError(error, "balances_load");
    return (
      <section
        id="balances"
        className="rounded-card mt-8 border border-amber-200 bg-amber-50 p-6"
      >
        <h2 className="text-foreground text-2xl font-bold">
          Balances & settle up
        </h2>
        <p role="alert" className="mt-3 text-sm text-amber-950">
          {setup
            ? "Balances and payments are not configured on this server yet."
            : "We couldn’t load balances. Refresh the page before recording a payment."}
        </p>
      </section>
    );
  }
  const names = new Map(ledger.participants.map((p) => [p.id, p.display_name]));
  const formBill = {
    participants: ledger.participants,
    currency: bill.currency,
    currentParticipantId: participant?.id,
    shareToken,
  };
  const manualId = randomUUID();
  // Someone who left with nothing on the bill has no place at the table.
  const seated = ledger.balances.filter(
    (person) =>
      !person.deactivated_at ||
      person.entries.length ||
      person.sentMinor ||
      person.receivedMinor,
  );
  const seatName = (person) =>
    `${person.display_name}${person.deactivated_at ? " (inactive)" : ""}`;
  return (
    <section id="balances" className="mt-8">
      <LiveSettle
        ledger={{
          // Only what the browser needs to redo the sums.
          people: seated.map((person) => ({
            id: person.id,
            display_name: seatName(person),
            initials: initialsOf(person.display_name),
            is_creator: person.is_creator,
          })),
          expenses: ledger.expenses.map((expense) => ({
            id: expense.id,
            description: expense.description,
            amount_minor: expense.amount_minor,
            paid_by_participant_id: expense.paid_by_participant_id,
            shares: expense.shares,
          })),
          settlements: ledger.settlements.map((payment) => ({
            id: payment.id,
            from_participant_id: payment.from_participant_id,
            to_participant_id: payment.to_participant_id,
            amount_minor: payment.amount_minor,
            updated_at: payment.updated_at,
          })),
        }}
        currency={bill.currency}
        currentId={participant?.id}
        shareToken={shareToken}
        qrTransfers={ledger.transfers.filter((transfer) =>
          paymentQrEligible(method, { ...transfer, currency: bill.currency }),
        )}
        hasOwnerQr={Boolean(method)}
      />
      <div className="app-panel mt-4">
        {ledger.transfers.length ? (
          <>
            <h3 className="text-foreground text-lg font-bold">
              Suggested payments
            </h3>
            <p className="text-muted mt-1 text-sm">
              These leave everyone even. Pay outside the app, then record it.
            </p>
            <ul className="divide-line mt-4 divide-y">
              {ledger.transfers.map((transfer) => (
                <li
                  key={`${transfer.fromParticipantId}-${transfer.toParticipantId}`}
                  className="text-foreground flex justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <span className="min-w-0 break-words">
                    {names.get(transfer.fromParticipantId)} →{" "}
                    {names.get(transfer.toParticipantId)}
                  </span>
                  <span className="font-semibold whitespace-nowrap">
                    {formatMoney(transfer.amountMinor, bill.currency)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <details className="border-line mt-6 border-t pt-5 first:mt-0 first:border-t-0 first:pt-0">
          <summary className="text-brand cursor-pointer font-semibold">
            How each balance adds up
          </summary>
          <p className="text-muted mt-3 text-sm leading-6">
            Includes all confirmed expenses and recorded payments. Expense
            filters do not change these balances.
          </p>
          <ul className="divide-line mt-4 divide-y">
            {seated.map((person) => (
              <li key={person.id} className="py-4 text-sm first:pt-0 last:pb-0">
                <h3 className="text-foreground font-semibold break-words">
                  {seatName(person)}:{" "}
                  {person.netMinor === 0
                    ? "settled"
                    : `${person.netMinor < 0 ? "owes" : "is owed"} ${formatMoney(Math.abs(person.netMinor), bill.currency)}`}
                </h3>
                <dl className="text-muted mt-3 grid grid-cols-2 gap-2 [&_dd]:text-right [&_dd]:break-all">
                  <dt>Paid for expenses</dt>
                  <dd>{formatMoney(person.paidMinor, bill.currency)}</dd>
                  <dt>Assigned shares</dt>
                  <dd>−{formatMoney(person.shareMinor, bill.currency)}</dd>
                  <dt>Payments sent</dt>
                  <dd>+{formatMoney(person.sentMinor, bill.currency)}</dd>
                  <dt>Payments received</dt>
                  <dd>−{formatMoney(person.receivedMinor, bill.currency)}</dd>
                </dl>
                {person.entries.length ? (
                  <ul className="border-line mt-3 space-y-3 border-t pt-3">
                    {person.entries.map((entry) => (
                      <li key={entry.expenseId}>
                        <p className="text-foreground font-medium break-words">
                          {entry.description}
                        </p>
                        <p className="text-muted mt-1 text-xs">
                          Paid {formatMoney(entry.paidMinor, bill.currency)} ·
                          Share {formatMoney(entry.shareMinor, bill.currency)}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted mt-3">No expense contributions.</p>
                )}
              </li>
            ))}
          </ul>
        </details>
        {participant && ledger.participants.length > 1 ? (
          <details className="border-line mt-6 border-t pt-5">
            <summary className="text-brand cursor-pointer font-semibold">
              Record another payment
            </summary>
            <p className="text-muted mt-3 text-sm">
              For payments between other people, an earlier date or a note.
              Partial payments are fine.
            </p>
            <div className="mt-4">
              <SettlementForm
                key={manualId}
                bill={formBill}
                settlementId={manualId}
              />
            </div>
          </details>
        ) : !participant ? (
          <p className="text-muted mt-5 text-sm">
            Join this bill to record or correct payments.
          </p>
        ) : null}
        <h3 className="text-foreground mt-7 text-lg font-bold">
          Payment history
        </h3>
        {ledger.settlements.length ? (
          <ul className="divide-line mt-4 divide-y">
            {ledger.settlements.map((payment) => (
              <li key={payment.id} className="py-4 first:pt-0">
                <p
                  id={`payment-${payment.id}`}
                  className="text-foreground font-semibold break-words"
                >
                  {names.get(payment.from_participant_id)} paid{" "}
                  {names.get(payment.to_participant_id)}{" "}
                  {formatMoney(payment.amount_minor, bill.currency)}
                </p>
                <p className="text-muted mt-1 text-xs">
                  {payment.settled_at.slice(0, 10)} · Recorded by{" "}
                  {names.get(payment.created_by_participant_id)}
                </p>
                {payment.notes ? (
                  <p className="text-muted mt-2 text-sm break-words whitespace-pre-wrap">
                    {payment.notes}
                  </p>
                ) : null}
                {participant ? (
                  <details className="mt-3">
                    <summary
                      aria-describedby={`payment-${payment.id}`}
                      className="text-brand cursor-pointer text-sm font-semibold"
                    >
                      Correct payment record
                    </summary>
                    <div className="mt-4">
                      <SettlementForm
                        key={payment.updated_at}
                        bill={formBill}
                        settlement={payment}
                      />
                      <RemoveSettlementForm
                        settlement={payment}
                        shareToken={shareToken}
                      />
                    </div>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted mt-3 text-sm">No payments recorded yet.</p>
        )}
        {participant?.is_creator ? (
          <OwnerQrSettings
            key={method?.updated_at ?? "none"}
            method={method}
            currency={bill.currency}
            shareToken={shareToken}
          />
        ) : null}
      </div>
    </section>
  );
}
