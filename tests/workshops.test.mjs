// What a workshop answers, what the room accepts, and what leaves the page.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Quote } from "../dist/local/tansy-and-pine/js/quote.js";
import { OfferCheck } from "../dist/local/room/js/offer-check.js";
import { RoomStore } from "../dist/local/room/js/room-store.js";
import { WORKSHOPS } from "../dist/local/room/js/workshop-list.js";
import { Workshops } from "../dist/local/room/js/workshops.js";
import { priceOf } from "../dist/local/room/shared/money.js";
import { contrast, KINDS, readable } from "../dist/local/room/shared/furniture.js";
import { ActionRegistry } from "../dist/local/room/runtime/actions.js";

const DATA = Object.fromEntries(await Promise.all(WORKSHOPS.map(async (w) => [w.key, (await import(`../dist/local/${w.key}/workshop.js`)).WORKSHOP])));
const ask = (key, note) => Quote.answer(DATA[key], note, WORKSHOPS.find((w) => w.key === key).home);
const NOTE = { kind: "desk", maxWidthCm: 93, maxDepthCm: 70, maxHeightCm: 90, budget: 300 };

test("a made-to-size workshop fills an odd gap, a stock one takes the next size down", () => {
  assert.equal(ask("tansy-and-pine", NOTE).offers[0].widthCm, 91);
  assert.equal(ask("hollis-bentwood", NOTE).offers[0].widthCm, 80);
});

test("every offer fits its note, passes the room's own check, and its link gives the same price", () => {
  let offers = 0;
  for (const w of WORKSHOPS) for (const kind of Object.keys(KINDS)) for (let width = 40; width <= 220; width += 7) for (const depth of [30, 45, 60]) for (const budget of [undefined, 180, 350]) {
    const note = { kind, maxWidthCm: width, maxDepthCm: depth, maxHeightCm: 200, ...(budget ? { budget } : {}) };
    const answer = ask(w.key, note);
    if (!answer.offers.length) { assert.ok(answer.reason.length > 10, "A workshop with nothing to offer says why."); continue; }
    const { kept, dropped } = OfferCheck.sort(answer.offers, w, note);
    assert.deepEqual(dropped, []);
    for (const o of kept) {
      offers += 1;
      assert.ok(o.widthCm <= width - 2);
      const q = new URL(o.url).searchParams;
      assert.equal(Quote.exact(DATA[w.key], q.get("piece"), +q.get("w"), +q.get("d"), +q.get("h"), w.home).price, o.price);
    }
  }
  assert.ok(offers > 500, `Only ${offers} offers were tried.`);
});

test("a tight budget makes a piece smaller and says so", () => {
  const [offer] = ask("tansy-and-pine", { kind: "desk", maxWidthCm: 180, maxDepthCm: 60, maxHeightCm: 250, budget: 200 }).offers;
  assert.ok(offer.price <= 200 && offer.widthCm < 178);
  assert.match(offer.note, /instead of 178 to stay within \$200/);
});

test("a workshop that charges in rupiah keeps to a budget in dollars", () => {
  // Test numbers only, not a real price or rate.
  const rupiah = { ...DATA["tansy-and-pine"], money: { currency: "IDR", perDollar: 16000, roundTo: 10000 }, pieces: [{ ...DATA["tansy-and-pine"].pieces[0], price: { from: 1200000, perWidth: 15000, perDepth: 8000 } }] };
  const w = WORKSHOPS[0];
  for (const budget of [80, 97, 100, 131]) {
    const note = { ...NOTE, budget }, { kept, dropped } = OfferCheck.sort(Quote.answer(rupiah, note, w.home).offers, w, note);
    assert.deepEqual(dropped, []);
    for (const o of kept) { assert.ok(o.localPrice / 16000 <= budget); assert.equal(o.localPrice % 10000, 0); assert.equal(priceOf(o).replace("\u00a0", " "), `Rp ${o.localPrice.toLocaleString("en")} (about $${o.price})`); }
    if (budget > 90) assert.equal(kept.length, 1);
  }
  assert.equal(priceOf({ price: 215 }), "$215");
});

test("a workshop that makes any size suggests one, and its starting price stays a starting price", () => {
  // Test numbers only, not a real price.
  const w = WORKSHOPS.find((x) => x.key === "tansy-and-pine");
  const maker = { ...DATA[w.key], pieces: Object.keys(KINDS).map((kind) => ({ id: kind, kind, name: "To order", note: "Any wood.", anySize: true, price: { from: 100, open: true } })) };
  for (const kind of Object.keys(KINDS)) for (const width of [30, 63, 93, 180, 600]) {
    const note = { kind, maxWidthCm: width, maxDepthCm: 60, maxHeightCm: 240, budget: 300 }, answer = Quote.answer(maker, note, w.home);
    if (width - 2 < KINDS[kind].minWidth) { assert.match(answer.reason, /too small/); continue; }
    const { kept, dropped } = OfferCheck.sort(answer.offers, w, note), q = new URL(kept[0].url).searchParams;
    assert.deepEqual(dropped, []);
    assert.equal(kept[0].widthCm, Math.min(width - 2, KINDS[kind].wish * 2));
    assert.equal(priceOf(kept[0]), "from $100");
    assert.ok(Quote.exact(maker, q.get("piece"), +q.get("w"), +q.get("d"), +q.get("h"), w.home));
    assert.equal(Quote.answer(maker, { ...note, budget: 90 }, w.home).offers.length, 0);
  }
});

test("offers that are wrong, too big, too dear or lead elsewhere are left out", () => {
  const w = WORKSHOPS[0], [good] = ask(w.key, NOTE).offers;
  const reason = (change) => OfferCheck.sort([{ ...good, ...change }], w, NOTE).dropped[0] || "";
  assert.equal(reason({}), "");
  assert.match(reason({ widthCm: 94 }), /bigger than the gap/);
  assert.match(reason({ price: 301 }), /over the budget/);
  assert.match(reason({ kind: "shelf" }), /is not a desk/);
  assert.match(reason({ url: "https://elsewhere.example/" }), /different website/);
  assert.match(reason({ url: "javascript:alert(1)" }), /different website/);
  assert.match(reason({ price: "cheap" }), /no usable price/);
  assert.match(reason({ name: "x".repeat(200) }), /no usable name/);
  assert.equal(OfferCheck.sort([{ ...good, color: "red;} body{display:none", style: "<b>" }], w, NOTE).kept[0].color, "#b99a6b");
  assert.deepEqual(OfferCheck.sort("nonsense", w, NOTE), { kept: [], dropped: [] });
});

test("a note holds the gap and the budget, and nothing else", () => {
  const [gap] = new RoomStore().gaps("desk");
  const note = Workshops.note("desk", gap, 120, 300);
  assert.deepEqual(note, NOTE);
  assert.deepEqual(Object.keys(Workshops.note("desk", gap, 120, null)), ["kind", "maxWidthCm", "maxDepthCm", "maxHeightCm"]);
  const longest = Workshops.words({ kind: "drawers", maxWidthCm: 600, maxDepthCm: 200, maxHeightCm: 500, budget: 100000 });
  assert.ok(longest.length <= 140, "The consent card shows only the first 140 characters.");
});

test("a piece in one box has to get through the door", () => {
  const store = new RoomStore();
  assert.equal(store.throughDoor([120, 60, 180]).ok, true);
  assert.equal(store.throughDoor([120, 78, 180]).ok, false);
  store.takeOut("door-1");
  assert.equal(store.throughDoor([120, 60, 180]), null);
});

test("each site's files agree with each other", async () => {
  for (const [folder, network] of [["room", "elbow_room"], ...WORKSHOPS.map((w) => [w.key, w.network])]) {
    const read = (file) => JSON.parse(readFileSync(new URL(`../dist/local/${folder}/${file}`, import.meta.url), "utf8"));
    const manifest = read("agent-manifest.json"), config = read(`${network}.network.json`);
    const agents = config.tools.filter((t) => t.instructions);
    const used = new Set(agents.flatMap((a) => a.tools).filter((t) => t.startsWith("website_")).map((t) => t.slice(8)));
    assert.deepEqual([...used].sort(), [...manifest.actions.agentTools].sort(), `${folder}: agents use every action, and only those.`);
    for (const agent of agents) assert.ok(agent.instructions.length < 5000, `${folder}: ${agent.name} has ${agent.instructions.length} characters of instructions.`);
    if (folder === "room") {
      const partners = agents[0].tools.filter((t) => /^http/.test(t));
      assert.deepEqual(partners, WORKSHOPS.map((w) => `${w.home}${w.network}`));
      assert.deepEqual(manifest.allowed_peers, partners.map((p) => new URL(p).origin));
      assert.deepEqual(agents[0].allow.from_downstream.sly_data, WORKSHOPS.map((w) => `${w.network}_offers`));
    } else assert.deepEqual(agents[0].allow.to_upstream.sly_data, [`${network}_offers`]);
  }
});

test("the bridge shares two reads, and the runtime accepts them", async () => {
  for (const w of WORKSHOPS) {
    const registry = new ActionRegistry(), seen = [];
    const { registerActions } = await import(`../dist/local/${w.key}/bridge/bridge-actions.js`);
    registerActions({ register: (definition) => { seen.push(definition); registry.register({ base: w.home.replace(/\/$/, ""), network: w.network }, definition); } });
    assert.deepEqual(seen.map((d) => [d.name, d.effect, d.availability]), [["get_workshop", "read", "bridge"], ["find_pieces", "read", "bridge"]]);
    const answer = seen[1].execute(NOTE);
    assert.deepEqual(answer.sly_data[`${w.network}_offers`], answer.offers);
  }
});

test("names on the plan can be read on any colour a workshop sends", () => {
  for (let i = 0; i < 4096; i += 1) {
    const hex = `#${[i >> 8, (i >> 4) & 15, i & 15].map((c) => (c * 17).toString(16).padStart(2, "0")).join("")}`, { fill, words } = readable(hex);
    assert.ok(contrast(fill, words) >= 4.5, `${hex} became ${fill} with ${words}`);
  }
});
