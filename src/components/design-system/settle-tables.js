import { exampleExpenses, examplePeople } from "@/app/screen2/example-ledger";
import { splitEqually } from "@/lib/money";

/* Sample bills for bigger tables. The three-person one is Screen 2’s own. */
const guests = [
  ...examplePeople,
  { id: "dara", display_name: "Dara", initials: "DA", tone: "sky" },
  { id: "bopha", display_name: "Bopha", initials: "BO", tone: "rose" },
  { id: "vanna", display_name: "Vanna", initials: "VA", tone: "gold" },
  { id: "rithy", display_name: "Rithy", initials: "RI", tone: "teal" },
  { id: "kosal", display_name: "Kosal", initials: "KO", tone: "coral" },
];

const equal = (id, description, amountMinor, paidBy, people) => ({
  id,
  description,
  amount_minor: amountMinor,
  paid_by_participant_id: paidBy,
  split_method: "equal",
  shares: splitEqually(
    amountMinor,
    people.map((person) => person.id),
  ),
});

function table(size) {
  const people = guests.slice(0, size);
  if (size === examplePeople.length)
    return { people, expenses: exampleExpenses };
  return {
    people,
    // Two people paid for the big things, so not every debt points one way.
    expenses: [
      equal("dinner", "Dinner at Malis", 2400 * size, "nary", people),
      equal("ride", "Tuk-tuk home", 1200, "sokha", people),
      equal("coffee", "Afternoon coffees", 1800, "nary", people.slice(0, 2)),
      equal("boat", "Boat trip", 1500 * size, "dara", people),
    ],
  };
}

export const tableSizes = [3, 5, 8];
export const tables = Object.fromEntries(
  tableSizes.map((size) => [size, table(size)]),
);

export const personById = (id) => guests.find((person) => person.id === id);
export const nameOf = (id) => personById(id).display_name;
export const seatOf = (id) => guests.findIndex((person) => person.id === id);
