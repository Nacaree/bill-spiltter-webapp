import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GuidedReview } from "@/components/design-system/receipt-review-guided";

// Vitest imports an image as a plain path, without the size Next adds.
vi.mock("next/image", () => ({ default: () => null }));
// jsdom can't run the custom element behind the animated digits.
vi.mock("@/components/ui/animated-money", () => ({
  AnimatedMoney: ({ amountMinor }) => amountMinor / 100,
}));

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  delete Element.prototype.scrollIntoView;
});

const button = (name) => screen.getByRole("button", { name });
const sheetClosed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
function openCheckSample() {
  render(<GuidedReview />);
  fireEvent.click(button("Needs a check"));
}

it("assigns one item to one person and returns focus", async () => {
  render(<GuidedReview />);
  fireEvent.click(button(/^Fish amok shared by: Everyone/));
  fireEvent.click(button("Only Nary"));
  fireEvent.click(button("Done"));
  await sheetClosed();
  await waitFor(() =>
    expect(button(/^Fish amok shared by: Only Nary/)).toHaveFocus(),
  );
  expect(button(/^Iced tea shared by: Everyone/)).toBeVisible();
});

it("applies people to several items only when confirmed", async () => {
  render(<GuidedReview />);
  const pickTwo = () => {
    fireEvent.click(button("Select items"));
    fireEvent.click(screen.getByRole("checkbox", { name: /Fish amok/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Iced tea/ }));
    fireEvent.click(button("Choose people"));
  };
  pickTwo();
  expect(button("Choose at least one person")).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Sokha" }));
  fireEvent.click(button("Close without changes"));
  await sheetClosed();
  fireEvent.click(button("Cancel selection"));
  expect(button(/^Fish amok shared by: Everyone/)).toBeVisible();

  pickTwo();
  fireEvent.click(screen.getByRole("checkbox", { name: "Sokha" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Mali" }));
  fireEvent.click(button("Apply to 2 items"));
  await sheetClosed();
  expect(button(/^Fish amok shared by: Sokha & Mali/)).toBeVisible();
  expect(button(/^Iced tea shared by: Sokha & Mali/)).toBeVisible();
  expect(button(/^Morning glory shared by: Everyone/)).toBeVisible();
});

it("opens the people sheet from the unassigned warning", async () => {
  render(<GuidedReview />);
  fireEvent.click(button(/^Fish amok shared by/));
  fireEvent.click(screen.getByRole("checkbox", { name: "Everyone" }));
  fireEvent.click(button("Close"));
  await sheetClosed();
  expect(button("Add expense")).toBeDisabled();
  fireEvent.click(button(/1 item still needs someone/));
  expect(screen.getByRole("dialog")).toHaveAccessibleDescription("Fish amok");
});

it("makes a mismatched total a choice, and Fix items opens the flagged line", async () => {
  openCheckSample();
  fireEvent.click(button("Add expense"));
  const dialog = screen.getByRole("dialog", {
    name: "The receipt says $5.00 more",
  });
  expect(within(dialog).getByText("$44.90")).toBeVisible();
  expect(within(dialog).getByText("$49.90")).toBeVisible();
  fireEvent.click(button("Fix items"));
  const editor = await screen.findByRole("group", {
    name: "Edit Morning glory",
  });
  // The editor itself is focused, not a field that would raise the keyboard.
  await waitFor(() => expect(editor).toHaveFocus());
  expect(screen.queryByText("Added to the bill.")).toBeNull();
});

it("adds a mismatched receipt only after choosing to share the difference", async () => {
  openCheckSample();
  fireEvent.click(button("Add expense"));
  fireEvent.click(button("Share the $5.00 anyway"));
  expect(await screen.findByText("Added to the bill.")).toBeVisible();
});

it("leads from a warning to the charges, then to the unclear line", async () => {
  openCheckSample();
  const charges = button(/^Tax, service & discount/);
  fireEvent.click(charges);
  expect(charges).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(button(/The printed total is \$5.00 more/));
  await waitFor(() => expect(charges).toHaveFocus());
  expect(charges).toHaveAttribute("aria-expanded", "true");
  fireEvent.change(screen.getByLabelText("Printed total"), {
    target: { value: "44.90" },
  });
  fireEvent.click(button(/1 line was hard to read/));
  expect(
    screen.getByRole("group", { name: "Edit Morning glory" }),
  ).toBeVisible();
  fireEvent.click(button("Done"));
  expect(screen.getByText("Everything matches the receipt.")).toBeVisible();
});

it("starts typing straight away only for a new item", () => {
  render(<GuidedReview />);
  fireEvent.click(button("+ Add a line"));
  expect(screen.getByLabelText("Item")).toHaveFocus();
});

it("puts a removed item back where it was", async () => {
  render(<GuidedReview />);
  const names = () =>
    screen
      .getAllByRole("button", { name: /shared by: / })
      .map((node) => node.getAttribute("aria-label").split(" shared")[0]);
  const before = names();
  fireEvent.click(button(/^Edit Morning glory/));
  fireEvent.click(button("Remove item"));
  expect(names()).toEqual(["Fish amok", "Iced tea"]);
  fireEvent.click(button("Undo"));
  expect(names()).toEqual(before);
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  await waitFor(() => expect(button(/^Edit Morning glory/)).toHaveFocus());
});

it("lets the undo message expire, and skips it for a blank new line", () => {
  vi.useFakeTimers();
  try {
    render(<GuidedReview />);
    fireEvent.click(button("+ Add a line"));
    fireEvent.click(button("Remove item"));
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    fireEvent.click(button(/^Edit Iced tea/));
    fireEvent.click(button("Remove item"));
    expect(button("Undo")).toBeVisible();
    act(() => vi.advanceTimersByTime(8000));
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it("clears a flagged line without opening it", () => {
  openCheckSample();
  fireEvent.click(button("Morning glory looks right"));
  expect(screen.queryByRole("group", { name: /^Edit/ })).toBeNull();
  expect(screen.queryByRole("button", { name: /looks right/ })).toBeNull();
});

it.each(["Clear scan", "Needs a check"])(
  "breaks a share into amounts that add up (%s)",
  async (sample) => {
    render(<GuidedReview />);
    fireEvent.click(button(sample));
    fireEvent.click(button(/^Fish amok shared by/));
    fireEvent.click(button("Only Nary"));
    fireEvent.click(button("Done"));
    await sheetClosed();
    let everyone = 0;
    for (const name of ["Nary", "Sokha", "Mali"]) {
      const row = button(new RegExp(`^${name}, .*How this adds up`));
      const cents = (text) => Math.round(Number(text.replace("$", "")) * 100);
      const share = cents(
        row.getAttribute("aria-label").match(/\$\d+\.\d\d/)[0],
      );
      fireEvent.click(row);
      const parts = within(row.closest("li"))
        .getAllByRole("definition")
        .map((node) => cents(node.textContent));
      expect(parts.reduce((sum, value) => sum + value, 0)).toBe(share);
      everyone += share;
    }
    expect(everyone).toBe(sample === "Clear scan" ? 4490 : 4990);
  },
);
