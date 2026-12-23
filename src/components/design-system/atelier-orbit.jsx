"use client";

import { useEffect, useEffectEvent } from "react";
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
 * An orrery. The brass ring is home, where everyone is even. Whatever a person
 * owes or is owed flings them out along their arm, and paying brings them back.
 * People who are owed money wear a ring, like Saturn.
 *
 * Every payment ties a thread between two friends. Once the money is done the
 * whole table is strung together, and a spin decides whose round is next.
 */
const HUB = { x: DRAWING_WIDTH / 2, y: 188 };

function dimensions(count) {
  if (count <= 3) return { home: 82, far: 132, radius: 27 };
  if (count <= 5) return { home: 92, far: 134, radius: 22 };
  if (count <= 8) return { home: 104, far: 138, radius: 17 };
  // Past that the discs share what room there is.
  const radius = Math.min(14, Math.floor((Math.PI * 108) / count) - 2);
  return { home: 108, far: 142, radius };
}

// One or three people never rest at the foot of the ring, so it needs less room.
const heightOf = (count) => (count === 1 || count === 3 ? 352 : 396);

/** Every pair at the table, as "low-high" seat numbers. */
export const pairsOf = (count) =>
  Array.from({ length: count }, (_, low) =>
    Array.from(
      { length: count - low - 1 },
      (_, step) => `${low}-${low + step + 1}`,
    ),
  ).flat();

export function createOrbit(startingNets, scale) {
  const count = startingNets.length;
  const { home, far, radius } = dimensions(count);
  const gap = (2 * Math.PI) / count;
  const spin = { at: 0, speed: 0 };
  const arms = startingNets.map(() => ({ at: home, speed: 0 }));
  const threads = pairsOf(count).map((pair) => ({
    pair,
    ends: pair.split("-").map(Number),
    tied: false,
    drawn: 0,
    hum: { at: 0, speed: 0 },
  }));
  let targets;
  let held = null;
  let ride = null;
  let stopped = false;
  let winner = null;

  const bearing = (point) => Math.atan2(point.y - HUB.y, point.x - HUB.x);
  const reach = (point) => Math.hypot(point.x - HUB.x, point.y - HUB.y);
  const uneven = (index) => clamp((arms[index].at - home) / (far - home), 0, 1);

  function coast(to, lasts) {
    ride = { from: spin.at, to, lasts, time: 0 };
  }

  const piece = {
    aim(nets) {
      // Square root, so a small debt still stands clear of the ring.
      targets = nets.map((net) =>
        scale
          ? home + (far - home) * Math.sqrt(Math.min(1, Math.abs(net) / scale))
          : home,
      );
    },
    tie(bonds) {
      for (const thread of threads) {
        const tied = bonds.includes(thread.pair);
        if (tied && !thread.tied) thread.hum.speed = 90;
        thread.tied = tied;
      }
    },
    /** Spin a few turns and stop with this seat at the top. */
    whirl(index) {
      const full = 2 * Math.PI;
      const turns = Math.ceil((spin.at + 2.5 * full + index * gap) / full);
      coast(turns * full - index * gap, 3.8);
    },
    /** Bring one seat to the top without the ride. */
    turnTo(index) {
      Object.assign(spin, { at: -index * gap, speed: 0 });
    },
    landed() {
      const index = winner;
      winner = null;
      return index;
    },
    settle() {
      for (const thread of threads) {
        thread.drawn = Number(thread.tied);
        Object.assign(thread.hum, { at: 0, speed: 0 });
      }
      arms.forEach((arm, index) =>
        Object.assign(arm, { at: targets[index], speed: 0 }),
      );
      Object.assign(spin, { at: Math.round(spin.at / gap) * gap, speed: 0 });
    },
    advance(time, step) {
      arms.forEach((arm, index) =>
        spring(arm, targets[index], held?.pulling ? 160 : 46, 6, step),
      );
      for (const thread of threads) {
        const { hum } = thread;
        thread.drawn +=
          (Number(thread.tied) - thread.drawn) * Math.min(1, step * 3.2);
        // A quick spin sets the strings humming.
        hum.speed +=
          spin.speed * 5 * Math.sin(time * 31 + thread.ends[1]) * step;
        spring(hum, 0, 900, 3.5, step);
      }
      if (held && !held.pulling) {
        const before = spin.at;
        spin.at += (held.wanted - spin.at) * Math.min(1, step * 18);
        spin.speed = clamp((spin.at - before) / step, -9, 9);
        return;
      }
      if (ride) {
        // Slows like a real wheel, and always stops exactly on a seat.
        ride.time = Math.min(ride.lasts, ride.time + step);
        const left = 1 - ride.time / ride.lasts;
        spin.at = ride.to - (ride.to - ride.from) * left ** 3;
        spin.speed = (3 * (ride.to - ride.from) * left ** 2) / ride.lasts;
        if (left > 0) return;
        winner = ((-Math.round(ride.to / gap) % count) + count) % count;
        ride = null;
        return;
      }
      // At rest it sits in the nearest seat, like a well-made dial.
      const seat = Math.round(spin.at / gap) * gap;
      const drift = 0.025 * Math.sin(time * 0.5);
      spring(spin, seat + drift, 5, 0.9, step);
    },
    hold(index, point, pulling) {
      // Catching it mid-spin only pauses the draw; letting go finishes it.
      if (!pulling) {
        stopped = Boolean(ride);
        ride = null;
      }
      held = {
        pulling,
        offset: pulling ? arms[index].at - reach(point) : 0,
        bearing: bearing(point),
        wanted: spin.at,
      };
    },
    drag(point) {
      const now = bearing(point);
      const turn = now - held.bearing;
      held.wanted += Math.atan2(Math.sin(turn), Math.cos(turn));
      held.bearing = now;
    },
    pull(point) {
      const out = (reach(point) + held.offset - home) / (far - home);
      return scale * clamp(out, 0, 1) ** 2;
    },
    release() {
      if (held && !held.pulling && (stopped || Math.abs(spin.speed) > 2)) {
        // A flick goes as far as it was thrown, to the seat nearest that.
        const thrown = spin.at + spin.speed / 0.9;
        const to = Math.round(thrown / gap) * gap;
        const lasts = (3 * (to - spin.at)) / spin.speed;
        coast(to, lasts > 0.5 && lasts < 6 ? lasts : 0.5);
      }
      held = null;
    },
    frame() {
      const parts = {};
      const seats = [];
      arms.forEach((arm, index) => {
        const angle = spin.at + index * gap - Math.PI / 2;
        const at = {
          x: HUB.x + arm.at * Math.cos(angle),
          y: HUB.y + arm.at * Math.sin(angle),
        };
        seats.push(at);
        parts[`path${index}`] = { r: round(Math.max(1, arm.at)) };
        parts[`arm${index}`] = { x2: round(at.x), y2: round(at.y) };
        parts[`disc${index}`] = discPart(
          at,
          radius * (1 + 0.3 * uneven(index)),
        );
      });
      for (const { pair, ends, drawn, hum } of threads) {
        const [from, to] = ends.map((end) => seats[end]);
        const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
        const bow = clamp(hum.at, -5, 5) * 2;
        const x = (from.x + to.x) / 2 - (bow * (to.y - from.y)) / length;
        const y = (from.y + to.y) / 2 + (bow * (to.x - from.x)) / length;
        parts[`thread${pair}`] = {
          d: `M${round(from.x)} ${round(from.y)}Q${round(x)} ${round(y)} ${round(to.x)} ${round(to.y)}`,
          style: { "--drawn": round(drawn) },
        };
      }
      return parts;
    },
  };
  piece.aim(startingNets);
  piece.settle();
  return piece;
}

export function AtelierOrbit({
  people,
  scale,
  selectedId,
  onSelect,
  inert,
  canPull,
  onPull,
  onPulled,
  bonds,
  hostId,
  spins,
  onLand,
  playing,
}) {
  const { stage, piece, first, handlers, still } = useKinetics({
    create(nets, scale) {
      const orbit = createOrbit(nets, scale);
      // Whoever got the next round is still at the top when you come back.
      if (hostId) orbit.turnTo(people.findIndex(({ id }) => id === hostId));
      return orbit;
    },
    playing,
    nets: people.map((person) => person.netMinor),
    scale,
    canPull: (index) => index >= 0 && canPull(people[index].id),
    onPull: (index, leftMinor) => onPull(people[index].id, leftMinor),
    onPulled,
    onLand: (index) => onLand(people[index].id),
  });
  const tied = bonds.join();
  useEffect(() => piece.tie(tied.split(",")), [piece, tied]);

  const spin = useEffectEvent(() => {
    // Off screen the loop rests, and a spin would never land.
    stage.current.scrollIntoView({ block: "nearest" });
    // Drawn first, so everyone has the same chance wherever the ring started.
    const index = Math.floor(Math.random() * people.length);
    if (!still) return piece.whirl(index);
    piece.turnTo(index);
    onLand(people[index].id);
  });
  useEffect(() => {
    if (spins) spin();
  }, [spins]);

  const { home, radius } = dimensions(people.length);
  const height = heightOf(people.length);
  const top = HUB.y - home - radius - 12;
  return (
    <div
      ref={stage}
      className={styles.piece}
      data-crowd={people.length > 5 || undefined}
      data-throng={people.length > 8 || undefined}
      style={{ aspectRatio: `${DRAWING_WIDTH} / ${height}` }}
      inert={inert}
      {...handlers}
    >
      <svg
        viewBox={`0 0 ${DRAWING_WIDTH} ${height}`}
        className={styles.orbits}
        aria-hidden="true"
      >
        {people.map((person, index) => (
          <circle
            key={person.id}
            data-path=""
            data-part={`path${index}`}
            cx={HUB.x}
            cy={HUB.y}
            {...first[`path${index}`]}
          />
        ))}
        <circle data-home="" cx={HUB.x} cy={HUB.y} r={home} />
        {pairsOf(people.length).map((pair) => (
          <path
            key={pair}
            pathLength="1"
            data-part={`thread${pair}`}
            {...first[`thread${pair}`]}
          />
        ))}
        <path data-needle="" d={`M172 ${top - 12}h16l-8 11z`} />
        {people.map((person, index) => (
          <line
            key={person.id}
            data-part={`arm${index}`}
            x1={HUB.x}
            y1={HUB.y}
            {...first[`arm${index}`]}
          />
        ))}
        <circle data-hub="" cx={HUB.x} cy={HUB.y} r="7" />
      </svg>
      {people.map((person, index) => (
        <Disc
          key={person.id}
          person={person}
          index={index}
          part={first[`disc${index}`]}
          grab="pull"
          data-owed={person.netMinor > 0 || undefined}
          data-pullable={canPull(person.id) || undefined}
          selected={selectedId === person.id}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
