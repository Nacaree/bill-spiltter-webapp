"use client";

import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AnimatedMoney } from "@/components/ui/animated-money";
import { cn } from "@/lib/cn";
import { AtelierGlass } from "./atelier-glass";
import { AtelierMobile } from "./atelier-mobile";
import { AtelierOrbit } from "./atelier-orbit";
import { AtelierSettle, noRound, useQrPicture } from "./atelier-settle";
import { DesignBalanceContours } from "./balance-contours";
import { Check } from "./icons/animate-ui/check";
import { ArrowRight } from "./icons/animate-ui/arrow-right";
import { motionTiming, motionTransition } from "./motion-tokens";
import { DesignButton } from "./primitives";
import {
  Avatar,
  Chevron,
  Details,
  PaymentQr,
  Phone,
  RecordForm,
  useSampleQr,
  useSettleDemo,
} from "./settle-parts";
import { elsewhereText, money } from "./settle-ledger";
import { nameOf, personById, tableSizes } from "./settle-tables";
import { useDesignReducedMotion } from "./use-design-reduced-motion";
import styles from "./settle-concepts.module.css";

const names = new Intl.ListFormat("en-GB", { type: "conjunction" });
const canShowQr = (transfer) =>
  transfer.sending && personById(transfer.toParticipantId).is_creator;

function DrawnCheck({ size }) {
  const reducedMotion = useDesignReducedMotion();
  return (
    <span className={styles.check} aria-hidden="true">
      <Check size={size} animate={reducedMotion === false} />
    </span>
  );
}

function settledSummary(demo) {
  const people = names.format(demo.others.map(nameOf));
  return demo.me.receivedMinor
    ? `${money(demo.paidMinor)} collected from ${people}.`
    : `${money(demo.paidMinor)} paid to ${people}.`;
}

/* 2 · Balance first: Overview's card carries on here, then one row per person. */
function PersonRow({ demo, transfer, qr, startOpen }) {
  const id = useId();
  const [open, setOpen] = useState(startOpen);
  const reducedMotion = useDesignReducedMotion();
  return (
    <li className={styles.person}>
      <button
        type="button"
        className={styles.personButton}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Avatar id={transfer.otherId} />
        <span className={styles.personCopy}>
          <strong>{nameOf(transfer.otherId)}</strong>
          <small>{transfer.sending ? "You owe" : "Owes you"}</small>
        </span>
        <strong className={styles.personAmount}>
          {money(transfer.amountMinor)}
        </strong>
        <Chevron />
      </button>
      <div id={id}>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              className={styles.reveal}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={motionTransition(
                reducedMotion !== false,
                motionTiming.reveal,
              )}
            >
              <div className={styles.personBody}>
                {canShowQr(transfer) && <PaymentQr image={qr} />}
                <RecordForm
                  key={transfer.amountMinor}
                  demo={demo}
                  transfer={transfer}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </li>
  );
}

function BalanceConcept({ demo, qr }) {
  const owed = demo.me.netMinor > 0;
  const verb = owed ? "collected" : "paid";
  return (
    <>
      <div className={styles.balanceCard}>
        <DesignBalanceContours />
        {demo.settled ? (
          <>
            <DrawnCheck size={26} />
            <p className={styles.cardSettled}>You’re all settled</p>
            <p className={styles.cardCaption}>
              {settledSummary(demo)} {elsewhereText(demo)}
            </p>
          </>
        ) : (
          <>
            <p className={styles.cardLabel}>
              {owed ? "You’re owed" : "You owe"}
            </p>
            <strong className={styles.cardNumber}>
              <AnimatedMoney amountMinor={Math.abs(demo.me.netMinor)} />
            </strong>
            <div
              className={styles.progress}
              role="progressbar"
              aria-label={owed ? "Collected so far" : "Paid so far"}
              aria-valuemin={0}
              aria-valuemax={demo.totalMinor}
              aria-valuenow={demo.paidMinor}
              aria-valuetext={`${money(demo.paidMinor)} of ${money(demo.totalMinor)}`}
            >
              <span
                style={{
                  transform: `scaleX(${demo.paidMinor / demo.totalMinor})`,
                }}
              />
            </div>
            <p className={styles.cardCaption}>
              {money(demo.paidMinor)} of {money(demo.totalMinor)} {verb}
            </p>
          </>
        )}
      </div>
      {!demo.settled && (
        <section>
          <h5 className={styles.sectionTitle}>
            {owed ? "Who owes you" : "Who to pay"}
          </h5>
          <ul className={styles.people}>
            {demo.mine.map((transfer) => (
              <PersonRow
                key={transfer.otherId}
                demo={demo}
                transfer={transfer}
                qr={qr}
                startOpen={transfer.sending}
              />
            ))}
          </ul>
        </section>
      )}
      <Details demo={demo} qr={qr} />
    </>
  );
}

/* 3 · Payment slips: one torn slip per payment, stamped in place once paid. */
function Route({ from, to, currentId }) {
  const label = (id) => (id === currentId ? "You" : nameOf(id));
  return (
    <div className={styles.route}>
      <span>
        <Avatar id={from} />
        {label(from)}
      </span>
      <span className={styles.routeLine}>
        <span className={styles.srOnly}>
          {from === currentId ? "pay" : "pays"}
        </span>
        <ArrowRight size={18} animate={false} aria-hidden="true" />
      </span>
      <span>
        <Avatar id={to} />
        {label(to)}
      </span>
    </div>
  );
}

function OpenSlip({ demo, transfer, qr }) {
  const [open, setOpen] = useState(false);
  return (
    <li className={styles.slip}>
      <div className={styles.slipTop}>
        <Route
          from={transfer.fromParticipantId}
          to={transfer.toParticipantId}
          currentId={demo.currentId}
        />
        <strong className={styles.slipAmount}>
          <AnimatedMoney amountMinor={transfer.amountMinor} />
        </strong>
      </div>
      <div className={styles.stub}>
        {open ? (
          <>
            {canShowQr(transfer) && <PaymentQr image={qr} />}
            <RecordForm
              key={transfer.amountMinor}
              demo={demo}
              transfer={transfer}
              onCancel={() => setOpen(false)}
            />
          </>
        ) : (
          <DesignButton
            variant={transfer.sending ? "primary" : "secondary"}
            icon={transfer.sending ? "arrow" : "check"}
            iconPosition={transfer.sending ? "end" : "start"}
            className={styles.full}
            onClick={() => setOpen(true)}
          >
            {transfer.sending
              ? `Pay ${nameOf(transfer.otherId)}`
              : `${nameOf(transfer.otherId)} paid me`}
          </DesignButton>
        )}
      </div>
    </li>
  );
}

function PaidSlip({ demo, payment }) {
  return (
    <li className={cn(styles.slip, styles.slipPaid)}>
      <div className={styles.slipTop}>
        <Route
          from={payment.from_participant_id}
          to={payment.to_participant_id}
          currentId={demo.currentId}
        />
        <strong className={styles.slipAmount}>
          {money(payment.amount_minor)}
        </strong>
        <span className={styles.stamp} data-fresh={payment.fresh || undefined}>
          Paid
        </span>
      </div>
      <p className={styles.stub}>Recorded · {payment.when}</p>
    </li>
  );
}

function SlipsConcept({ demo, qr }) {
  const owed = demo.me.netMinor > 0;
  if (demo.settled)
    return (
      <>
        <div className={cn(styles.slip, styles.closing)}>
          <div className={styles.slipTop}>
            <strong className={styles.closingTitle}>You’re all settled</strong>
            <p>Weekend dinner</p>
            <dl className={styles.sum}>
              {demo.paid.map((payment) => (
                <div key={payment.id}>
                  <dt>
                    {payment.from_participant_id === demo.currentId
                      ? `You paid ${nameOf(payment.otherId)}`
                      : `${nameOf(payment.otherId)} paid you`}
                  </dt>
                  <dd>{money(payment.amount_minor)}</dd>
                </div>
              ))}
              <div>
                <dt>Total</dt>
                <dd>{money(demo.paidMinor)}</dd>
              </div>
            </dl>
            <span
              className={styles.stamp}
              data-fresh={demo.paid.some((item) => item.fresh) || undefined}
            >
              Paid in full
            </span>
          </div>
          <p className={styles.stub}>
            {demo.elsewhere.length
              ? elsewhereText(demo)
              : "Everyone in the group is square."}
          </p>
        </div>
        <Details demo={demo} qr={qr} />
      </>
    );
  return (
    <>
      <div className={styles.plainTotal}>
        <span>{owed ? "You’re owed" : "You owe"}</span>
        <strong>
          <AnimatedMoney amountMinor={Math.abs(demo.me.netMinor)} />
        </strong>
      </div>
      <ul className={styles.slips} aria-label="Payment slips">
        {demo.others.flatMap((id) => [
          ...demo.mine
            .filter((item) => item.otherId === id)
            .map((transfer) => (
              <OpenSlip
                key={`open-${id}-${transfer.amountMinor}`}
                demo={demo}
                transfer={transfer}
                qr={qr}
              />
            )),
          ...demo.paid
            .filter((item) => item.otherId === id)
            .map((payment) => (
              <PaidSlip key={payment.id} demo={demo} payment={payment} />
            )),
        ])}
      </ul>
      <Details demo={demo} qr={qr} />
    </>
  );
}

/* 4 · One at a time: a single payment has the whole screen. */
function FocusConcept({ demo, qr }) {
  const reducedMotion = useDesignReducedMotion();
  const [chosenId, setChosenId] = useState(null);
  const transfer =
    demo.mine.find((item) => item.otherId === chosenId) ?? demo.mine[0];
  const waiting = new Set(demo.mine.map((item) => item.otherId));
  const done = demo.others.length - waiting.size;
  const next =
    demo.mine.length > 1
      ? demo.mine[(demo.mine.indexOf(transfer) + 1) % demo.mine.length]
      : null;
  const step = transfer?.otherId ?? "done";
  return (
    <>
      <div className={styles.stage}>
        {demo.others.length > 1 && (
          <div className={styles.steps}>
            <div aria-hidden="true">
              {demo.others.map((id) => (
                <span
                  key={id}
                  data-state={
                    !waiting.has(id) ? "done" : id === step ? "now" : "next"
                  }
                />
              ))}
            </div>
            <p>
              {done} of {demo.others.length} settled
            </p>
          </div>
        )}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            className={styles.moment}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={motionTransition(reducedMotion !== false)}
          >
            {transfer ? (
              <>
                {canShowQr(transfer) ? (
                  <PaymentQr image={qr} large />
                ) : (
                  <Avatar id={transfer.otherId} size="large" />
                )}
                <p className={styles.momentLabel}>
                  {transfer.sending
                    ? `You owe ${nameOf(transfer.otherId)}`
                    : `${nameOf(transfer.otherId)} owes you`}
                </p>
                <strong className={styles.momentNumber}>
                  <AnimatedMoney amountMinor={transfer.amountMinor} />
                </strong>
                <RecordForm
                  key={transfer.amountMinor}
                  demo={demo}
                  transfer={transfer}
                  quiet
                />
                {next && (
                  <DesignButton
                    variant="secondary"
                    icon="arrow"
                    iconPosition="end"
                    className={styles.full}
                    onClick={() => setChosenId(next.otherId)}
                  >
                    Skip to {nameOf(next.otherId)}
                  </DesignButton>
                )}
              </>
            ) : (
              <>
                <DrawnCheck size={40} />
                <p className={styles.momentDone}>You’re all settled</p>
                <p className={styles.momentLabel}>
                  {settledSummary(demo)} {elsewhereText(demo)}
                </p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <Details demo={demo} qr={qr} />
    </>
  );
}

/* Atelier keeps its round and QR outside, where a real screen would save them. */
function AtelierConcept({ demo, qr, ...props }) {
  const [round, setRound] = useState(noRound);
  // Yours starts empty, so the way to add one can be tried. It never leaves here.
  const [ownQr, setOwnQr] = useQrPicture();
  return (
    <AtelierSettle
      demo={demo}
      ownerQr={demo.me.is_creator ? ownQr : qr}
      hasOwnerQr={!demo.me.is_creator || Boolean(ownQr)}
      sampleQr={qr}
      onOwnerQr={setOwnQr}
      round={round}
      onRound={setRound}
      headingLevel="h5"
      {...props}
    />
  );
}

const concepts = [
  {
    id: "atelier-orbit",
    name: "Atelier Orbit",
    description:
      "Pull friends home to pay, and each payment ties a thread. Once it’s all paid, spin to see whose round is next.",
    Concept: AtelierConcept,
    night: "orbit",
    props: {
      Sculpture: AtelierOrbit,
      hint: "Slide, or pull them to the ring.",
      gathers: true,
    },
  },
  {
    id: "atelier",
    name: "Atelier Mobile",
    description:
      "A hanging mobile, thrown off balance by what’s owed. Pay and it comes level. Grab a disc and let it swing.",
    Concept: AtelierConcept,
    night: "mobile",
    props: { Sculpture: AtelierMobile, hint: "Slide for part of it." },
  },
  {
    id: "atelier-glass",
    name: "Atelier Glass",
    description:
      "Everyone’s money in blown glass, joined by one pipe. Move the float to the line and it all runs level.",
    Concept: AtelierConcept,
    night: "glass",
    props: {
      Sculpture: AtelierGlass,
      hint: "Slide, or move the float to the line.",
    },
  },
  {
    id: "balance",
    name: "Balance first",
    description:
      "Overview’s balance card carries on here and fills as money comes in. Open a person to pay or record.",
    Concept: BalanceConcept,
  },
  {
    id: "slips",
    name: "Payment slips",
    description:
      "One torn slip for each payment, showing who pays whom. Record it and the slip is stamped in place.",
    Concept: SlipsConcept,
  },
  {
    id: "focus",
    name: "One at a time",
    description:
      "A single payment gets the whole screen, with the QR ready to scan. Record it to move to the next.",
    Concept: FocusConcept,
  },
];

const viewpoints = [
  { id: "owed", label: "You’re owed", currentId: "nary" },
  { id: "owes", label: "You owe", currentId: "sokha" },
  {
    id: "settled",
    label: "All settled",
    currentId: "nary",
    startSettled: true,
  },
];

function Preview({ concept, viewpoint, size, qr }) {
  const demo = useSettleDemo({ ...viewpoint, size });
  const { Concept } = concept;
  return (
    <Phone name={concept.name} demo={demo} night={concept.night}>
      <Concept demo={demo} qr={qr} {...concept.props} />
    </Phone>
  );
}

function ConceptCard({ concept, viewpoint, size, qr }) {
  const [run, setRun] = useState(0);
  return (
    <figure className={styles.option} data-settle-concept={concept.id}>
      <figcaption className={styles.caption}>
        <h3>{concept.name}</h3>
        <p>{concept.description}</p>
      </figcaption>
      <Preview
        key={`${viewpoint.id}-${size}-${run}`}
        concept={concept}
        viewpoint={viewpoint}
        size={size}
        qr={qr}
      />
      <DesignButton
        variant="ghost"
        icon="replay"
        className={styles.reset}
        aria-label={`Reset ${concept.name}`}
        onClick={() => setRun(run + 1)}
      >
        Reset
      </DesignButton>
    </figure>
  );
}

export function SettleConcepts() {
  const [viewpointId, setViewpointId] = useState("owed");
  const [size, setSize] = useState(tableSizes[0]);
  const viewpoint = viewpoints.find((item) => item.id === viewpointId);
  const qr = useSampleQr();
  return (
    <div className={styles.showcase}>
      <div className={styles.toolbar}>
        <div
          className={styles.viewpoints}
          role="group"
          aria-label="Preview state"
        >
          {viewpoints.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === viewpointId}
              onClick={() => setViewpointId(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div
          className={styles.viewpoints}
          role="group"
          aria-label="People at the table"
        >
          {tableSizes.map((count) => (
            <button
              key={count}
              type="button"
              aria-pressed={count === size}
              onClick={() => setSize(count)}
            >
              {count} people
            </button>
          ))}
        </div>
        <p>
          Seen by {nameOf(viewpoint.currentId)}. Sample bill, nothing is saved.
        </p>
      </div>
      <div className={styles.gallery}>
        {concepts.map((concept) => (
          <ConceptCard
            key={concept.id}
            concept={concept}
            viewpoint={viewpoint}
            size={size}
            qr={qr}
          />
        ))}
      </div>
    </div>
  );
}
