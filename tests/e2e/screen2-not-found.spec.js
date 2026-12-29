import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const heading = (page) => page.getByRole("heading", { level: 1 });
const plate = (page) => page.getByRole("button", { name: "Break the plate" });
/** How far each shard is from its place, in drawing units. */
const gaps = (page) =>
  page.locator('[data-part^="shard"]').evaluateAll((shards) =>
    shards.map((shard) =>
      Math.hypot(
        ...shard
          .getAttribute("transform")
          .match(/-?[\d.]+/g)
          .slice(0, 2)
          .map(Number),
      ),
    ),
  );
const widest = async (page) => Math.max(...(await gaps(page)));
// Physics runs in frames, so a busy computer takes longer to mend it.
const mended = (page) =>
  expect.poll(() => widest(page), { timeout: 15_000 }).toBeLessThan(0.1);

test("a wrong turn under Screen 2 lands on its own 404", async ({ page }) => {
  for (const path of [
    "/screen2/nope",
    "/screen2/b/deep/link",
    "/screen2?preview=nope",
  ]) {
    const response = await page.goto(path);
    expect(response.status()).toBe(404);
    await expect(heading(page)).toHaveText("This link is broken.");
    // Only the page’s own header, never the main app’s as well.
    await expect(page.getByText("No account needed")).toHaveCount(0);
  }
  await page.getByRole("link", { name: "Start a new bill" }).click();
  await expect(page).toHaveURL("/");
});

test("the plate breaks when tapped, comes apart by hand, and mends", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/screen2/nope");
  await plate(page).press("Enter");
  await expect.poll(() => widest(page)).toBeGreaterThan(8);
  await mended(page);

  await plate(page).click();
  await expect.poll(() => widest(page)).toBeGreaterThan(8);
  await mended(page);

  const box = await plate(page).boundingBox();
  const at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  await page.mouse.move(...at(0.35, 0.65));
  await page.mouse.down();
  await page.mouse.move(...at(0.1, 0.8), { steps: 12 });
  // One shard comes away, and the others stay where they are.
  await expect.poll(() => widest(page)).toBeGreaterThan(60);
  await expect
    .poll(async () => (await gaps(page)).filter((gap) => gap > 1).length, {
      timeout: 15_000,
    })
    .toBe(1);
  await page.mouse.up();
  await mended(page);
  expect(errors).toEqual([]);
});

test("the plate breaks by itself, until someone touches it", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/screen2/nope");
  await expect(plate(page)).toBeVisible();
  await expect.poll(() => widest(page)).toBeGreaterThan(8);
  await plate(page).press("Enter");
  await mended(page);
  // Longer than it ever waits between two goes.
  const until = Date.now() + 6000;
  while (Date.now() < until) {
    expect(await widest(page)).toBeLessThan(0.1);
    await page.waitForTimeout(200);
  }
});

test("the 404 is still, readable and fits with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 393, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/screen2/nope");
    await expect(heading(page)).toBeVisible();
    await expect(plate(page)).toHaveCount(0);
    expect(await widest(page)).toBe(0);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
  }
});
