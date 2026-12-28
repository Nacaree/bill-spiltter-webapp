import { splitEqually } from "@/lib/money";

export const examplePeople = [
  {
    id: "nary",
    display_name: "Nary",
    initials: "NA",
    tone: "purple",
    is_creator: true,
  },
  { id: "sokha", display_name: "Sokha", initials: "SO", tone: "peach" },
  { id: "mali", display_name: "Mali", initials: "MA", tone: "green" },
];

export const exampleExpenses = [
  {
    id: "dinner",
    description: "Dinner at Malis",
    amount_minor: 7200,
    paid_by_participant_id: "nary",
    category: "Meals & restaurants",
    date: "2026-10-29",
    split_method: "equal",
    shares: splitEqually(7200, ["nary", "sokha", "mali"]),
    receipt: true,
    notes: "Good food, better company.",
  },
  {
    id: "ride",
    description: "Tuk-tuk home",
    amount_minor: 1200,
    paid_by_participant_id: "sokha",
    category: "Transport & rides",
    date: "2026-10-29",
    split_method: "equal",
    shares: splitEqually(1200, ["nary", "sokha", "mali"]),
  },
  {
    id: "coffee",
    description: "Afternoon coffees",
    amount_minor: 1800,
    paid_by_participant_id: "nary",
    category: "Coffee & snacks",
    date: "2026-10-28",
    split_method: "equal",
    shares: splitEqually(1800, ["nary", "sokha"]),
  },
];

export const exampleActivity = [
  { actorId: "nary", message: "Added Dinner at Malis" },
  { actorId: "sokha", message: "Added Tuk-tuk home" },
  { actorId: "mali", message: "Joined the bill" },
];

// Seed once per prototype opening/reset; these are synthetic demonstration events.
export function createExampleActivity(now) {
  if (now === null)
    return exampleActivity.map((entry) => ({ ...entry, createdAt: null }));
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);
  const timestamps = [
    now - 5 * 60_000,
    now - 2 * 3_600_000,
    yesterday.getTime(),
  ];
  return exampleActivity.map((entry, index) => ({
    ...entry,
    createdAt: new Date(timestamps[index]).toISOString(),
  }));
}

// What a scan of the sample photo reads. The second one trips over a faint line
// and takes the 3 in $39.00 for an 8.
const receiptScan = {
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
    tax: "0.00",
    service: "0.00",
    discount: "0.00",
    total: "39.00",
  },
};
export const exampleScans = {
  clear: receiptScan,
  check: {
    ...receiptScan,
    extras: { ...receiptScan.extras, total: "89.00" },
    flagged: ["greens"],
  },
};
