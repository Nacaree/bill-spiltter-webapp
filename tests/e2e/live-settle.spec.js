import { existsSync } from "node:fs";
import { resolve } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { build } from "esbuild";

/*
 * The bill page's real Settle section, server part included, in front of a
 * small stand-in for the server that lives in the page. No hosted reads or
 * writes. `window.bill` is the stand-in; `window.show(viewer)` renders it.
 */
const standIn = `
import {calculateBalances,suggestTransfers} from '@/lib/balances';
import {parseSettlementForm} from '@/lib/settlement-input';
const id=n=>'00000000-0000-4000-8000-00000000000'+n;
const stamp=()=>new Date(1767000000000+bill.clock++*1000).toISOString();
export const bill=window.bill={clock:0,calls:[],fail:null,delay:60,currency:'USD',method:null,qrLasts:60000,settlements:[],
  participants:[[1,'Nary',true],[2,'Sokha'],[3,'Mali']].map(([n,display_name,is_creator=false])=>({id:id(n),display_name,is_creator,deactivated_at:null})),
  expenses:[{id:'dinner',description:'Dinner at Malis',amount_minor:7200,paid_by_participant_id:id(1),shares:[1,2,3].map(n=>({participantId:id(n),amountMinor:2400}))}]};
export class PhaseThreeSetupError extends Error {}
export async function getBillLedger(){const ledger=structuredClone({participants:bill.participants,expenses:bill.expenses,settlements:bill.settlements});const balances=calculateBalances(ledger);return {...ledger,balances,transfers:suggestTransfers(balances)};}
export async function getPaymentMethod(){return bill.method;}
export const reportAppError=error=>console.error(error);
const wait=()=>new Promise(done=>setTimeout(done,bill.delay));
async function change(operation,form){
  bill.calls.push({operation,...Object.fromEntries(form)});await wait();
  if(bill.fail==='offline')throw new TypeError('Failed to fetch');
  if(bill.fail&&bill.fail!=='lost')return {errors:{form:bill.fail}};
  const {data,errors}=parseSettlementForm(form,bill.currency,{editing:operation==='update',removing:operation==='remove'});
  if(!data)return {errors};
  const old=bill.settlements.find(item=>item.id===data.settlementId);
  if(operation!=='create'&&old?.updated_at!==data.expectedUpdatedAt)return {errors:{form:'Payment changed; refresh before editing'}};
  bill.settlements=bill.settlements.filter(item=>item!==old);
  if(operation!=='remove')bill.settlements.unshift({id:data.settlementId,from_participant_id:data.fromParticipantId,to_participant_id:data.toParticipantId,amount_minor:data.amountMinor,settled_at:data.settledDate,notes:data.notes,created_by_participant_id:data.fromParticipantId,updated_at:stamp()});
  if(bill.fail==='lost')throw new TypeError('Failed to fetch');
  return {success:true};
}
export const createSettlementAction=(_,form)=>change('create',form);
export const updateSettlementAction=(_,form)=>change('update',form);
export const removeSettlementAction=(_,form)=>change('remove',form);
export const saveOwnerQrAction=async()=>({});
export const removeOwnerQrAction=async()=>({});
export async function openOwnerQrAction(_,form){const asked=Object.fromEntries(form);bill.calls.push({operation:'qr',...asked});await wait();if(bill.fail)return {errors:{form:bill.fail}};
  const picture='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="280" height="280"><path d="M0 0h280v280H0z" fill="#ddd"/></svg>');
  return {qr:{imageUrl:picture,downloadUrl:picture,recipientLabel:'CHAN NARY',currency:bill.currency,amountMinor:Number(asked.amountMinor),expiresAt:Date.now()+bill.qrLasts}};}
let refresh=()=>{};
export const onRefresh=next=>{refresh=next};
window.refresh=()=>refresh();
const router={refresh:()=>refresh(),push(){},replace(){}};
export const useRouter=()=>router;
export const randomUUID=()=>crypto.randomUUID();
// Only ever used to read an uploaded QR, which happens on the real server.
export default null;export const createHash=null,createHmac=null,timingSafeEqual=null;
export const directImageUpload=async()=>({});
`;
const page = `
import React from 'react';import {createRoot} from 'react-dom/client';
import {BalancesSection} from '@/components/balances-section';
import {bill,onRefresh} from 'stand-in';
const root=createRoot(document.getElementById('root'));
let run=0;
window.show=async name=>{
  run++;const me=bill.participants.find(person=>person.display_name===name);
  const draw=async()=>{const section=await BalancesSection({bill:{id:'bill',currency:bill.currency},participant:me,shareToken:'a'.repeat(43)});
    React.startTransition(()=>root.render(<main key={run} className="mx-auto max-w-5xl px-5 py-10 sm:px-8"><h1 className="text-4xl font-bold">Weekend dinner</h1>{section}</main>));};
  onRefresh(()=>setTimeout(draw,40));await draw();
};
`;
let script, css;
test.beforeAll(async () => {
  const replaced =
    /^(node:crypto|sharp|next\/navigation|stand-in|@\/app\/settlement-actions|@\/lib\/direct-image-upload|@\/server\/(settlements|payment-methods|monitoring))$/;
  const { outputFiles } = await build({
    stdin: { contents: page, resolveDir: process.cwd(), loader: "jsx" },
    bundle: true,
    write: false,
    jsx: "automatic",
    outdir: "/private/tmp/bill-splitter-live-settle",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "offline-bill",
        setup(builder) {
          builder.onResolve({ filter: replaced }, () => ({
            path: "stand-in",
            namespace: "offline",
          }));
          builder.onLoad({ filter: /.*/, namespace: "offline" }, () => ({
            contents: standIn,
            resolveDir: process.cwd(),
          }));
          // QR pictures are data here, so the image optimiser has no part.
          builder.onResolve({ filter: /^next\/image$/ }, () => ({
            path: "image",
            namespace: "image",
          }));
          builder.onLoad({ filter: /.*/, namespace: "image" }, () => ({
            contents:
              "import React from 'react';export default ({unoptimized,...props})=><img {...props}/>",
            loader: "jsx",
            resolveDir: process.cwd(),
          }));
          builder.onResolve({ filter: /^@\// }, ({ path }) => {
            const base = resolve("src", path.slice(2));
            return {
              path: [`${base}.jsx`, `${base}.js`, base].find(existsSync),
            };
          });
        },
      },
    ],
  });
  const output = (kind) =>
    outputFiles.find((file) => file.path.endsWith(kind)).text;
  script = output(".js");
  css = output(".css");
});

async function open(page, viewer, { change, motion = false } = {}) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({
    reducedMotion: motion ? "no-preference" : "reduce",
  });
  await page.goto("/");
  const sheets = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((links) => links.map((link) => link.href));
  const app = await Promise.all(
    sheets.map(async (url) => (await page.request.get(url)).text()),
  );
  await page.setContent(
    `<!doctype html><html lang="en"><head><title>Bill</title><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="font-sans antialiased"><div id="root"></div></body></html>`,
  );
  await page.addStyleTag({ content: [...app, css].join("\n") });
  await page.addScriptTag({ content: script });
  if (change) await page.evaluate(change);
  await page.evaluate((name) => window.show(name), viewer);
  await expect(page.getByRole("heading", { name: "Settle up" })).toBeVisible();
  return errors;
}
const disc = (page, name) =>
  page.locator('[data-grab="pull"]').filter({ hasText: name });
const title = (page, name) => page.getByRole("heading", { name, level: 3 });
const notice = (page) =>
  page.getByRole("status").filter({ hasText: "recorded" });
const alert = (page) => page.locator("#balances").getByRole("alert");
const calls = (page) => page.evaluate(() => window.bill.calls);

test("a payment on the ring reaches the bill, and can be undone", async ({
  page,
}) => {
  const errors = await open(page, "Sokha");
  await expect(title(page, "You owe Nary")).toBeVisible();
  await page.getByLabel("Exact amount (USD)").fill("10");
  await expect(disc(page, "You")).toContainText("owe $14.00");
  await page.getByRole("button", { name: "I’ve paid $10.00" }).click();
  await expect(notice(page)).toContainText("$10.00 recorded. $14.00 left.");
  await expect(notice(page)).toBeFocused();
  await expect(page.getByText("Sokha paid Nary $10.00")).toBeVisible();
  const [sent] = await calls(page);
  expect(sent).toMatchObject({
    operation: "create",
    amount: "10.00",
    confirmed: "yes",
    settledDate: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
  });

  await notice(page).getByRole("button", { name: "Undo" }).click();
  await expect(notice(page)).toHaveCount(0);
  await expect(disc(page, "You")).toContainText("owe $24.00");
  await expect(page.getByText("No payments recorded yet.")).toBeVisible();

  // Untouched means all of it.
  await page.getByRole("button", { name: "I’ve paid $24.00" }).click();
  await expect(title(page, "You’re even.")).toBeVisible();
  await expect(page.getByText("Mali still owes Nary $24.00.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a payment that fails keeps the amount, and a retry cannot double it", async ({
  page,
}) => {
  await open(page, "Nary");
  const amount = page.getByLabel("Exact amount (USD)");
  const save = page.getByRole("button", { name: "Record $9.00" });
  await amount.fill("9");
  await page.evaluate(() => (window.bill.fail = "Too many requests."));
  await save.click();
  await expect(alert(page)).toContainText("Too many requests.");
  await expect(amount).toHaveValue("9");
  await expect(notice(page)).toHaveCount(0);

  // The payment is saved, but the reply never comes back.
  await page.evaluate(() => (window.bill.fail = "lost"));
  await save.click();
  await expect(alert(page)).toContainText("The connection dropped");
  await expect(amount).toHaveValue("9");
  const ids = (await calls(page)).map((call) => call.settlementId);
  expect(ids).toHaveLength(2);
  expect(ids[1]).toBe(ids[0]);
  // Whenever the bill next shows it, the form stops asking for it.
  await page.evaluate(() => {
    window.bill.fail = null;
    window.refresh();
  });
  await expect(notice(page)).toContainText("$9.00 recorded. $15.00 left.");
  await expect(alert(page)).toHaveCount(0);
  await expect(amount).toHaveValue("");
  await expect(page.getByText("Sokha paid Nary $9.00")).toHaveCount(1);

  // An Undo that fails puts the payment back and says so.
  await page.evaluate(() => (window.bill.fail = "offline"));
  await notice(page).getByRole("button", { name: "Undo" }).click();
  await expect(alert(page)).toContainText("The payment is still on the bill.");
  await expect(disc(page, "Sokha")).toContainText("owes $15.00");
});

test("the owner’s QR opens for one payment, then times out", async ({
  page,
}) => {
  const change = () => {
    window.bill.qrLasts = 1500;
    window.bill.method = {
      id: "method",
      owner_participant_id: window.bill.participants[0].id,
      recipient_label: "CHAN NARY",
      supported_currencies: ["USD", "KHR"],
      fixed_amount_minor: null,
      expires_at: null,
      updated_at: "2026-12-01T00:00:00Z",
    };
  };
  await open(page, "Sokha", { change });
  await page.getByRole("button", { name: "Show Nary’s QR" }).click();
  await expect(
    page.getByRole("img", { name: "Payment QR for CHAN NARY" }),
  ).toBeVisible();
  await expect(page.getByText("Send $24.00")).toBeVisible();
  await expect(page.getByText(/does not record a payment/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Save picture" })).toBeVisible();
  await expect(alert(page)).toContainText("timed out");
  await expect(page.getByRole("img", { name: /^Payment QR/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Put it away" }).click();
  await expect(
    page.getByRole("button", { name: "Show Nary’s QR" }),
  ).toBeFocused();
  expect((await calls(page)).map((call) => call.operation)).toEqual(["qr"]);

  // The owner is taken to the settings that check and save a QR.
  await page.evaluate(() => window.show("Nary"));
  await page.getByRole("button", { name: "Your QR", exact: true }).click();
  await expect(page.getByText("Current recipient:")).toBeVisible();
});

test("someone who has not joined can look, but not record", async ({
  page,
}) => {
  const errors = await open(page, "nobody");
  await expect(title(page, "Nary is owed")).toBeVisible();
  await disc(page, "Mali").click();
  await expect(title(page, "Mali owes")).toBeVisible();
  await expect(page.getByLabel(/^Exact amount/)).toHaveCount(0);
  await expect(page.getByText("Sokha → Nary")).toBeVisible();
  await expect(page.getByText(/^Join this bill to record/)).toBeVisible();

  await page.evaluate(() => {
    window.bill.expenses = [];
    window.show("nobody");
  });
  await expect(title(page, "Nothing to settle yet.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("riel, long names and wide or narrow pages all fit", async ({ page }) => {
  const change = () => {
    const { bill } = window;
    bill.currency = "KHR";
    bill.participants[1].display_name = "Sokha Chanthavy Phalla";
    bill.expenses[0].amount_minor = 7_200_000;
    for (const share of bill.expenses[0].shares) share.amountMinor = 2_400_000;
  };
  await open(page, "Mali", { change });
  await expect(page.getByLabel("Exact amount (KHR)")).toHaveAttribute(
    "placeholder",
    "0",
  );
  await page.getByRole("slider").press("ArrowRight");
  await expect(page.getByLabel("Exact amount (KHR)")).toHaveValue("1000");
  await page.getByLabel("Exact amount (KHR)").fill("12.5");
  await page.getByRole("button", { name: /^I’ve paid/ }).click();
  await expect(page.getByText("Enter an amount like 20000.")).toBeVisible();
  await page.getByLabel("Exact amount (KHR)").fill("");
  for (const width of [320, 393, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    const spills = await page
      .locator("#balances :is(strong, input, button, dd, li)")
      .filter({ visible: true })
      .evaluateAll((nodes) => {
        const room = document
          .querySelector("#balances")
          .getBoundingClientRect();
        return nodes
          .filter((node) => {
            const box = node.getBoundingClientRect();
            return box.right > room.right - 8 || box.left < room.left + 8;
          })
          .map((node) => `${node.tagName} ${node.textContent}`);
      });
    expect(spills).toEqual([]);
    // A name stands over its amount, whichever of them is wider.
    const askew = await page
      .locator('[data-grab="pull"]')
      .evaluateAll((discs) =>
        discs.map((node) => {
          const [name, amount] = ["strong", "strong + span"].map((part) => {
            const box = node.querySelector(part).getBoundingClientRect();
            return box.left + box.width / 2;
          });
          return Math.round(Math.abs(name - amount));
        }),
      );
    expect(askew).toEqual([0, 0, 0]);
    // The ring and its label share a row once there is room for both.
    const ring = await page.locator("[data-motion], svg").first().boundingBox();
    const amount = await page.getByLabel("Exact amount (KHR)").boundingBox();
    expect(amount.y < ring.y + ring.height).toBe(width >= 1280);
    await page.screenshot({
      path: test.info().outputPath(`live-${width}.png`),
      fullPage: true,
    });
  }
  const { violations } = await new AxeBuilder({ page })
    .include("#balances")
    .analyze();
  expect(violations).toEqual([]);
});
