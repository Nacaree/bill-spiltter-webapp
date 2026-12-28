"use client";

import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { AnimatedMoney } from "@/components/ui/animated-money";
import { MAX_IMAGE_BYTES } from "@/lib/image-upload";
import { pairsOf } from "./atelier-orbit";
import {
  amountProblem,
  elsewhereText,
  money,
  nameIn,
  readAmount,
} from "./settle-ledger";
import { useDesignReducedMotion } from "./use-design-reduced-motion";
import styles from "./atelier-settle.module.css";

/** Headings follow the outline of whichever page this is on. */
const HeadingLevel = createContext("h2");
const names = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** One sentence on where a balance comes from, like a gallery label. */
function story(person, currentId) {
  const you = person.id === currentId;
  const items = person.entries
    .filter((entry) => entry.shareMinor > 0)
    .map((entry) => entry.description);
  if (!items.length && !person.paidMinor)
    return `${you ? "You don’t" : "They don’t"} have a share of anything yet.`;
  // A long list would bury the amount it explains.
  if (items.length > 3) items.splice(2, Infinity, `${items.length - 2} more`);
  const facts = items.length
    ? [
        `${you ? "Your" : "Their"} share of ${names.format(items)} is ${money(person.shareMinor)}.`,
      ]
    : [];
  if (person.paidMinor)
    facts.push(
      `${you ? "You" : "They"} already paid ${money(person.paidMinor)}.`,
    );
  if (person.sentMinor)
    facts.push(
      `${you ? "You have" : "They have"} sent ${money(person.sentMinor)} since.`,
    );
  if (person.receivedMinor)
    facts.push(
      `${you ? "You have" : "They have"} received ${money(person.receivedMinor)} since.`,
    );
  return facts.join(" ");
}

const pictureTypes = ["image/png", "image/jpeg", "image/webp"];

/** A picture someone chose lives in this tab, and is let go when it is replaced. */
export function useQrPicture(initial = "") {
  const [picture, setPicture] = useState(initial);
  useEffect(() => {
    if (picture.startsWith("blob:")) return () => URL.revokeObjectURL(picture);
  }, [picture]);
  return [picture, setPicture];
}

/** Someone else’s QR to scan or, with `onPlace`, the frame that holds yours. */
function HangingQr({ image, sample, onPlace, onClose }) {
  const reducedMotion = useDesignReducedMotion();
  const close = useRef(null);
  const picker = useRef(null);
  const [problem, setProblem] = useState("");
  const chosen = image && image !== sample;
  useEffect(() => close.current?.focus({ preventScroll: true }), []);

  function place(next) {
    setProblem("");
    onPlace(next);
    // The button that was pressed may be gone now.
    close.current?.focus({ preventScroll: true });
  }
  function choose(event) {
    const [file] = event.target.files;
    event.target.value = "";
    if (!file) return;
    if (!pictureTypes.includes(file.type))
      setProblem("Choose a PNG, JPG or WebP picture.");
    else if (file.size > MAX_IMAGE_BYTES)
      setProblem("That picture is over 10 MB. Try a screenshot of it.");
    else place(URL.createObjectURL(file));
  }

  return (
    <motion.div
      className={styles.qrScene}
      role="group"
      aria-label={onPlace ? "Your payment QR" : "Payment QR"}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion === false ? 0.24 : 0 }}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <motion.div
        className={styles.print}
        initial={
          reducedMotion === false ? { y: "-105%", rotate: -7 } : { y: 0 }
        }
        animate={{ y: 0, rotate: 0 }}
        exit={reducedMotion === false ? { y: "-105%", rotate: 4 } : { y: 0 }}
        transition={
          reducedMotion === false
            ? {
                y: { type: "spring", stiffness: 90, damping: 15 },
                rotate: { type: "spring", stiffness: 38, damping: 4 },
              }
            : { duration: 0 }
        }
      >
        <div data-empty={!image || undefined}>
          {image ? (
            <Image
              unoptimized
              src={image}
              alt={
                !chosen
                  ? "Sample payment QR for Nary Chan"
                  : onPlace
                    ? "Your payment QR"
                    : "Payment QR for Nary Chan"
              }
              width={176}
              height={176}
              onError={() => {
                if (!chosen || !onPlace) return;
                onPlace("");
                setProblem("That picture wouldn’t open. Try another one.");
              }}
            />
          ) : (
            <span className={styles.frame} aria-hidden="true" />
          )}
          <strong>
            {image || !onPlace ? "Nary Chan" : "Your QR goes here"}
          </strong>
          <span>
            {!image
              ? onPlace
                ? "Save it from your bank app first"
                : "One moment…"
              : chosen
                ? onPlace
                  ? "What your group will scan"
                  : "Scan it with your bank app"
                : "ABA · USD · Sample QR"}
          </span>
        </div>
      </motion.div>
      <div className={styles.qrActions}>
        {problem && (
          <p role="alert" className={styles.help} data-error="">
            {problem}
          </p>
        )}
        {onPlace && (
          <>
            <input
              ref={picker}
              type="file"
              hidden
              accept={pictureTypes.join()}
              aria-label="QR picture"
              onChange={choose}
            />
            <button
              type="button"
              className={image ? styles.quiet : styles.action}
              onClick={() => picker.current.click()}
            >
              {image ? "Change" : "Choose picture"}
            </button>
            <button
              type="button"
              className={styles.quiet}
              onClick={() => place(image ? "" : sample)}
            >
              {image ? "Remove" : "Use sample"}
            </button>
          </>
        )}
        <button
          ref={close}
          type="button"
          className={styles.quiet}
          onClick={onClose}
        >
          {onPlace ? (image ? "Done" : "Not now") : "Put it away"}
        </button>
      </div>
    </motion.div>
  );
}

function Counterweight({
  transfer,
  person,
  recordRef,
  draft,
  onDraft,
  onRecord,
  hint,
  children,
}) {
  const id = useId();
  const [error, setError] = useState("");
  const amountMinor = readAmount(draft);
  const total = transfer.amountMinor;
  const moved = Math.min(amountMinor ?? 0, total);
  // Whole dollars along the wire; the last stop is always the exact amount.
  const stops = Math.ceil(total / 100);
  const recording = moved || total;

  function change(value) {
    onDraft(value);
    setError("");
  }
  function submit(event) {
    event.preventDefault();
    // Untouched means all of it, so paying in full stays a single tap.
    const amount = draft === "" ? total : amountMinor;
    const problem = amountProblem(amount, total);
    setError(problem);
    if (problem) document.getElementById(`${id}-amount`)?.focus();
    else onRecord(amount);
  }

  return (
    <form noValidate onSubmit={submit} className={styles.counterweight}>
      <div className={styles.slide}>
        <input
          type="range"
          min={0}
          max={stops}
          step={1}
          value={moved === total ? stops : moved / 100}
          aria-label={
            transfer.sending
              ? `Amount you paid ${person.display_name}`
              : `Amount ${person.display_name} paid you`
          }
          aria-valuetext={`${money(moved)} of ${money(total)}`}
          data-tone={person.tone}
          style={{ "--moved": moved / total }}
          onChange={(event) => {
            const minor = Math.min(Number(event.target.value) * 100, total);
            change(minor ? (minor / 100).toFixed(2) : "");
          }}
        />
        <label htmlFor={`${id}-amount`}>
          <span className={styles.srOnly}>Exact amount (USD)</span>
          <input
            id={`${id}-amount`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={draft}
            aria-invalid={Boolean(error)}
            aria-describedby={`${id}-help`}
            onChange={(event) => change(event.target.value)}
          />
        </label>
      </div>
      <p
        id={`${id}-help`}
        className={styles.help}
        data-error={Boolean(error) || undefined}
      >
        {error ||
          (transfer.sending
            ? `${hint} Pay by bank app or cash first.`
            : `${hint} Record only what has reached you.`)}
      </p>
      <button ref={recordRef} type="submit" className={styles.action}>
        {transfer.sending
          ? `I’ve paid ${money(recording)}`
          : `Record ${money(recording)}`}
      </button>
      {children}
    </form>
  );
}

export const noRound = { hostId: null, treat: "dinner", kept: false };
const treats = [
  { id: "dinner", label: "Dinner", owed: "a dinner" },
  { id: "coffee", label: "Coffee", owed: "a coffee" },
  { id: "day", label: "A day out", owed: "a day out" },
];

/** After the money: everyone owes everyone one, so whose round is it? */
function NextRound({ round, onChange, spinning, onSpin, onKeep, host, mine }) {
  const { hostId, treat, kept } = round;
  const chosen = treats.find((item) => item.id === treat);
  return (
    <>
      <div aria-live="polite" className={styles.verdict}>
        <Label
          title={
            spinning
              ? "Round it goes…"
              : !hostId
                ? "All paid. Now you owe each other."
                : kept
                  ? `${mine ? "You owe" : `${host} owes`} everyone ${chosen.owed}.`
                  : `Next one’s on ${mine ? "you" : host}.`
          }
        >
          {spinning
            ? "Whoever stops at the top gets the next one."
            : !hostId
              ? "No amounts this time, just a good excuse to see each other again."
              : kept
                ? "It stays with the group until you’re all back at the table."
                : "What are you all getting together for?"}
        </Label>
      </div>
      {hostId && !kept && (
        <div
          className={styles.treats}
          role="group"
          aria-label="What the next one is"
        >
          {treats.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === treat}
              onClick={() => onChange({ treat: item.id })}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      <div className={styles.roundActions}>
        {/* One button throughout, so focus never drops as the round moves on. */}
        <button
          type="button"
          className={kept ? styles.quiet : styles.action}
          aria-disabled={spinning || undefined}
          onClick={() => {
            if (spinning) return;
            if (hostId && !kept) onKeep(chosen.owed);
            else onSpin();
          }}
        >
          {spinning
            ? "Spinning…"
            : kept
              ? "Spin again"
              : hostId
                ? "Keep the promise"
                : "See whose round is next"}
        </button>
        {hostId && !kept && (
          <button type="button" className={styles.quiet} onClick={onSpin}>
            Spin again
          </button>
        )}
      </div>
    </>
  );
}

/** Every payment on the bill, folded away under whatever comes next. */
function Payments({ demo }) {
  if (!demo.settlements.length) return null;
  const name = (id) => nameIn(demo.balances, id);
  return (
    <details className={styles.payments}>
      <summary>What got paid</summary>
      <ul className={styles.record}>
        {demo.settlements.map((payment) => {
          const { from_participant_id: from, to_participant_id: to } = payment;
          return (
            <li key={payment.id}>
              <span>
                {from === demo.currentId ? "You" : name(from)} paid{" "}
                {to === demo.currentId ? "you" : name(to)}
                <small>{payment.when}</small>
              </span>
              <span>{money(payment.amount_minor)}</span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Label({ title, amountMinor, children }) {
  const level = useContext(HeadingLevel);
  return (
    <>
      {createElement(level, { className: styles.title }, title)}
      {amountMinor !== undefined && (
        <strong className={styles.figure}>
          <AnimatedMoney amountMinor={amountMinor} />
        </strong>
      )}
      <p className={styles.story}>{children}</p>
    </>
  );
}

/**
 * The Atelier screen around any one sculpture. The sculpture shows the balances,
 * picks a person, and may let someone be pulled towards even to pay.
 *
 * `demo` is a `describeSettling` view plus `record(transfer, amountMinor)`.
 * `round` is whose turn is next; the owner of the screen keeps it, so it is
 * still there after a look at another tab. `start` replaces "even" on a bill
 * with nothing to settle: { title, text, action, onAction }.
 */
export function AtelierSettle({
  demo,
  ownerQr,
  hasOwnerQr = Boolean(ownerQr),
  sampleQr,
  onOwnerQr,
  round,
  onRound,
  onPromise,
  start,
  Sculpture,
  hint,
  gathers = false,
  playing = true,
  headingLevel = "h2",
}) {
  const reducedMotion = useDesignReducedMotion();
  const [chosenId, setChosenId] = useState(null);
  const [draft, setDraft] = useState("");
  const [showingQr, setShowingQr] = useState(false);
  // Only the ride belongs here. Leaving halfway through just calls it off.
  const [spins, setSpins] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const qrButton = useRef(null);
  const recordButton = useRef(null);

  const { currentId, me, mine } = demo;
  const selectedId = chosenId ?? mine[0]?.otherId ?? currentId;
  const selected = demo.balances.find((person) => person.id === selectedId);
  const transfer = mine.find((item) => item.otherId === selectedId);
  const isMe = selectedId === currentId;
  const nameOf = (id) => nameIn(demo.balances, id);
  const everyoneEven = demo.settled && !demo.elsewhere.length;
  // The money is finished, so what is left is owed in dinners.
  const gathering = gathers && everyoneEven && !start;
  const isOwner = me.is_creator;

  // The sculpture previews the payment while the bead is still moving.
  const moved = transfer
    ? Math.min(readAmount(draft) ?? 0, transfer.amountMinor)
    : 0;
  const preview = moved ? demo.after(transfer, moved) : demo.balances;
  const people = preview.map((person) => ({
    ...person,
    label: person.id === currentId ? "You" : person.display_name,
    standing: gathering
      ? person.id === currentId
        ? "owe them one"
        : "owes you one"
      : person.netMinor === 0
        ? // Even is something you reach, not where a new bill begins.
          !start && "even"
        : `${person.id === currentId ? (person.netMinor > 0 ? "get" : "owe") : person.netMinor > 0 ? "gets" : "owes"} ${money(person.netMinor)}`,
    shortStanding: person.netMinor
      ? `${person.netMinor > 0 ? "+" : "−"}${money(person.netMinor)}`
      : "even",
  }));
  const outstanding = preview.reduce(
    (sum, person) => sum + Math.max(0, person.netMinor),
    0,
  );

  const level = demo.startingMinor ? 1 - outstanding / demo.startingMinor : 1;

  function offer(hostId) {
    setSpinning(false);
    onRound({ ...round, hostId, kept: false });
  }
  function spin() {
    setSpins(spins + 1);
    setSpinning(true);
    onRound({ ...round, hostId: null, kept: false });
  }
  function choose(id) {
    setChosenId(id);
    setDraft("");
  }
  const seat = (id) => demo.balances.findIndex((person) => person.id === id);
  const bonds = start
    ? []
    : everyoneEven
      ? pairsOf(demo.balances.length)
      : demo.settlements.map((item) =>
          [seat(item.from_participant_id), seat(item.to_participant_id)]
            .sort((a, b) => a - b)
            .join("-"),
        );

  // Pulling on yourself works too, when there is only one person it could mean.
  const pullable = (id) =>
    mine.find((item) => item.otherId === id) ??
    (id === currentId && mine.length === 1 ? mine[0] : undefined);
  function pull(id, leftMinor) {
    const item = pullable(id);
    const net = demo.balances.find((person) => person.id === id).netMinor;
    // Whole dollars as it moves; close to home counts as all of it.
    const pulled = Math.round((Math.abs(net) - leftMinor) / 100) * 100;
    const amount =
      pulled > item.amountMinor - 100 ? item.amountMinor : Math.max(0, pulled);
    setChosenId(item.otherId);
    setDraft(amount ? (amount / 100).toFixed(2) : "");
  }
  function putAway() {
    setShowingQr(false);
    qrButton.current?.focus({ preventScroll: true });
  }
  const qrToggle = (label) => (
    <button
      ref={qrButton}
      type="button"
      className={styles.quiet}
      aria-expanded={showingQr}
      onClick={() => (showingQr ? putAway() : setShowingQr(true))}
    >
      {label}
    </button>
  );

  const ownQrLabel = hasOwnerQr ? "Your QR" : "Add your QR";

  return (
    <HeadingLevel value={headingLevel}>
      <div className={styles.atelier}>
        <div
          className={styles.stage}
          data-gathering={gathering || undefined}
          style={{ "--level": level.toFixed(2) }}
        >
          <Sculpture
            people={people}
            scale={demo.scale}
            selectedId={gathering ? round.hostId : selectedId}
            onSelect={
              gathering ? (hostId) => !spinning && offer(hostId) : choose
            }
            hostId={gathering ? round.hostId : null}
            inert={showingQr}
            playing={playing}
            canPull={(id) => Boolean(pullable(id))}
            onPull={pull}
            // Pulled in, but not on the bill yet: show the button that does it.
            onPulled={() =>
              recordButton.current?.scrollIntoView({
                block: "nearest",
                behavior: reducedMotion === false ? "smooth" : "instant",
              })
            }
            bonds={bonds}
            spins={spins}
            onLand={(hostId) => gathering && offer(hostId)}
          />
          <AnimatePresence>
            {showingQr && (
              <HangingQr
                image={ownerQr}
                sample={sampleQr}
                onPlace={isOwner ? onOwnerQr : undefined}
                onClose={putAway}
              />
            )}
          </AnimatePresence>
        </div>

        <div
          role="group"
          className={styles.label}
          aria-label="Selected balance"
        >
          {gathering ? (
            <NextRound
              round={round}
              onChange={(change) => onRound({ ...round, ...change })}
              spinning={spinning}
              onSpin={spin}
              onKeep={(owed) => {
                onRound({ ...round, kept: true });
                onPromise?.(round.hostId, owed);
              }}
              host={round.hostId && nameOf(round.hostId)}
              mine={round.hostId === currentId}
            />
          ) : transfer ? (
            <>
              <Label
                title={
                  transfer.sending
                    ? `You owe ${nameOf(selectedId)}`
                    : `${nameOf(selectedId)} owes you`
                }
                amountMinor={transfer.amountMinor - moved}
              >
                {story(transfer.sending ? me : selected, currentId)}
              </Label>
              <Counterweight
                key={`${selectedId}-${transfer.amountMinor}`}
                transfer={transfer}
                person={selected}
                recordRef={recordButton}
                hint={hint}
                draft={draft}
                onDraft={setDraft}
                onRecord={(amount) => {
                  demo.record(transfer, amount);
                  setDraft("");
                  setShowingQr(false);
                  setSpinning(false);
                  onRound(noRound);
                  // Part paid stays on this person; paid up moves to the next.
                  if (amount === transfer.amountMinor) setChosenId(null);
                }}
              >
                {transfer.sending &&
                  selected.is_creator &&
                  hasOwnerQr &&
                  qrToggle(`Show ${nameOf(selectedId)}’s QR`)}
                {!transfer.sending && isOwner && qrToggle(ownQrLabel)}
              </Counterweight>
            </>
          ) : isMe && !demo.settled ? (
            <>
              <Label
                title={me.netMinor > 0 ? "You’re owed" : "You owe"}
                amountMinor={Math.abs(me.netMinor)}
              >
                {story(me, currentId)}
              </Label>
              {isOwner && qrToggle(ownQrLabel)}
            </>
          ) : isMe && start ? (
            <>
              <Label title={start.title}>{start.text}</Label>
              <button
                type="button"
                className={styles.action}
                onClick={start.onAction}
              >
                {start.action}
              </button>
            </>
          ) : isMe ? (
            <Label title={everyoneEven ? "Everyone’s even." : "You’re even."}>
              {elsewhereText(demo) ||
                "Nothing left to pay. The bill is in balance."}
            </Label>
          ) : selected.netMinor === 0 ? (
            <Label title={`${nameOf(selectedId)} is even.`}>
              {story(selected, currentId)}
            </Label>
          ) : (
            <Label
              title={
                selected.netMinor > 0
                  ? `${nameOf(selectedId)} is owed`
                  : `${nameOf(selectedId)} owes`
              }
              amountMinor={Math.abs(selected.netMinor)}
            >
              {story(selected, currentId)}
            </Label>
          )}
          <Payments demo={demo} />
        </div>
      </div>
    </HeadingLevel>
  );
}
