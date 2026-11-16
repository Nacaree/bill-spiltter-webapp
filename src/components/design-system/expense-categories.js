import { Coffee } from "./icons/animate-ui/coffee";
import { ShoppingBag } from "./icons/animate-ui/shopping-bag";
import { Tag } from "./icons/animate-ui/tag";
import { getTransportIconName } from "@/lib/expense-transport";
import {
  Utensils,
  Car,
  TukTuk,
  Motorbike,
  Wine,
  BedDouble,
  Ticket,
} from "./icons/expense-categories";

export const expenseCategories = [
  {
    id: "drinks",
    label: "Drinks & bars",
    icon: "wine",
    Icon: Wine,
    food: true,
  },
  {
    id: "meals",
    label: "Meals & restaurants",
    icon: "utensils",
    Icon: Utensils,
    food: true,
  },
  {
    id: "coffee",
    label: "Coffee & snacks",
    icon: "coffee",
    Icon: Coffee,
    food: true,
  },
  {
    id: "entertainment",
    label: "Clubs & events",
    icon: "ticket",
    Icon: Ticket,
  },
  { id: "transport", label: "Transport & rides", icon: "car", Icon: Car },
  {
    id: "accommodation",
    label: "Accommodation",
    icon: "bed-double",
    Icon: BedDouble,
  },
  {
    id: "party",
    label: "Party supplies",
    icon: "shopping-bag",
    Icon: ShoppingBag,
  },
  { id: "other", label: "Other", icon: "tag", Icon: Tag },
];

// Resolve previous labels without rewriting saved prototype expenses. Retired
// categories without a matching new group use the existing Other fallback.
const legacyCategories = {
  "Food & drinks": "meals",
  Transport: "transport",
  "Transport & taxis": "transport",
  fuel: "transport",
  Fuel: "transport",
  travel: "transport",
  "Flights & travel": "transport",
  "Drinks & nightlife": "drinks",
  "Hotels & accommodation": "accommodation",
  "Activities & entertainment": "entertainment",
};

export function getExpenseCategory(value, name = "") {
  const category = legacyCategories[value] ?? value;
  const resolved =
    expenseCategories.find(
      ({ id, label }) => id === category || label === category,
    ) ?? expenseCategories[expenseCategories.length - 1];
  if (resolved.id !== "transport") return resolved;
  const icon = getTransportIconName(name);
  const transport = {
    car: { Icon: Car, transportLabel: "Car / taxi" },
    "tuk-tuk": { Icon: TukTuk, transportLabel: "Tuk-tuk" },
    motorbike: { Icon: Motorbike, transportLabel: "Motorbike" },
  }[icon];
  return { ...resolved, ...transport, icon };
}
