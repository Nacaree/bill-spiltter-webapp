"use client";

import { useState } from "react";
import { AnimatedMoney } from "@/components/ui/animated-money";
import { cn } from "@/lib/cn";
import { DesignButton } from "./primitives";
import { GuidedReview } from "./receipt-review-guided";
import {
  Avatar,
  AvatarStack,
  Confirmed,
  ConfirmBar,
  CURRENCY,
  DetailsRow,
  ItemEditor,
  MatchStatus,
  money,
  people,
  PeopleToggles,
  personById,
  PhoneHeader,
  PhotoChip,
  ShareList,
  unitMinor,
  useReviewDraft,
} from "./receipt-review-parts";
import styles from "./receipt-review-concepts.module.css";

/* 1 · Printed paper: the receipt itself is the editor. */
function PaperConcept({ draft }) {
  const [editing, setEditing] = useState(null);
  return (
    <>
      <PhoneHeader
        eyebrow="LOOKING GOOD"
        title="Check the receipt."
        caption="Tap a line to fix it. Tap a face to share it."
      />
      <div className={styles.body}>
        <PhotoChip />
        <div className={styles.paper}>
          <div className={styles.paperHead}>
            <strong>MALIS</strong>
            <span>PHNOM PENH · 29 OCT 2026</span>
          </div>
          <ul className={styles.paperItems}>
            {draft.rows.map((item) =>
              editing === item.id ? (
                <li key={item.id}>
                  <ItemEditor
                    draft={draft}
                    item={item}
                    onDone={() => setEditing(null)}
                  />
                </li>
              ) : (
                <li key={item.id} className={styles.paperRow}>
                  <button
                    type="button"
                    className={cn(
                      styles.paperLine,
                      item.invalid && styles.invalid,
                    )}
                    onClick={() => setEditing(item.id)}
                    aria-label={`Edit ${item.name || "new item"}, ${money(item.totalMinor)}`}
                  >
                    <span>
                      {item.quantity > 1 && <em>{item.quantity}×</em>}
                      {item.name || "New item"}
                    </span>
                    <span className={styles.leader} aria-hidden="true" />
                    <strong>{money(item.totalMinor)}</strong>
                  </button>
                  <PeopleToggles draft={draft} item={item} compact />
                </li>
              ),
            )}
          </ul>
          <button
            type="button"
            className={styles.addLine}
            onClick={() => setEditing(draft.add())}
          >
            + Add a line
          </button>
          <dl className={styles.paperTotals}>
            <div>
              <dt>Tax, service & discount</dt>
              <dd>None</dd>
            </div>
            <div className={styles.paperTotal}>
              <dt>TOTAL USD</dt>
              <dd>{money(draft.totalMinor)}</dd>
            </div>
          </dl>
          <MatchStatus draft={draft} />
        </div>
        <DetailsRow draft={draft} />
        <section className={styles.sharesBlock} aria-label="Shares">
          <h5>Who pays what</h5>
          <ShareList draft={draft} />
        </section>
      </div>
      <ConfirmBar draft={draft} />
    </>
  );
}

/* 2 · Who had what: pick a person, then tap what they had. */
function PersonConcept({ draft }) {
  const [selected, setSelected] = useState(people[0].id);
  const [editing, setEditing] = useState(null);
  const person = personById(selected);
  const assigned = draft.rows.length - draft.unassigned;
  return (
    <>
      <PhoneHeader
        eyebrow="WHO HAD WHAT"
        title="Split it together."
        caption="Choose a person, then tap everything they shared."
      />
      <div className={styles.body}>
        <div
          className={styles.personTabs}
          role="group"
          aria-label="Choose a person"
        >
          {people.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected === item.id}
              onClick={() => setSelected(item.id)}
            >
              <Avatar person={item} size="large" />
              <span>{item.name}</span>
              <small>{money(draft.shares.get(item.id))}</small>
            </button>
          ))}
        </div>
        <div className={styles.personHero}>
          <span>{person.name}’s share</span>
          <strong>
            <AnimatedMoney
              amountMinor={draft.shares.get(person.id)}
              currency={CURRENCY}
            />
          </strong>
          <div
            className={styles.progress}
            role="progressbar"
            aria-label="Items with someone assigned"
            aria-valuemin={0}
            aria-valuemax={draft.rows.length}
            aria-valuenow={assigned}
          >
            <span
              style={{
                width: `${draft.rows.length ? (assigned / draft.rows.length) * 100 : 0}%`,
              }}
            />
          </div>
          <small>
            {assigned} of {draft.rows.length} items have someone
          </small>
        </div>
        <ul className={styles.pickList}>
          {draft.rows.map((item) => {
            const on = item.peopleIds.includes(person.id);
            const each = item.peopleIds.length
              ? Math.floor(item.totalMinor / item.peopleIds.length)
              : 0;
            return (
              <li key={item.id} className={cn(on && styles.picked)}>
                {editing === item.id ? (
                  <ItemEditor
                    draft={draft}
                    item={item}
                    onDone={() => setEditing(null)}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      className={styles.pickButton}
                      aria-pressed={on}
                      onClick={() => draft.togglePerson(item.id, person.id)}
                    >
                      <span className={styles.pickCheck} aria-hidden="true">
                        {on ? "✓" : ""}
                      </span>
                      <span className={styles.pickCopy}>
                        <strong>{item.name || "New item"}</strong>
                        <small>
                          {item.peopleIds.length
                            ? `${item.peopleIds.length} sharing · about ${money(each)} each`
                            : "Nobody yet"}
                        </small>
                      </span>
                      <span className={styles.pickAmount}>
                        {money(item.totalMinor)}
                        <AvatarStack ids={item.peopleIds} />
                      </span>
                    </button>
                    <button
                      type="button"
                      className={styles.pickEdit}
                      onClick={() => setEditing(item.id)}
                    >
                      Edit<span className={styles.srOnly}> {item.name}</span>
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className={styles.addLine}
          onClick={() => setEditing(draft.add())}
        >
          + Add an item
        </button>
        <MatchStatus draft={draft} />
        <DetailsRow draft={draft} />
      </div>
      <ConfirmBar draft={draft} />
    </>
  );
}

/* 3 · Amethyst summary: total first, then a calm Screen 2 ledger. */
function SummaryConcept({ draft }) {
  const [editing, setEditing] = useState(null);
  return (
    <>
      <PhoneHeader eyebrow="READY TO ADD" title="Malis Phnom Penh" />
      <div className={styles.body}>
        <div className={styles.hero}>
          <div className={styles.heroTop}>
            <span>Receipt total</span>
            <span>USD</span>
          </div>
          <strong className={styles.heroNumber}>
            <AnimatedMoney amountMinor={draft.totalMinor} currency={CURRENCY} />
          </strong>
          <MatchStatus draft={draft} tone="dark" />
          <DetailsRow draft={draft} tone="dark" />
        </div>
        <div className={styles.ledgerHeading}>
          <h5>Items</h5>
          <button
            type="button"
            className={styles.textAction}
            onClick={() => setEditing(draft.add())}
          >
            + Add
          </button>
        </div>
        <ul className={styles.ledger}>
          {draft.rows.map((item) => (
            <li key={item.id}>
              {editing === item.id ? (
                <ItemEditor
                  draft={draft}
                  item={item}
                  onDone={() => setEditing(null)}
                />
              ) : (
                <button
                  type="button"
                  className={cn(
                    styles.ledgerRow,
                    item.invalid && styles.invalid,
                  )}
                  onClick={() => setEditing(item.id)}
                >
                  <span className={styles.ledgerCopy}>
                    <strong>{item.name || "New item"}</strong>
                    <small>
                      {item.quantity} × {money(unitMinor(item.price) ?? 0)}
                    </small>
                  </span>
                  <span className={styles.ledgerAmount}>
                    <strong>{money(item.totalMinor)}</strong>
                    {item.peopleIds.length ? (
                      <AvatarStack ids={item.peopleIds} />
                    ) : (
                      <small className={styles.needsPerson}>Add people</small>
                    )}
                  </span>
                </button>
              )}
            </li>
          ))}
        </ul>
        <section aria-label="Shares">
          <h5 className={styles.sectionTitle}>Shares</h5>
          <ul className={styles.shareCards}>
            {people.map((person) => (
              <li key={person.id}>
                <Avatar person={person} />
                <span>{person.name}</span>
                <strong>
                  <AnimatedMoney
                    amountMinor={draft.shares.get(person.id)}
                    currency={CURRENCY}
                  />
                </strong>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <ConfirmBar draft={draft} />
    </>
  );
}

const concepts = [
  {
    id: "paper",
    name: "Printed paper",
    description:
      "The scanned receipt becomes Atelier’s torn paper. Fix a line in place and tap faces to share it.",
    Concept: PaperConcept,
  },
  {
    id: "person",
    name: "Who had what",
    description:
      "Person first: choose someone, tap what they shared, and watch their share roll.",
    Concept: PersonConcept,
  },
  {
    id: "summary",
    name: "Amethyst summary",
    description:
      "A balance-card total up top, then Screen 2’s calm ledger rows and share cards.",
    Concept: SummaryConcept,
  },
];

function ConceptCard({ concept, index }) {
  const draft = useReviewDraft();
  const { Concept } = concept;
  return (
    <figure className={styles.option}>
      <figcaption className={styles.caption}>
        <span className={styles.optionNumber}>0{index + 1}</span>
        <h3>{concept.name}</h3>
        <p>{concept.description}</p>
      </figcaption>
      <section
        className={styles.phone}
        aria-label={`${concept.name} review preview`}
      >
        {draft.confirmed ? (
          <>
            <PhoneHeader eyebrow="DONE" title="Added to the bill." />
            <Confirmed draft={draft} />
          </>
        ) : (
          <Concept draft={draft} />
        )}
      </section>
      <DesignButton
        variant="ghost"
        icon="replay"
        className={styles.reset}
        onClick={draft.reset}
      >
        Reset sample
      </DesignButton>
    </figure>
  );
}

export function ReceiptReviewConcepts() {
  return (
    <div className={styles.showcase}>
      <div className={styles.intro}>
        <span className={styles.explorationLabel}>
          FOUR PREMIUM REVIEWS · LOCAL SAMPLE RECEIPTS
        </span>
        <p>
          Each preview is fully local: edit a line, change who shared it, switch
          the payer and add the expense. Option 04 adds every field the app
          needs. Nothing is saved or sent.
        </p>
      </div>
      <GuidedReview />
      <div className={styles.gallery}>
        {concepts.map((concept, index) => (
          <ConceptCard key={concept.id} concept={concept} index={index} />
        ))}
      </div>
    </div>
  );
}
