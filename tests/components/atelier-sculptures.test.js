import { describe, expect, test } from "vitest";
import { createGlass } from "@/components/design-system/atelier-glass";
import { createMobile } from "@/components/design-system/atelier-mobile";
import { createOrbit } from "@/components/design-system/atelier-orbit";

const sizes = [2, 3, 4, 5, 6, 7, 8];
const discs = (piece, count) =>
  Array.from({ length: count }, (_, index) => {
    const { style } = piece.frame()[`disc${index}`];
    return { x: +style["--x"], y: +style["--y"], r: +style["--r"] };
  });
function run(piece, seconds) {
  for (let step = 0; step < seconds * 90; step += 1)
    piece.advance(step / 90, 1 / 90);
}
/** One person paid for everyone else. */
const oneCreditor = (count) => [
  1000 * (count - 1),
  ...Array(count - 1).fill(-1000),
];

describe.each(sizes)("a table of %i", (count) => {
  test("the mobile hangs level with equal discs once everyone is even", () => {
    const piece = createMobile(oneCreditor(count), 1000 * (count - 1));
    piece.aim(Array(count).fill(0));
    piece.settle();
    const frame = piece.frame();
    for (const [name, beam] of Object.entries(frame))
      if (name.startsWith("beam")) expect(beam.y1).toBe(beam.y2);
    expect(new Set(discs(piece, count).map((disc) => disc.r)).size).toBe(1);
  });

  test.each([
    ["mobile", createMobile],
    ["orbit", createOrbit],
  ])("%s discs stay apart and on the stage", (_, create) => {
    const nets = oneCreditor(count);
    for (const balances of [nets, nets.map((net) => -net), nets.map(() => 0)]) {
      const placed = discs(create(balances, nets[0]), count);
      placed.forEach((disc, index) => {
        expect(disc.x - disc.r).toBeGreaterThanOrEqual(0);
        expect(disc.x + disc.r).toBeLessThanOrEqual(360);
        for (const other of placed.slice(index + 1))
          expect(
            Math.hypot(disc.x - other.x, disc.y - other.y),
          ).toBeGreaterThan(disc.r + other.r);
      });
    }
  });
});

test("whoever is owed hangs lowest on the mobile", () => {
  const [owed, ...owing] = discs(createMobile([5300, -2500, -2800], 5300), 3);
  for (const disc of owing) expect(owed.y).toBeGreaterThan(disc.y);
});

test("a flung disc swings, then comes back to rest", () => {
  const piece = createMobile([0, 0, 0], 5300);
  const [, , rest] = discs(piece, 3);
  piece.hold(2, { x: rest.x, y: rest.y }, false);
  piece.drag({ x: rest.x - 80, y: rest.y - 10 });
  run(piece, 0.5);
  expect(discs(piece, 3)[2].x).toBeLessThan(rest.x - 50);
  piece.release();
  run(piece, 12);
  expect(Math.abs(discs(piece, 3)[2].x - rest.x)).toBeLessThan(4);
});

test("pulling a planet to the ring clears what they owe", () => {
  const piece = createOrbit([5300, -2500, -2800], 5300);
  const disc = discs(piece, 3)[1];
  piece.hold(1, disc, true);
  expect(piece.pull(disc)).toBeCloseTo(2500, -1);
  expect(piece.pull({ x: 180, y: 188 })).toBe(0);
});

test("a spun orbit clicks back into a seat", () => {
  const piece = createOrbit([0, 0, 0, 0, 0], 5300);
  const before = discs(piece, 5);
  piece.hold(-1, { x: 180, y: 240 }, false);
  piece.drag({ x: 230, y: 188 });
  run(piece, 0.1);
  piece.release();
  run(piece, 20);
  // Someone is back at the top, whoever it is, give or take the idle drift.
  const top = Math.min(...discs(piece, 5).map((disc) => disc.y));
  expect(
    Math.abs(top - Math.min(...before.map((disc) => disc.y))),
  ).toBeLessThan(2);
});

test("glass loses nothing: what leaves one glass arrives in another", () => {
  const heights = (piece) =>
    [0, 1, 2].map((index) => +piece.frame()[`float${index}`].style["--y"]);
  const total = (values) => values.reduce((sum, value) => sum + value, 0);
  const piece = createGlass([5300, -2500, -2800], 5300);
  const before = heights(piece);
  piece.aim([2800, 0, -2800]);
  piece.settle();
  const after = heights(piece);
  expect(total(after)).toBeCloseTo(total(before), 1);
  expect(after[1]).toBeCloseTo(166);
  piece.hold(2, { x: 0, y: after[2] }, true);
  expect(piece.pull({ x: 0, y: after[2] })).toBeCloseTo(2800, -1);
  expect(piece.pull({ x: 0, y: 166 })).toBeLessThan(1);
  // Dragging past the line cannot overpay.
  expect(piece.pull({ x: 0, y: 260 })).toBe(0);
});

function land(piece) {
  for (let step = 0; step < 90 * 8; step += 1) {
    piece.advance(step / 90, 1 / 90);
    const winner = piece.landed();
    if (winner !== null) return winner;
  }
  return null;
}
const onTop = (piece, count) => {
  const heights = discs(piece, count).map((disc) => disc.y);
  return heights.indexOf(Math.min(...heights));
};

test.each(sizes)(
  "a spin at a table of %i stops on whoever was drawn",
  (count) => {
    const piece = createOrbit(Array(count).fill(0), 5300);
    for (let index = 0; index < count; index += 1) {
      piece.whirl(index);
      expect(land(piece)).toBe(index);
      expect(onTop(piece, count)).toBe(index);
    }
  },
);

test("a flick, or a spin caught halfway, still ends on someone", () => {
  const piece = createOrbit(Array(5).fill(0), 5300);
  piece.hold(-1, { x: 180, y: 240 }, false);
  piece.drag({ x: 230, y: 188 });
  run(piece, 0.05);
  piece.release();
  expect(land(piece)).toBe(onTop(piece, 5));

  piece.whirl(3);
  run(piece, 1);
  piece.hold(-1, { x: 180, y: 240 }, false);
  run(piece, 0.5);
  expect(piece.landed()).toBeNull();
  piece.release();
  expect(land(piece)).toBe(onTop(piece, 5));
});

test("a thread is tied only between friends who have settled", () => {
  const piece = createOrbit([2800, 0, -2800], 5300);
  piece.tie(["0-1"]);
  piece.settle();
  const drawn = (pair) => +piece.frame()[`thread${pair}`].style["--drawn"];
  expect([drawn("0-1"), drawn("0-2"), drawn("1-2")]).toEqual([1, 0, 0]);
});
