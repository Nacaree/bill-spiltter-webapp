import { clamp, round, spring } from "./atelier-kinetics";

/*
 * A plate that was broken and mended with gold. It cracks along the seams,
 * and the shards find their way back. Runs in `useKinetics`, with one extra,
 * `crack()`, for a tap or a key press.
 */
const still = () => ({ at: 0, speed: 0 });
/** Rounded, so that every browser draws just what the server did. */
const near = (value) => Math.round(value * 100) / 100;
const polar = ({ x, y }, r, angle) => [
  near(x + r * Math.cos(angle)),
  near(y + r * Math.sin(angle)),
];

// Where it was struck: above the number, so that 404 stays readable.
const struck = { x: 222, y: 62 };
/** Every crack runs out from there with a kink in it, well past the rim. */
const cracks = [
  [-1.9, 0.2],
  [-0.4, -0.2],
  [0.95, 0.16],
  [1.62, -0.14],
  [2.1, 0.12],
  [2.62, -0.12],
  [3.2, 0.16],
].map(([angle, bend]) => [
  polar(struck, 34, angle + bend),
  polar(struck, 88, angle - bend * 0.5),
  polar(struck, 300, angle),
]);
/** How far each shard flies, sideways and up or down, and how it turns. */
const flights = [
  [21, 15, 0.06],
  [16, 11, -0.09],
  [23, 14, 0.11],
  [18, 16, -0.05],
  [20, 12, 0.08],
  [17, 15, -0.1],
  [22, 13, 0.05],
];

export const plate = {
  x: 180,
  y: 120,
  r: 104,
  height: 240,
  /** Each has its outline, the middle it turns about, and its way `out`. */
  shards: cracks.map((crack, index) => {
    const next = cracks[(index + 1) % cracks.length];
    const [x, y] = [0, 1].map((axis) =>
      near((crack[1][axis] + next[1][axis]) / 2),
    );
    const angle = Math.atan2(y - struck.y, x - struck.x);
    const [wide, high, turn] = flights[index];
    const edge = [...crack, ...next.toReversed()];
    return {
      x,
      y,
      d: `M${struck.x} ${struck.y}L${edge.map((at) => at.join(" ")).join("L")}Z`,
      out: {
        x: near(wide * Math.cos(angle)),
        y: near(high * Math.sin(angle)),
        turn,
      },
    };
  }),
};
const { shards } = plate;

/** It cracks by itself this often, until someone touches it. */
const SHOWS = { first: 0.9, every: 5.2, count: 4 };
const APART = 1;
const GLINT = 1.5;

export function createPlate() {
  const pieces = shards.map(() => ({ x: still(), y: still(), turn: still() }));
  let shows = SHOWS.count;
  let wait = SHOWS.first;
  let apart = 0;
  let glint = 0;
  let held = null;

  function burst() {
    apart = APART;
    pieces.forEach(({ x, y, turn }, index) => {
      const { out } = shards[index];
      x.speed += out.x * 8;
      y.speed += out.y * 8;
      turn.speed += out.turn * 11;
    });
  }
  return {
    aim() {},
    settle() {
      for (const piece of pieces)
        for (const body of Object.values(piece)) body.at = body.speed = 0;
      glint = 0;
    },
    crack() {
      shows = 0;
      burst();
    },
    advance(time, step) {
      if (shows) {
        wait -= step;
        if (wait <= 0) {
          shows -= 1;
          wait = SHOWS.every;
          burst();
        }
      }
      const loose = apart > 0;
      apart = Math.max(0, apart - step);
      // On its way back together, the gold catches the light.
      if (loose && !apart) glint = GLINT;
      glint = Math.max(0, glint - step);
      pieces.forEach(({ x, y, turn }, index) => {
        if (held?.index === index) {
          for (const [body, to] of [
            [x, held.x],
            [y, held.y],
          ]) {
            body.speed +=
              ((to - body.at) * 18 - body.speed) * Math.min(1, step * 24);
            body.at += body.speed * step;
          }
          spring(turn, clamp(x.speed * 0.001, -0.35, 0.35), 80, 11, step);
          return;
        }
        const to = loose ? shards[index].out : { x: 0, y: 0, turn: 0 };
        const [stiffness, damping] = loose ? [80, 12] : [46, 11];
        spring(x, to.x, stiffness, damping, step);
        spring(y, to.y, stiffness, damping, step);
        spring(turn, to.turn, stiffness, damping, step);
      });
    },
    hold(_, point) {
      shows = apart = 0;
      let index = 0;
      let closest = Infinity;
      shards.forEach((shard, candidate) => {
        const { x, y } = pieces[candidate];
        const away = Math.hypot(
          shard.x + x.at - point.x,
          shard.y + y.at - point.y,
        );
        if (away < closest) [closest, index] = [away, candidate];
      });
      const { x, y } = pieces[index];
      held = {
        index,
        from: { x: point.x - x.at, y: point.y - y.at },
        x: x.at,
        y: y.at,
      };
    },
    drag(point) {
      held.x = clamp(point.x, 10, 350) - held.from.x;
      held.y = clamp(point.y, 10, plate.height - 10) - held.from.y;
    },
    release() {
      held = null;
      glint = GLINT;
    },
    frame() {
      const parts = {
        glint: { opacity: round(Math.sin((glint / GLINT) * Math.PI)) },
      };
      pieces.forEach(({ x, y, turn }, index) => {
        const shard = shards[index];
        const lift = held?.index === index ? 5 : 0;
        const spin = `rotate(${round((turn.at * 180) / Math.PI)} ${shard.x} ${shard.y})`;
        parts[`shard${index}`] = {
          transform: `translate(${round(x.at)} ${round(y.at - lift)}) ${spin}`,
        };
        parts[`shadow${index}`] = {
          transform: `translate(${round(x.at + 4 + lift / 2)} ${round(y.at + 12 + lift)}) ${spin}`,
        };
      });
      return parts;
    },
  };
}
