import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const tab = (page, name) =>
  page
    .getByRole("navigation", { name: "Bill sections" })
    .getByRole("button", { name, exact: true })
    .click();
const disc = (page, name) =>
  page.locator('[data-grab="pull"]').filter({ hasText: name });
const record = (page) => page.getByRole("button", { name: /^Record \$/ });

async function open(page, { state = "populated", motion = false } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({
    reducedMotion: motion ? "no-preference" : "reduce",
  });
  await page.goto(`/screen2?preview=${state}`);
  // The tabs come alive once the page is ready to be used.
  await tab(page, "Settle");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settle up");
  return errors;
}
async function collectEverything(page) {
  await record(page).click();
  await expect(page.getByText("Mali owes you")).toBeVisible();
  await record(page).click();
  await expect(
    page.getByText("All paid. Now you owe each other."),
  ).toBeVisible();
}

test("payments on Settle reach the balance and activity, and can be undone", async ({
  page,
}) => {
  const errors = await open(page);
  await page.getByLabel("Exact amount (USD)").fill("15");
  await expect(disc(page, "Sokha")).toContainText("owes $10.00");
  await record(page).click();
  const notice = page.getByRole("status").filter({ hasText: "recorded" });
  await expect(notice).toContainText("$15.00 recorded. $10.00 left.");
  await expect(notice).toBeFocused();
  // The next payment is never stuck behind the notice.
  await record(page).click({ trial: true });

  await tab(page, "Overview");
  await expect(page.getByLabel("Your balance")).toContainText("From 2 people");
  await expect(page.getByText("Paid Nary $15.00")).toBeVisible();
  await notice.getByRole("button", { name: "Undo" }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByText("Paid Nary $15.00")).toHaveCount(0);
  await tab(page, "Settle");
  await expect(disc(page, "Sokha")).toContainText("owes $25.00");
  expect(errors).toEqual([]);
});

test("once paid, the promise stays with the bill for everyone to see", async ({
  page,
}) => {
  const errors = await open(page);
  await collectEverything(page);
  await disc(page, "Mali").click();
  await page.getByRole("button", { name: "Coffee" }).click();
  await page.getByRole("button", { name: "Keep the promise" }).click();
  await tab(page, "Overview");
  await expect(page.getByText("Owes everyone a coffee")).toBeVisible();

  await tab(page, "Settle");
  await expect(page.getByText("Mali owes everyone a coffee.")).toBeVisible();
  await page.getByRole("combobox", { name: "View as" }).selectOption("settler");
  await expect(page.getByText("Mali owes everyone a coffee.")).toBeVisible();
  await page.getByText("What got paid").click();
  await expect(page.getByText("Mali paid Nary")).toBeVisible();
  await expect(page.getByText("You paid Nary")).toBeVisible();

  // Changing their mind takes the old promise off the activity list too.
  await page.getByRole("button", { name: "Spin again" }).click();
  await expect(page.getByText(/^Next one’s on/)).toBeVisible();
  await tab(page, "Overview");
  await expect(page.getByText("Owes everyone a coffee")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the QR on Settle and in the bill menu are the same one", async ({
  page,
}) => {
  const errors = await open(page);
  const viewAs = page.getByRole("combobox", { name: "View as" });
  await page.getByRole("button", { name: "Your QR" }).click();
  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByRole("button", { name: "Add your QR" })).toBeFocused();
  // Nothing to show Sokha until Nary has added one.
  await viewAs.selectOption("settler");
  await expect(page.getByRole("button", { name: /^I’ve paid/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /QR$/ })).toHaveCount(0);

  await viewAs.selectOption("owner");
  await page.getByRole("button", { name: "Bill menu" }).click();
  await page.getByRole("button", { name: "Manage payment QR" }).click();
  await page.getByRole("button", { name: "Use example QR" }).click();
  await page.getByRole("button", { name: "Close menu" }).click();
  await viewAs.selectOption("settler");
  await page.getByRole("button", { name: "Show Nary’s QR" }).click();
  await expect(
    page.getByRole("img", { name: "Sample payment QR for Nary Chan" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("a new bill says what to do first, and old payment links still land", async ({
  page,
}) => {
  const errors = await open(page, { state: "empty" });
  await expect(page.getByText("Nothing to settle yet.")).toBeVisible();
  await expect(page.getByText(/owe each other/)).toHaveCount(0);
  await expect(disc(page, "You")).toBeVisible();
  await expect(disc(page, "You")).not.toContainText("even");
  await page.getByRole("button", { name: "Add an expense" }).click();
  await expect(
    page.getByRole("dialog", { name: "Add to the bill" }),
  ).toBeVisible();
  await page.goto("/screen2?preview=populated#pay-sokha-nary");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settle up");
  expect(errors).toEqual([]);
});

test("pulling someone home fills in the payment and shows its button", async ({
  page,
}) => {
  await page.setViewportSize({ width: 393, height: 700 });
  const errors = await open(page, { motion: true });
  await expect(page.locator("[data-motion=running]")).toBeVisible();
  const box = await disc(page, "Sokha").boundingBox();
  const hub = await page.locator("circle[data-hub]").boundingBox();
  const from = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(hub.x + 20, hub.y + 14, { steps: 12 });
  await page.mouse.up();
  await expect(record(page)).toHaveText("Record $25.00");
  await expect(page.getByLabel("Exact amount (USD)")).toHaveValue("25.00");
  const nav = await page
    .getByRole("navigation", { name: "Bill sections" })
    .boundingBox();
  await expect
    .poll(async () => {
      const button = await record(page).boundingBox();
      return button.y + button.height;
    })
    .toBeLessThanOrEqual(nav.y);
  expect(errors).toEqual([]);
});

test("the ring rests behind a drawer, and leaving mid-spin calls it off", async ({
  page,
}) => {
  const errors = await open(page, { motion: true });
  const stage = page.locator("[data-motion]");
  await expect(stage).toHaveAttribute("data-motion", "running");
  await page.getByRole("button", { name: "Bill menu" }).click();
  await expect(stage).toHaveAttribute("data-motion", "paused");
  await page.getByRole("button", { name: "Close menu" }).click();
  await expect(stage).toHaveAttribute("data-motion", "running");

  await collectEverything(page);
  await page.getByRole("button", { name: "See whose round is next" }).click();
  await expect(page.getByText("Round it goes…")).toBeVisible();
  await tab(page, "Overview");
  await tab(page, "Settle");
  await expect(
    page.getByRole("button", { name: "See whose round is next" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "See whose round is next" }).click();
  await expect(page.getByText(/^Next one’s on/)).toBeVisible({
    timeout: 8000,
  });
  expect(errors).toEqual([]);
});

test("Settle stays accessible from three people to twelve", async ({
  page,
}) => {
  for (const width of [320, 393, 1280]) {
    await page.setViewportSize({ width, height: 852 });
    await open(page);
    const audit = async () => {
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    };
    await audit();
    await page.getByRole("button", { name: "Bill menu" }).click();
    await page.getByRole("button", { name: "People & invitations" }).click();
    await page.getByRole("button", { name: "Add person" }).first().click();
    for (let count = 4; count <= 12; count += 1) {
      await page.getByLabel("Person’s name").fill(`Featherstonehaugh ${count}`);
      await page.keyboard.press("Enter");
    }
    await page.getByRole("button", { name: "Close menu" }).click();
    await expect(page.locator('[data-grab="pull"]')).toHaveCount(12);
    // The drawer’s fade would skew the contrast.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await audit();
  }
});
