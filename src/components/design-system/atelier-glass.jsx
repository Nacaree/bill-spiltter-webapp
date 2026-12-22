"use client";

import { useId } from "react";
import {
  clamp,
  DRAWING_WIDTH,
  round,
  spring,
  useKinetics,
} from "./atelier-kinetics";
import styles from "./atelier-settle.module.css";

/*
 * Blown glass, joined by one brass pipe. Money you owe is money you are still
 * holding, so your glass stands over the line; whoever is owed has run low.
 * Heights are to scale, so what leaves one glass is what arrives in another.
 */
const HEIGHT = 372;
const TOP = 34;
const EVEN = 166;
const BASE = 286;
const PIPE = 304;
const RANGE = 100;
const SURFACE_STEPS = 12;

const slotWidth = (count) => (DRAWING_WIDTH - 16) / count;
const centre = (index, count) => 8 + slotWidth(count) * (index + 0.5);
const halfWidth = (count) => Math.min(42, slotWidth(count) / 2 - 5);

// Three hands blew these: straight, full in the belly, and narrow in the waist.
const bellies = [0, 0.09, -0.09];
function wall(y, half, index) {
  const down = (y - TOP) / (BASE - TOP);
  const lip = 0.1 * Math.exp(-((y - TOP) ** 2) / 90);
  const belly = bellies[index % 3] * Math.sin(Math.PI * down);
  const curve = Math.min(24, half);
  const under = Math.max(0, y - (BASE - curve));
  const corner = curve - Math.sqrt(Math.max(0, curve ** 2 - under ** 2));
  return half * (1 + lip + belly) - corner;
}
function outline(index, count) {
  const x = centre(index, count);
  const half = halfWidth(count);
  const heights = Array.from(
    { length: 64 },
    (_, step) => BASE - (BASE - TOP) * (1 - step / 63) ** 1.6,
  );
  const side = (sign) =>
    heights.map((y) => `${round(x + sign * wall(y, half, index))} ${round(y)}`);
  return `M${side(-1).join("L")}L${side(1).reverse().join("L")}`;
}

export function createGlass(startingNets, scale) {
  const count = startingNets.length;
  const half = halfWidth(count);
  const levels = startingNets.map(() => ({ at: EVEN, speed: 0 }));
  const leans = startingNets.map(() => ({ at: 0, speed: 0 }));
  const ripples = startingNets.map(() => ({ at: 0, speed: 0 }));
  let targets;
  let held = null;
  let flow = 0;
  let rush = 0;

  const piece = {
    aim(nets) {
      targets = nets.map((net) =>
        scale ? EVEN + RANGE * clamp(net / scale, -1, 1) : EVEN,
      );
    },
    settle() {
      levels.forEach((level, index) =>
        Object.assign(level, { at: targets[index], speed: 0 }),
      );
      for (const wave of [...leans, ...ripples])
        Object.assign(wave, { at: 0, speed: 0 });
    },
    advance(time, step) {
      let moving = 0;
      levels.forEach((level, index) => {
        spring(level, targets[index], 26, 6.4, step);
        moving += Math.abs(level.speed);
        // Rising and falling liquid slops about on its way.
        leans[index].speed +=
          (level.speed * 1.1 * (index % 2 ? 1 : -1) +
            1.6 * Math.sin(time * 0.9 + index * 1.7)) *
          step;
        ripples[index].speed += level.speed * 1.3 * step;
        spring(leans[index], 0, 62, 1.5, step);
        spring(ripples[index], 0, 150, 2.6, step);
      });
      flow += moving * step * 0.9;
      rush += (clamp(moving / 12, 0, 1) - rush) * Math.min(1, step * 8);
    },
    hold(index, point, pulling) {
      held = {
        index,
        x: point.x,
        side: pulling ? Math.sign(targets[index] - EVEN) || 1 : 0,
        offset: pulling ? levels[index].at - point.y : 0,
      };
    },
    // Shake a glass from side to side and it slops.
    drag(point) {
      const push = clamp(point.x - held.x, -14, 14);
      held.x = point.x;
      if (held.index < 0) return;
      leans[held.index].speed += push * 7;
      ripples[held.index].speed += push * 3;
    },
    pull(point) {
      const away = (point.y + held.offset - EVEN) * held.side;
      return (scale * clamp(away, 0, RANGE)) / RANGE;
    },
    release() {
      held = null;
    },
    frame() {
      const parts = {
        flow: {
          style: { "--flow": round(-flow % 24), "--rush": round(rush) },
        },
      };
      levels.forEach((level, index) => {
        const x = centre(index, count);
        const lean = clamp(leans[index].at, -16, 16);
        const ripple = clamp(ripples[index].at, -7, 7);
        const surface = Array.from({ length: SURFACE_STEPS + 1 }, (_, step) => {
          const across = (2 * step) / SURFACE_STEPS - 1;
          const y =
            level.at +
            lean * across +
            ripple * Math.cos(across * Math.PI * 1.5);
          return `${round(x + across * half * 1.2)} ${round(y)}`;
        }).join("L");
        parts[`liquid${index}`] = {
          d: `M${surface}V${BASE + 4}H${round(x - half * 1.2)}Z`,
        };
        parts[`surface${index}`] = { d: `M${surface}` };
        parts[`float${index}`] = {
          style: {
            "--y": round(level.at),
            "--turn": `${round((Math.atan(lean / half) * 180) / Math.PI)}deg`,
          },
        };
      });
      return parts;
    },
  };
  piece.aim(startingNets);
  piece.settle();
  return piece;
}

export function AtelierGlass({
  people,
  scale,
  selectedId,
  onSelect,
  inert,
  canPull,
  onPull,
}) {
  const id = useId();
  const count = people.length;
  const width = slotWidth(count);
  const { stage, first, handlers } = useKinetics({
    create: createGlass,
    nets: people.map((person) => person.netMinor),
    scale,
    canPull: (index) => canPull(people[index].id),
    onPull: (index, leftMinor) => onPull(people[index].id, leftMinor),
  });
  const pipe = `M${round(centre(0, count))} ${PIPE}H${round(centre(count - 1, count))}`;
  return (
    <div
      ref={stage}
      className={styles.piece}
      data-crowd={count > 5 || undefined}
      style={{ aspectRatio: `${DRAWING_WIDTH} / ${HEIGHT}` }}
      inert={inert}
      {...handlers}
    >
      <svg
        viewBox={`0 0 ${DRAWING_WIDTH} ${HEIGHT}`}
        className={styles.glassware}
        aria-hidden="true"
      >
        <linearGradient id={`${id}-round`}>
          <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#12041a" stopOpacity="0.34" />
        </linearGradient>
        <path data-pipe="" d={pipe} />
        <path data-flow="" data-part="flow" d={pipe} {...first.flow} />
        {people.map((person, index) => {
          const x = centre(index, count);
          const shape = outline(index, count);
          const clip = `${id}-glass-${index}`;
          return (
            <g
              key={person.id}
              data-tone={person.tone}
              data-selected={selectedId === person.id || undefined}
            >
              <clipPath id={clip}>
                <path d={shape} />
              </clipPath>
              <path data-stem="" d={`M${round(x)} ${BASE}V${PIPE}`} />
              <path data-back="" d={shape} />
              <g clipPath={`url(#${clip})`}>
                <path
                  data-liquid=""
                  data-part={`liquid${index}`}
                  {...first[`liquid${index}`]}
                />
                <path
                  data-surface=""
                  data-part={`surface${index}`}
                  {...first[`surface${index}`]}
                />
              </g>
              <path d={shape} style={{ fill: `url(#${id}-round)` }} />
              <path data-glass="" d={shape} />
              <ellipse
                data-glass=""
                cx={round(x)}
                cy={TOP}
                rx={round(wall(TOP, halfWidth(count), index))}
                ry="4.5"
              />
              <path
                data-shine=""
                d={`M${round(x - halfWidth(count) * 0.62)} ${TOP + 22}V${BASE - 34}`}
              />
            </g>
          );
        })}
        <path data-even="" d={`M0 ${EVEN}H${DRAWING_WIDTH}`} />
        <text x={DRAWING_WIDTH - 20} y={TOP - 12} textAnchor="end">
          Even at the line
        </text>
      </svg>
      {people.map((person, index) => (
        <button
          key={person.id}
          type="button"
          data-glass-button=""
          data-grab="push"
          data-index={index}
          className={styles.vessel}
          style={{
            "--left": round(centre(index, count) - width / 2),
            "--width": round(width),
          }}
          aria-pressed={selectedId === person.id}
          onClick={() => onSelect(person.id)}
        >
          {canPull(person.id) && (
            <span
              className={styles.float}
              data-part={`float${index}`}
              data-grab="pull"
              data-index={index}
              aria-hidden="true"
              {...first[`float${index}`]}
            />
          )}
          <span className={styles.tag}>
            <strong>{person.label}</strong>{" "}
            {count > 3 ? (
              <>
                <span className={styles.srOnly}>{person.standing}</span>
                {count <= 5 && (
                  <span aria-hidden="true">{person.shortStanding}</span>
                )}
              </>
            ) : (
              <span>{person.standing}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
