"use client";

import { Disc, discPart } from "./atelier-disc";
import {
  clamp,
  DRAWING_WIDTH,
  round,
  spring,
  useKinetics,
} from "./atelier-kinetics";
import styles from "./atelier-settle.module.css";

/*
 * A hanging mobile, after Calder. Money still owed is what unbalances it: the
 * people who are owed hang low, the people who owe ride high, and once every
 * balance is zero the beams are level and the discs are the same size.
 *
 * Any table fits. Each beam splits its people in two and hangs from the point
 * where they would balance, and bigger tables use two rows of discs.
 */
const MAX_TILT = 0.42;

function dimensions(count) {
  if (count <= 3)
    return { margin: 64, radius: 31, link: 50, rows: [228], height: 366 };
  if (count <= 5)
    return { margin: 46, radius: 25, link: 40, rows: [196, 352], height: 464 };
  return { margin: 37, radius: 19, link: 36, rows: [200, 314], height: 410 };
}

function hang(count) {
  const { margin, link, rows } = dimensions(count);
  const slot = (index) =>
    margin + (index * (DRAWING_WIDTH - 2 * margin)) / Math.max(1, count - 1);
  const beams = [];
  const build = (from, to, y) => {
    const beam = { from, to, y, id: beams.length, arms: [] };
    beams.push(beam);
    const middle = from + Math.floor((to - from) / 2);
    const sides = [
      [from, middle],
      [middle, to],
    ].map(([start, end]) =>
      end - start === 1
        ? {
            disc: start,
            x: slot(start),
            drop: rows[start % rows.length] - y,
            beam,
          }
        : { ...build(start, end, y + link), drop: link },
    );
    const weight = (side) =>
      side.disc === undefined ? side.to - side.from : 1;
    beam.x =
      (sides[0].x * weight(sides[0]) + sides[1].x * weight(sides[1])) /
      (to - from);
    beam.middle = middle;
    beam.arms = sides.map((side) => ({ ...side, reach: side.x - beam.x }));
    return beam;
  };
  return { root: build(0, count, 58), beams };
}

// Off balance, a disc is a loose studio cut-out. Even, it is a true circle.
const cuts = [
  [8, -7, 5, -8, -6, 8, -9, 6],
  [-10, 9, -7, 11, 9, -8, 10, -9],
  [11, -8, 9, -10, -9, 10, -7, 8],
];
function cutOut(index, uneven) {
  const corner = cuts[index % 3].map((cut) => `${round(50 + cut * uneven)}%`);
  return `${corner.slice(0, 4).join(" ")} / ${corner.slice(4).join(" ")}`;
}

export function createMobile(startingNets, scale) {
  const count = startingNets.length;
  const { radius } = dimensions(count);
  const { root, beams } = hang(count);
  const tilts = beams.map(() => ({ at: 0, speed: 0 }));
  const swings = startingNets.map(() => ({ at: 0, speed: 0 }));
  const parents = [];
  const ends = [];
  for (const beam of beams)
    beam.arms.forEach((arm, side) => {
      if (arm.disc !== undefined)
        parents[arm.disc] = { beam: beam.id, side: side ? 1 : -1, arm };
    });

  let targets;
  let uneven;
  let held = null;

  const piece = {
    aim(nets) {
      const sum = (from, to) =>
        nets.slice(from, to).reduce((total, net) => total + net, 0);
      targets = {
        // Positive leans right side down, towards whoever is owed.
        tilts: beams.map(({ from, middle, to }) =>
          scale
            ? MAX_TILT *
              Math.tanh((0.9 * (sum(middle, to) - sum(from, middle))) / scale)
            : 0,
        ),
        uneven: nets.map((net) =>
          scale ? Math.sqrt(Math.min(1, Math.abs(net) / scale)) : 0,
        ),
      };
    },
    settle() {
      tilts.forEach((tilt, index) => {
        tilt.at = targets.tilts[index];
        tilt.speed = 0;
      });
      swings.forEach((swing) => Object.assign(swing, { at: 0, speed: 0 }));
      uneven = [...targets.uneven];
    },
    advance(time, step) {
      tilts.forEach((tilt, index) => {
        const breeze =
          0.012 * Math.sin(time * (0.62 + index * 0.17) + index * 2);
        spring(tilt, targets.tilts[index] + breeze, 20, 2.6, step);
      });
      swings.forEach((swing, index) => {
        const { beam, side, arm } = parents[index];
        if (held?.index === index) {
          // Follow the hand, and let a hard pull tip the beam above.
          const dx = held.x - ends[index].x;
          const dy = held.y - ends[index].y;
          const wanted = clamp(Math.atan2(dx, Math.max(8, dy)), -1.15, 1.15);
          const before = swing.at;
          swing.at += (wanted - swing.at) * Math.min(1, step * 16);
          swing.speed = clamp((swing.at - before) / step, -5, 5);
          const stretch = clamp((Math.hypot(dx, dy) - arm.drop) / 60, -1, 1);
          tilts[beam].speed += side * stretch * 9 * step;
        } else {
          swing.speed +=
            (-15 * Math.sin(swing.at) -
              1.1 * swing.speed +
              1.6 * tilts[beam].speed) *
            step;
          swing.at += swing.speed * step;
        }
        uneven[index] +=
          (targets.uneven[index] - uneven[index]) * Math.min(1, step * 6);
      });
    },
    hold(index, point) {
      held = index < 0 ? null : { index, ...point };
    },
    drag(point) {
      if (held) Object.assign(held, point);
    },
    release() {
      held = null;
    },
    /** A passing hand sets a disc and its beam moving. */
    brush(index, push) {
      swings[index].speed += push * 0.9;
      tilts[parents[index].beam].speed += push * 0.12;
    },
    frame() {
      const parts = {};
      const line = (from, to) => ({
        x1: round(from.x),
        y1: round(from.y),
        x2: round(to.x),
        y2: round(to.y),
      });
      const joint = ({ x, y }) => ({ cx: round(x), cy: round(y) });
      const draw = (beam, pivot) => {
        const angle = tilts[beam.id].at;
        const [left, right] = beam.arms.map((arm, side) => {
          const end = {
            x: pivot.x + arm.reach * Math.cos(angle),
            y: pivot.y + arm.reach * Math.sin(angle),
          };
          parts[`joint${beam.id}-${side}`] = joint(end);
          if (arm.disc === undefined) {
            const below = { x: end.x, y: end.y + arm.drop };
            parts[`wire${beam.id}-${side}`] = line(end, below);
            draw(beams[arm.id], below);
          } else {
            ends[arm.disc] = end;
            const swing = swings[arm.disc].at;
            const disc = {
              x: end.x + arm.drop * Math.sin(swing),
              y: end.y + arm.drop * Math.cos(swing),
            };
            parts[`wire${beam.id}-${side}`] = line(end, disc);
            parts[`disc${arm.disc}`] = discPart(
              disc,
              radius * (1 + 0.55 * uneven[arm.disc]),
              cutOut(arm.disc, uneven[arm.disc]),
            );
          }
          return end;
        });
        parts[`beam${beam.id}`] = line(left, right);
        parts[`pivot${beam.id}`] = joint(pivot);
      };
      draw(root, root);
      return parts;
    },
  };
  piece.aim(startingNets);
  piece.settle();
  return piece;
}

export function AtelierMobile({ people, scale, selectedId, onSelect, inert }) {
  const { height } = dimensions(people.length);
  const { root, beams } = hang(people.length);
  const { stage, piece, first, handlers } = useKinetics({
    create: createMobile,
    nets: people.map((person) => person.netMinor),
    scale,
  });

  return (
    <div
      ref={stage}
      className={styles.piece}
      data-crowd={people.length > 5 || undefined}
      style={{ aspectRatio: `${DRAWING_WIDTH} / ${height}` }}
      inert={inert}
      {...handlers}
    >
      <svg
        viewBox={`0 0 ${DRAWING_WIDTH} ${height}`}
        className={styles.wires}
        aria-hidden="true"
      >
        {/* Runs up behind the title and out of the room. */}
        <line x1={root.x} y1={-140} x2={root.x} y2={root.y} />
        {beams.flatMap(({ id }) =>
          [0, 1].map((side) => (
            <line
              key={`${id}-${side}`}
              data-part={`wire${id}-${side}`}
              {...first[`wire${id}-${side}`]}
            />
          )),
        )}
        {beams.map(({ id }) => (
          <g key={id}>
            <line
              data-beam=""
              data-part={`beam${id}`}
              {...first[`beam${id}`]}
            />
            {[`joint${id}-0`, `joint${id}-1`, `pivot${id}`].map((part) => (
              <circle key={part} r="3.4" data-part={part} {...first[part]} />
            ))}
          </g>
        ))}
      </svg>
      {people.map((person, index) => (
        <Disc
          key={person.id}
          person={person}
          index={index}
          part={first[`disc${index}`]}
          grab="push"
          selected={selectedId === person.id}
          onSelect={onSelect}
          onPointerEnter={(event) => {
            if (event.pointerType !== "touch" && !event.buttons)
              piece.brush(index, clamp(event.movementX / 8 || 0.5, -1, 1));
          }}
        />
      ))}
    </div>
  );
}
