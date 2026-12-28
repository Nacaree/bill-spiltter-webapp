import { describe, expect, test } from "vitest";
import {
  describeSettling,
  elsewhereText,
  recordedText,
} from "@/components/design-system/settle-ledger";
import { splitEqually } from "@/lib/money";

const people = ["ana", "bo", "chan"].map((id) => ({ id, display_name: id }));
const dinner = {
  id: "dinner",
  description: "Dinner",
  amount_minor: 3000,
  paid_by_participant_id: "ana",
  shares: splitEqually(3000, ["ana", "bo", "chan"]),
};
const pay = (from, to, amount) => ({
  id: `${from}-${to}`,
  from_participant_id: from,
  to_participant_id: to,
  amount_minor: amount,
});
const look = (currentId, settlements = [], expenses = [dinner]) =>
  describeSettling({ people, expenses, settlements, currentId });

describe("describeSettling", () => {
  test("shows each person only the payments they are part of", () => {
    expect(look("ana").mine.map((item) => item.otherId)).toEqual([
      "bo",
      "chan",
    ]);
    expect(look("bo").mine).toMatchObject([
      { otherId: "ana", sending: true, amountMinor: 1000 },
    ]);
  });

  test("someone square still hears what the others owe", () => {
    const view = look("bo", [pay("bo", "ana", 1000)]);
    expect(view.settled).toBe(true);
    expect(elsewhereText(view)).toBe("chan still owes ana $10.00.");
  });

  test("a bill with nothing on it is settled and has no scale", () => {
    const view = look("ana", [], []);
    expect(view).toMatchObject({ settled: true, scale: 0, startingMinor: 0 });
  });

  test("the scale stretches when a paid expense is taken off the bill", () => {
    const view = look("ana", [pay("bo", "ana", 1000)], []);
    expect(view.mine).toMatchObject([{ otherId: "bo", sending: true }]);
    expect(view).toMatchObject({ scale: 1000, startingMinor: 1000 });
  });

  test("previewing a payment leaves the bill alone", () => {
    const view = look("bo");
    const [transfer] = view.mine;
    const after = view.after(transfer, 400);
    expect(after.find((person) => person.id === "bo").netMinor).toBe(-600);
    expect(view.me.netMinor).toBe(-1000);
    expect(recordedText(transfer, 400)).toBe("$4.00 recorded. $6.00 left.");
  });

  test("everyone gets a colour, even past the last one", () => {
    const crowd = Array.from({ length: 12 }, (_, seat) => ({
      id: `p${seat}`,
      display_name: `P${seat}`,
    }));
    const { balances } = describeSettling({
      people: crowd,
      expenses: [],
      settlements: [],
      currentId: "p0",
    });
    expect(balances.every((person) => person.tone)).toBe(true);
    expect(balances[8].tone).toBe(balances[0].tone);
  });
});
