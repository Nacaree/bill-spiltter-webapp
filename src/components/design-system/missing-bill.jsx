import Link from "next/link";
import { BrandMark } from "@/components/ui/brand-mark";
import { MendedPlate } from "./mended-plate";
import system from "./system.module.css";
import styles from "./missing-bill.module.css";

/** The page behind a link that leads nowhere. */
export function MissingBill() {
  return (
    <div className={styles.page}>
      <div className={styles.app}>
        <header className={styles.header}>
          <BrandMark size={29} />
          <span>Bill Splitter</span>
        </header>
        <MendedPlate />
        <div className={styles.words}>
          <h1>This link is broken.</h1>
          <p className={styles.help}>
            It may be missing a piece, or the bill was deleted. Ask whoever
            shared it to send it again.
          </p>
          <Link
            href="/"
            className={`${system.button} ${system.primary} ${styles.action}`}
          >
            Start a new bill
          </Link>
        </div>
      </div>
    </div>
  );
}
