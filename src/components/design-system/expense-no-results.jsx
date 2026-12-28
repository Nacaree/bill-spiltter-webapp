import { DesignButton } from "./primitives";
import { ExpenseNotFoundArt } from "./expense-empty-art";
import styles from "./expenses-showcase.module.css";

/** Offers the way back that applies: clear the words, or leave an empty tab. */
export function ExpenseNoResults({ query, playing, onClearSearch, onShowAll }) {
  const searching = query.trim() !== "";
  return (
    <div className={styles.noResults}>
      <ExpenseNotFoundArt playing={playing} />
      <strong>No expenses found</strong>
      <p>Try another name or show everything.</p>
      <DesignButton
        variant="ghost"
        onClick={searching ? onClearSearch : onShowAll}
      >
        {searching ? "Clear search" : "Show all expenses"}
      </DesignButton>
    </div>
  );
}
