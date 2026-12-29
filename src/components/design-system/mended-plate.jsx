"use client";

import { useId } from "react";
import { DRAWING_WIDTH, useKinetics } from "./atelier-kinetics";
import { createPlate, plate } from "./mended-plate-physics";
import styles from "./missing-bill.module.css";

const { x, y, r, height, shards } = plate;
const arcs = Array.from({ length: 11 }, (_, index) => 34 + index * 21);

/** 404 on a plate mended with gold. Tap to break it, or pull a shard away. */
export function MendedPlate() {
  const id = useId();
  const { stage, piece, first, handlers, still } = useKinetics({
    create: createPlate,
    nets: [0],
    scale: 0,
  });
  const shard = (index) => `url(#${id}shard${index})`;
  const rim = `url(#${id}rim)`;
  return (
    <div
      ref={stage}
      className={styles.art}
      style={{ aspectRatio: `${DRAWING_WIDTH} / ${height}` }}
      {...handlers}
    >
      <p className="sr-only">404: Page not found</p>
      <svg viewBox={`0 0 ${DRAWING_WIDTH} ${height}`} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}glaze`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#e9def4" />
          </linearGradient>
          <clipPath id={`${id}rim`}>
            <circle cx={x} cy={y} r={r} />
          </clipPath>
          {shards.map(({ d }, index) => (
            <clipPath key={index} id={`${id}shard${index}`}>
              <path d={d} />
            </clipPath>
          ))}
        </defs>
        <g className={styles.arcs}>
          {arcs.map((radius) => (
            <circle key={radius} cx="366" cy="26" r={radius} />
          ))}
        </g>
        {shards.map((_, index) => (
          <g
            key={index}
            className={styles.shadow}
            data-part={`shadow${index}`}
            {...first[`shadow${index}`]}
          >
            <circle cx={x} cy={y} r={r} clipPath={shard(index)} />
          </g>
        ))}
        {/* Every shard is the whole plate, cut to shape. */}
        {shards.map(({ d }, index) => (
          <g
            key={index}
            data-part={`shard${index}`}
            {...first[`shard${index}`]}
          >
            <g className={styles.china} clipPath={shard(index)}>
              <circle cx={x} cy={y} r={r} fill={`url(#${id}glaze)`} />
              <circle data-line="" cx={x} cy={y} r={r - 7} />
              <circle data-line="well" cx={x} cy={y} r={r - 21} />
              <text x={x} y={y + 27}>
                404
              </text>
            </g>
            <path className={styles.gold} clipPath={rim} d={d} />
          </g>
        ))}
        <g className={styles.glint} data-part="glint" {...first.glint}>
          {shards.map(({ d }, index) => (
            <path key={index} clipPath={rim} d={d} />
          ))}
        </g>
      </svg>
      {!still && (
        <button
          type="button"
          className={styles.reach}
          aria-label="Break the plate"
          onClick={piece.crack}
        />
      )}
    </div>
  );
}
