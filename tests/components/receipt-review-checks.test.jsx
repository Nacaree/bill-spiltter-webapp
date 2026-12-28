import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GuidedReview } from "@/components/design-system/receipt-review-guided";

// Vitest imports an image as a plain path, without the size Next adds.
vi.mock("next/image", () => ({
  default: ({ alt }) => <span role="img" aria-label={alt} />,
}));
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

describe("things to check", () => {
  const button = (name) => screen.getByRole("button", { name });
  const status = () => screen.getByRole("status");
  const photo = { name: "Morning glory on the receipt photo" };
  const total = "Does the receipt say $49.90?";
  const share = "Yes, share the extra $5.00";
  function openChecks() {
    render(<GuidedReview />);
    fireEvent.click(button("Needs a check"));
    fireEvent.click(button("2 things to check"));
  }
  // A second tap is ignored for half a second.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 550));
  async function confirmLine() {
    fireEvent.click(button("Yes, looks right"));
    await settle();
  }

  it("asks nothing about a clear scan", () => {
    render(<GuidedReview />);
    expect(screen.queryByRole("button", { name: /to check$/ })).toBeNull();
    expect(status()).toHaveTextContent("Everything matches the receipt.");
  });

  it("shows the unclear line's photo, then asks about the total", async () => {
    openChecks();
    expect(screen.getByRole("img", photo)).toBeVisible();
    expect(screen.queryByText(total)).toBeNull();
    await confirmLine();
    expect(await screen.findByText(total)).toBeVisible();
    expect(screen.queryByRole("group", { name: /^Edit/ })).toBeNull();
    await waitFor(() => expect(screen.queryByRole("img", photo)).toBeNull());
  });

  it("corrects a misread total", async () => {
    openChecks();
    await confirmLine();
    fireEvent.click(button("No, it’s $44.90"));
    expect(status()).toHaveTextContent("Everything matches the receipt.");
    await waitFor(() => expect(button("Add expense")).toHaveFocus());
    fireEvent.click(button("Add expense"));
    expect(screen.getByText("Added to the bill")).toBeVisible();
    expect(screen.getByText("Paid · gets back $29.92")).toBeVisible();
  });

  it("keeps the printed total and shares the extra", async () => {
    openChecks();
    await confirmLine();
    fireEvent.click(button(share));
    expect(status()).toHaveTextContent("All checked.");
    fireEvent.click(button("Add expense"));
    // Nary paid $49.90 and keeps a $16.65 share.
    expect(screen.getByText("Paid · gets back $33.25")).toBeVisible();
    expect(screen.getAllByText("Owes Nary")).toHaveLength(2);
  });

  it("opens the checks instead of adding an unanswered total", async () => {
    render(<GuidedReview />);
    fireEvent.click(button("Needs a check"));
    fireEvent.click(button("Add expense"));
    expect(screen.queryByText("Added to the bill")).toBeNull();
    const bar = button("2 things to check");
    expect(bar).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(bar).toHaveFocus());
  });

  it("doesn't let a double tap answer the next question too", async () => {
    openChecks();
    fireEvent.click(button("Yes, looks right"));
    const next = await screen.findByRole("button", { name: share });
    fireEvent.click(next);
    expect(status()).toHaveTextContent("1 thing to check.");
    await settle();
    fireEvent.click(next);
    expect(status()).toHaveTextContent("All checked.");
  });

  it("opens the unclear line to change it", async () => {
    openChecks();
    fireEvent.click(button("Change it"));
    const editor = await screen.findByRole("group", {
      name: "Edit Morning glory",
    });
    // The editor itself is focused, not a field that would raise the keyboard.
    await waitFor(() => expect(editor).toHaveFocus());
    expect(button("2 things to check")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    fireEvent.click(button("Done"));
    expect(status()).toHaveTextContent("1 thing to check.");
  });

  it("opens the charges to edit the amounts", async () => {
    openChecks();
    await confirmLine();
    fireEvent.click(button("Edit amounts"));
    const charges = button(/^Tax, service & discount/);
    expect(charges).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(charges).toHaveFocus());
    fireEvent.change(screen.getByLabelText("Printed total"), {
      target: { value: "44.90" },
    });
    expect(status()).toHaveTextContent("Everything matches the receipt.");
  });

  it("asks again when the amounts change after keeping the total", async () => {
    openChecks();
    await confirmLine();
    fireEvent.click(button(share));
    fireEvent.click(button(/^Tax, service & discount/));
    fireEvent.change(screen.getByLabelText("Tax"), {
      target: { value: "4.90" },
    });
    fireEvent.click(button("1 thing to check"));
    expect(button("Yes, share the extra $4.00")).toBeVisible();
  });

  it("asks about a subtotal the items don't add up to", () => {
    render(<GuidedReview />);
    fireEvent.click(button(/^Tax, service & discount/));
    fireEvent.change(screen.getByLabelText("Subtotal"), {
      target: { value: "40.00" },
    });
    fireEvent.click(button("Add expense"));
    expect(screen.queryByText("Added to the bill")).toBeNull();
    expect(screen.getByText("Does the subtotal say $40.00?")).toBeVisible();
    fireEvent.click(button("No, it’s $39.00"));
    expect(screen.getByLabelText("Subtotal")).toHaveValue("39.00");
    expect(status()).toHaveTextContent("Everything matches the receipt.");
  });
});
