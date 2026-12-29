import { calculateBalances, suggestTransfers } from "@/lib/balances";
import { formatMoney, parseMoneyToMinor } from "@/lib/money";

export const money = (amountMinor, currency = "USD") =>
  formatMoney(Math.abs(amountMinor), currency);

/** The smallest move worth making by hand: a dollar, or a thousand riel. */
export const stepIn = (currency) => (currency === "KHR" ? 1000 : 100);

/** Minor units, or null while the text is not an amount yet. */
export function readAmount(value, currency = "USD") {
  try {
    return parseMoneyToMinor(value, currency, { allowZero: true });
  } catch {
    return null;
  }
}

export function amountProblem(amountMinor, limitMinor, currency = "USD") {
  if (amountMinor === null)
    return `Enter an amount like ${currency === "KHR" ? "20000" : "12.50"}.`;
  if (amountMinor === 0) return `Enter an amount above ${money(0, currency)}.`;
  if (amountMinor > limitMinor)
    return `That’s more than the ${money(limitMinor, currency)} left.`;
  return "";
}

// Seats keep their colour, so nobody has to be given one.
const tones = [
  "purple",
  "peach",
  "green",
  "sky",
  "rose",
  "gold",
  "teal",
  "coral",
];

const owedIn = (balances) =>
  balances.reduce((sum, person) => sum + Math.max(0, person.netMinor), 0);
const largestIn = (balances) =>
  Math.max(...balances.map((person) => Math.abs(person.netMinor)));

/**
 * Everything a Settle screen needs to know, as one person sees the bill.
 * Someone who has not joined has no `currentId`, so nothing is theirs to pay.
 */
export function describeSettling({
  people,
  expenses,
  settlements,
  currentId,
  currency = "USD",
}) {
  const participants = people.map((person, seat) => ({
    ...person,
    tone: tones[seat % tones.length],
  }));
  const ledger = (payments) =>
    calculateBalances({ participants, expenses, settlements: payments });
  const seatOf = (id) => people.findIndex((person) => person.id === id);
  const involvesMe = (from, to) => from === currentId || to === currentId;

  const starting = ledger([]);
  const balances = ledger(settlements);
  const transfers = suggestTransfers(balances);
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

  return {
    currentId,
    currency,
    balances,
    me: balances.find((person) => person.id === currentId),
    mine,
    settled: mine.length === 0,
    // Sokha can be square while Mali still owes Nary.
    elsewhere: transfers.filter(
      (item) => !involvesMe(item.fromParticipantId, item.toParticipantId),
    ),
    settlements,
    // Before anyone paid: the largest balance, and all that was owed. Removing
    // an expense after it was paid for can leave more than that.
    scale: Math.max(largestIn(starting), largestIn(balances)),
    startingMinor: Math.max(owedIn(starting), owedIn(balances)),
    /** What the balances would be after one more payment. */
    after: (transfer, amountMinor) =>
      ledger([
        ...settlements,
        {
          from_participant_id: transfer.fromParticipantId,
          to_participant_id: transfer.toParticipantId,
          amount_minor: amountMinor,
        },
      ]),
  };
}

export const nameIn = (balances, id) =>
  balances.find((person) => person.id === id).display_name;

/** Payments between other people that are still open, in a sentence. */
export function elsewhereText({ balances, elsewhere, currency }) {
  if (elsewhere.length > 2)
    return `${elsewhere.length} payments between the others are still open.`;
  return elsewhere
    .map(
      (item) =>
        `${nameIn(balances, item.fromParticipantId)} still owes ${nameIn(balances, item.toParticipantId)} ${money(item.amountMinor, currency)}.`,
    )
    .join(" ");
}

/** What the notice says once a payment is on the bill. */
export function recordedText(transfer, amountMinor, currency) {
  const left = transfer.amountMinor - amountMinor;
  return `${money(amountMinor, currency)} recorded.${left ? ` ${money(left, currency)} left.` : ""}`;
}
