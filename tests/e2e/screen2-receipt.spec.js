import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const button = (page, name) => page.getByRole("button", { name, exact: true });
const title = (page) => page.getByRole("heading", { level: 1 });

async function open(page, state = "populated") {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/screen2?preview=${state}`);
  return errors;
}
async function scan(page) {
  await page
    .getByRole("navigation", { name: "Bill sections" })
    .getByRole("button", { name: "Expenses", exact: true })
    .click();
  await page.getByRole("button", { name: "Add expense" }).first().click();
  await page.getByRole("button", { name: /Scan a receipt/ }).click();
  await expect(title(page)).toHaveText("Scan a receipt");
}
// The scan runs for about five seconds before the review opens.
async function read(page, example) {
  await button(page, example).click();
  await expect(title(page)).toHaveText("Finding the little details…");
  await expect(title(page)).toHaveText("Check the receipt", {
    timeout: 10_000,
  });
}
async function expectSound(page, area = "[data-review]") {
  const { violations } = await new AxeBuilder({ page }).include(area).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
  ).toBe(false);
}

test("a doubtful scan is checked, added and counted in everyone's balance", async ({
  page,
}) => {
  const errors = await open(page);
  await scan(page);
  await read(page, "Try one that needs a check");
  await expect(title(page)).toBeFocused();

  // A misread total has to be answered before it can join the bill.
  await button(page, "Add expense").click();
  await button(page, "Yes, looks right").click();
  await expect(page.getByText("Does the receipt say $89.00?")).toBeVisible();
  await page.waitForTimeout(550); // A quick second tap is ignored on purpose.
  await button(page, "No, it’s $39.00").click();

  await page.getByRole("button", { name: /^Fish amok shared by/ }).click();
  await button(page, "Only Sokha").click();
  await button(page, "Done").click();
  await button(page, "Add expense").click();

  await expect(title(page)).toHaveText("Added to the bill");
  await expect(title(page)).toBeFocused();
  await expect(page.getByText("Paid · gets back $33.33")).toBeVisible();
  await button(page, "See all expenses").click();
  await expect(
    page.getByRole("button", { name: /Malis Phnom Penh/ }),
  ).toContainText("Your share $5.67");
  await button(page, "Overview").click();
  await expect(
    page.getByText("Added Malis Phnom Penh from a receipt"),
  ).toBeVisible();
  await expect(
    page.getByText("Total spent", { exact: true }).locator(".."),
  ).toContainText("$141.00");
  expect(errors).toEqual([]);
});

test("a review keeps its edits until the receipt is added or changes hands", async ({
  page,
}) => {
  const errors = await open(page);
  await scan(page);
  await read(page, "Try an example receipt");
  await page.getByRole("button", { name: /^Edit Iced tea/ }).click();
  await page.getByRole("textbox", { name: "Item" }).fill("Iced coffee");
  await button(page, "Done").click();
  await page.getByRole("button", { name: /Back to/ }).click();
  await scan(page);
  // Already read, so there is nothing to scan again.
  await button(page, "Try an example receipt").click();
  await expect(title(page)).toHaveText("Check the receipt");
  await expect(
    page.getByRole("button", { name: /^Edit Iced coffee/ }),
  ).toBeVisible();

  // Someone else's browser history must not open a review that is gone.
  await page.goBack();
  await expect(title(page)).toHaveText("Expenses");
  await page.getByRole("combobox", { name: "View as" }).selectOption("settler");
  await page.goForward();
  await expect(title(page)).toHaveText("Scan a receipt");
  await read(page, "Try an example receipt");
  await expect(page.getByText(/^Sokha paid/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Edit Iced tea/ }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("the review uses the bill's own people and the chosen photo", async ({
  page,
}) => {
  const errors = await open(page, "empty");
  await button(page, "Bill menu").click();
  await button(page, "People & invitations").click();
  await button(page, "Add person").click();
  for (const name of ["Dara", "Sreymom Chanthavy", "Bopha", "Rith"]) {
    await page.getByLabel("Person’s name").fill(name);
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("dialog").getByText(name, { exact: true }),
    ).toBeVisible();
  }
  await button(page, "Close menu").click();
  await scan(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: "lunch.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jO2sAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await button(page, "Try one that needs a check").click();
  await expect(
    page.getByRole("img", { name: "Your receipt photo" }),
  ).toHaveAttribute("src", /^blob:/);
  await button(page, "View receipt photo").click();
  await expect(
    page.getByRole("img", { name: "Original receipt photo" }),
  ).toHaveAttribute("src", /^blob:/);
  // The close-up belongs to the sample photo, not to this one.
  await button(page, "2 things to check").click();
  await expect(page.getByText("Is Morning glory $8.00?")).toBeVisible();
  await expect(page.getByRole("img", { name: /on the receipt/ })).toHaveCount(
    0,
  );
  await button(page, "2 things to check").click();

  await page.getByRole("button", { name: /^Fish amok shared by/ }).click();
  await expect(page.getByRole("dialog").getByRole("checkbox")).toHaveCount(6);
  await page.getByRole("checkbox", { name: "Nary" }).click();
  await button(page, "Done").click();
  await expect(
    page.getByRole("button", { name: /^Fish amok shared by: 4 people/ }),
  ).toBeVisible();
  for (const width of [320, 393]) {
    await page.setViewportSize({ width, height: 800 });
    await expectSound(page);
  }
  expect(errors).toEqual([]);
});

test("every step fits and reads well on a phone", async ({ page }) => {
  const errors = await open(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await scan(page);
  await button(page, "Try one that needs a check").click();
  await expect(button(page, "Cancel scan")).toBeVisible();
  await expectSound(page, '[aria-label="Receipt scan"]');
  await expect(title(page)).toHaveText("Check the receipt", {
    timeout: 10_000,
  });
  await expectSound(page);
  await button(page, "2 things to check").click();
  await expectSound(page);
  await button(page, "Yes, looks right").click();
  await page.waitForTimeout(550);
  await button(page, "No, it’s $39.00").click();
  const add = button(page, "Add expense");
  await expect(add).toBeFocused();
  // The bar rests on the bottom edge from the first line to the last.
  for (const top of [0, 99999]) {
    await page.evaluate((y) => window.scrollTo(0, y), top);
    const box = await page
      .locator('[data-review] [class*="barPanel"]')
      .boundingBox();
    expect(Math.round(box.y + box.height)).toBe(640);
    expect(box.width).toBe(320);
  }
  await add.click();
  await expect(title(page)).toHaveText("Added to the bill");
  await expectSound(page);
  expect(errors).toEqual([]);
});

test("the scanned photo settles into the review", async ({ page }) => {
  const errors = await open(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await scan(page);
  await button(page, "Try an example receipt").click();
  await expect(
    page.locator('[data-loading-effect="scan-frame"]'),
  ).toHaveAttribute("data-playing", "true");
  // Watch from inside the page: the flight is over in a third of a second.
  const flight = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const rect = (node) => {
          const { x, y, width } = node.getBoundingClientRect();
          return { x, y, width };
        };
        let last = null;
        (function watch() {
          const photo = document.querySelector(
            "[data-receipt-photo-transition]",
          );
          if (photo) last = rect(photo);
          else if (last)
            return resolve({
              last,
              target: rect(document.querySelector('[class*="photoTarget"]')),
            });
          requestAnimationFrame(watch);
        })();
      }),
  );
  expect(Math.abs(flight.last.x - flight.target.x)).toBeLessThan(6);
  expect(Math.abs(flight.last.y - flight.target.y)).toBeLessThan(6);
  await expect(title(page)).toHaveText("Check the receipt");
  await expect(title(page)).toBeFocused();
  await expect(page.locator('[class*="photoTarget"]')).toBeVisible();
  await expect(page.locator("[data-arriving]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a scan can be cancelled, waits behind the menu and starts over", async ({
  page,
}) => {
  const errors = await open(page);
  await scan(page);
  await button(page, "Try an example receipt").click();
  await button(page, "Cancel scan").click();
  await expect(title(page)).toHaveText("Scan a receipt");
  await expect(title(page)).toBeFocused();

  // Longer than a whole scan: nothing opens underneath the drawer.
  await button(page, "Try one that needs a check").click();
  await button(page, "Bill menu").click();
  await page.waitForTimeout(5500);
  await button(page, "Close menu").click();
  await expect(title(page)).toHaveText("Finding the little details…");

  await page.getByRole("button", { name: /Back to/ }).click();
  await expect(title(page)).toHaveText("Expenses");
  await page.waitForTimeout(5500);
  await expect(title(page)).toHaveText("Expenses");
  await page.goForward();
  await expect(title(page)).toHaveText("Finding the little details…");
  await expect(title(page)).toHaveText("Check the receipt", {
    timeout: 10_000,
  });
  await expect(button(page, "2 things to check")).toBeVisible();
  expect(errors).toEqual([]);
});
