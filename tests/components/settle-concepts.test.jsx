import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SettleConcepts } from "@/components/design-system/settle-concepts";

// jsdom does not upgrade NumberFlow's custom element, so updates would throw.
vi.mock("@/components/ui/animated-money", () => ({
  AnimatedMoney: ({ amountMinor }) => `$${(amountMinor / 100).toFixed(2)}`,
}));

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    })),
  );
});
// jsdom has no layout to scroll.
Element.prototype.scrollIntoView ??= () => {};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const phone = (name) =>
  within(screen.getByRole("region", { name: `${name} settle preview` }));
const press = (scope, name) =>
  fireEvent.click(scope.getByRole("button", { name }));

test("a part payment leaves the rest owed, and undo restores it", () => {
  render(<SettleConcepts />);
  const view = phone("Balance first");
  press(view, /Mali/);
  fireEvent.change(view.getByLabelText("Amount (USD)"), {
    target: { value: "10" },
  });
  press(view, "Record $10.00 received");

  expect(view.getByRole("status")).toHaveTextContent(
    "$10.00 recorded. $18.00 left.",
  );
  expect(view.getByRole("status")).toHaveFocus();
  expect(view.getByRole("progressbar")).toHaveAttribute(
    "aria-valuetext",
    "$10.00 of $53.00",
  );
  expect(view.getByRole("button", { name: /Mali/ })).toHaveTextContent(
    "$18.00",
  );

  press(view, "Undo");
  expect(view.getByRole("button", { name: /Mali/ })).toHaveTextContent(
    "$28.00",
  );
  expect(view.queryByRole("status")).not.toBeInTheDocument();
});

test.each([
  ["", "Enter an amount like 12.50."],
  ["0", "Enter an amount above $0.00."],
  ["28.01", "That’s more than the $28.00 left."],
])("amount %j is refused with a reason", (value, message) => {
  render(<SettleConcepts />);
  const view = phone("Payment slips");
  press(view, "Mali paid me");
  const amount = view.getByLabelText("Amount (USD)");
  fireEvent.change(amount, { target: { value } });
  press(view, /^Record/);
  expect(view.getByText(message)).toBeInTheDocument();
  expect(amount).toHaveAttribute("aria-invalid", "true");
  expect(amount).toHaveFocus();
  expect(view.queryByRole("status")).not.toBeInTheDocument();
});

test("slips are stamped in place, then become one closing receipt", () => {
  render(<SettleConcepts />);
  const view = phone("Payment slips");
  press(view, "Mali paid me");
  press(view, "Record $28.00 received");
  expect(view.getByText("Paid")).toBeInTheDocument();
  press(view, "Sokha paid me");
  press(view, "Record $25.00 received");
  expect(view.getByText("You’re all settled")).toBeInTheDocument();
  expect(view.getByText("Paid in full")).toBeInTheDocument();
  expect(
    view.getByText("Everyone in the group is square."),
  ).toBeInTheDocument();
});

test("a settled payer still sees what the rest of the group owes", () => {
  render(<SettleConcepts />);
  fireEvent.click(screen.getByRole("button", { name: "You owe" }));
  const view = phone("Balance first");
  press(view, "I’ve paid $25.00");
  expect(view.getByText("You’re all settled")).toBeInTheDocument();
  expect(view.getByText(/Mali still owes Nary \$28\.00\./)).toBeInTheDocument();
});

test("the concepts keep separate ledgers and reset on their own", () => {
  render(<SettleConcepts />);
  const slips = phone("Payment slips");
  press(slips, "Mali paid me");
  press(slips, "Record $28.00 received");
  expect(
    phone("Balance first").getByRole("button", { name: /Mali/ }),
  ).toHaveTextContent("$28.00");
  fireEvent.click(screen.getByRole("button", { name: "Reset Payment slips" }));
  expect(
    phone("Payment slips").getByRole("button", { name: "Mali paid me" }),
  ).toBeInTheDocument();
});

const slide = (view, value) =>
  fireEvent.change(view.getByRole("slider"), { target: { value } });

test("Atelier previews a part payment on the mobile before recording it", () => {
  render(<SettleConcepts />);
  const view = phone("Atelier Mobile");
  slide(view, "15");
  expect(view.getByRole("slider")).toHaveAttribute(
    "aria-valuetext",
    "$15.00 of $25.00",
  );
  expect(view.getByRole("button", { name: /Sokha/ })).toHaveTextContent(
    "owes $10.00",
  );
  expect(view.getByRole("button", { name: /You/ })).toHaveTextContent(
    "get $38.00",
  );
  expect(view.queryByRole("status")).not.toBeInTheDocument();

  // Looking at someone else abandons the preview; nothing was recorded.
  press(view, /Mali/);
  expect(view.getByRole("button", { name: /Sokha/ })).toHaveTextContent(
    "owes $25.00",
  );

  press(view, /Sokha/);
  slide(view, "15");
  press(view, "Record $15.00");
  expect(view.getByRole("status")).toHaveTextContent(
    "$15.00 recorded. $10.00 left.",
  );
  press(view, "Undo");
  expect(view.getByRole("button", { name: /Sokha/ })).toHaveTextContent(
    "owes $25.00",
  );
});

test("Atelier takes an exact amount and refuses an impossible one", () => {
  render(<SettleConcepts />);
  const view = phone("Atelier Mobile");
  const exact = view.getByLabelText("Exact amount (USD)");
  fireEvent.change(exact, { target: { value: "25.01" } });
  press(view, /^Record/);
  expect(view.getByText("That’s more than the $25.00 left.")).toBeVisible();
  expect(exact).toHaveFocus();
  fireEvent.change(exact, { target: { value: "12.35" } });
  press(view, "Record $12.35");
  expect(view.getByRole("button", { name: /Sokha/ })).toHaveTextContent(
    "owes $12.65",
  );
});

test("Atelier pays in full with one tap and moves on until everyone is even", () => {
  render(<SettleConcepts />);
  const view = phone("Atelier Mobile");
  press(view, "Record $25.00");
  press(view, "Record $28.00");
  expect(view.getByText("Everyone’s even.")).toBeInTheDocument();
  expect(view.queryByRole("slider")).not.toBeInTheDocument();
});

test("the Atelier QR takes focus, closes with Escape, and hands focus back", async () => {
  render(<SettleConcepts />);
  fireEvent.click(screen.getByRole("button", { name: "You owe" }));
  const view = phone("Atelier Mobile");
  press(view, "Show Nary’s QR");
  const close = view.getByRole("button", { name: "Put it away" });
  expect(close).toHaveFocus();
  fireEvent.keyDown(close, { key: "Escape" });
  expect(view.getByRole("button", { name: "Show Nary’s QR" })).toHaveFocus();
  await waitFor(() => expect(close).not.toBeInTheDocument());
});

test.each(["Atelier Mobile", "Atelier Orbit", "Atelier Glass"])(
  "%s seats eight and settles them one by one",
  (name) => {
    render(<SettleConcepts />);
    fireEvent.click(screen.getByRole("button", { name: "8 people" }));
    const view = phone(name);
    expect(view.getByRole("button", { name: /You/ })).toHaveTextContent(
      "get $160.50",
    );
    expect(view.getByRole("button", { name: /Dara/ })).toHaveTextContent(
      "gets $79.50",
    );
    while (view.queryByRole("slider")) press(view, /^Record \$/);
    const received = view
      .getAllByRole("listitem")
      .map((item) => Number(item.textContent.match(/\$([\d.]+)$/)[1]));
    expect(received.reduce((sum, amount) => sum + amount, 0)).toBeCloseTo(
      160.5,
    );
    expect(view.getByText("You’re even.")).toBeInTheDocument();
    // Dara is still waiting on the others.
    expect(
      view.getByText(/payments between the others|still owes Dara/),
    ).toBeInTheDocument();
  },
);

test("the other directions work for a bigger table too", () => {
  render(<SettleConcepts />);
  fireEvent.click(screen.getByRole("button", { name: "5 people" }));
  const view = phone("Balance first");
  press(view, /Bopha/);
  press(view, "Record $41.40 received");
  expect(view.getByRole("status")).toHaveTextContent("$41.40 recorded.");
});

test("once Orbit is all paid, everyone owes everyone and a spin picks the round", () => {
  render(<SettleConcepts />);
  const view = phone("Atelier Orbit");
  press(view, "Record $25.00");
  press(view, "Record $28.00");
  expect(
    view.getByText("All paid. Now you owe each other."),
  ).toBeInTheDocument();
  expect(view.getByRole("button", { name: /Mali/ })).toHaveTextContent(
    "owes you one",
  );

  const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
  press(view, "See whose round is next");
  random.mockRestore();
  expect(view.getByText("Next one’s on Sokha.")).toBeInTheDocument();
  press(view, "Coffee");
  press(view, "Keep the promise");
  expect(view.getByText("Sokha owes everyone a coffee.")).toBeInTheDocument();

  // Or skip the spin and simply offer.
  press(view, /^You/);
  expect(view.getByText("Next one’s on you.")).toBeInTheDocument();

  // Undoing the payment brings the money, and the old view, back.
  press(view, "Undo");
  expect(view.getByText("Mali owes you")).toBeInTheDocument();
});

test("whoever is owed can add, change and remove their own QR", () => {
  URL.createObjectURL = vi.fn(() => "blob:mine");
  URL.revokeObjectURL = vi.fn();
  render(<SettleConcepts />);
  const view = phone("Atelier Glass");
  press(view, "Add your QR");
  expect(view.getByText("Your QR goes here")).toBeInTheDocument();

  const choose = (file) =>
    fireEvent.change(view.getByLabelText("QR picture"), {
      target: { files: [file] },
    });
  choose(new File(["x"], "qr.pdf", { type: "application/pdf" }));
  expect(view.getByRole("alert")).toHaveTextContent(
    "Choose a PNG, JPG or WebP picture.",
  );
  choose(new File(["x"], "qr.png", { type: "image/png" }));
  expect(view.queryByRole("alert")).not.toBeInTheDocument();
  expect(view.getByRole("img", { name: "Your payment QR" })).toHaveAttribute(
    "src",
    "blob:mine",
  );
  expect(view.getByRole("button", { name: "Done" })).toHaveFocus();
  press(view, "Done");
  expect(view.getByRole("button", { name: "Your QR" })).toHaveFocus();

  press(view, "Your QR");
  press(view, "Remove");
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mine");
  expect(view.getByText("Your QR goes here")).toBeInTheDocument();
});
