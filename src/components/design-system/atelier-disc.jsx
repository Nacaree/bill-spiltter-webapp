import { round } from "./atelier-kinetics";
import styles from "./atelier-settle.module.css";

/** Where a disc sits, in drawing units. The stylesheet scales it to the stage. */
export const discPart = ({ x, y }, radius, cut = "50%") => ({
  style: {
    "--x": round(x),
    "--y": round(y),
    "--r": round(radius),
    "--cut": cut,
  },
});

/** A person as an enamel disc. `grab` is what dragging it does. */
export function Disc({
  person,
  index,
  part,
  grab,
  selected,
  onSelect,
  ...props
}) {
  return (
    <button
      type="button"
      data-part={`disc${index}`}
      data-grab={grab}
      data-index={index}
      data-tone={person.tone}
      className={styles.disc}
      aria-pressed={selected}
      onClick={() => onSelect(person.id)}
      {...props}
      {...part}
    >
      <span className={styles.enamel} aria-hidden="true">
        {person.initials}
      </span>
      <span className={styles.tag}>
        <strong>{person.label}</strong>{" "}
        {person.standing && <span>{person.standing}</span>}
      </span>
    </button>
  );
}
