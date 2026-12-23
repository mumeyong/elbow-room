// The rules that decide whether a room works, and the gaps it offers.
import assert from "node:assert/strict";
import test from "node:test";
import { KINDS, OWN_KINDS } from "../dist/local/room/shared/furniture.js";
import { doorSwing, footprint, frontOf, hitsSwing, overlap, WALLS, wallLength } from "../dist/local/room/js/geometry.js";
import { GapFinder } from "../dist/local/room/js/gap-finder.js";
import { RoomRules } from "../dist/local/room/js/room-rules.js";
import { RoomStore } from "../dist/local/room/js/room-store.js";

const item = (values) => ({ id: "a", kind: "desk", name: "Desk", x: 0, y: 0, w: 100, d: 60, h: 74, turn: 0, own: true, ...values });
const texts = (state) => RoomRules.problems(state).map((p) => p.text);

test("a turned piece swaps its sides, and its front faces away from its back", () => {
  assert.deepEqual(footprint(item({ turn: 90 })), { x: 0, y: 0, w: 60, h: 100 });
  assert.deepEqual(frontOf(item({ x: 50, y: 50, turn: 180 }), 75), { x: 50, y: -25, w: 100, h: 75 });
  assert.deepEqual(frontOf(item({ x: 195, y: 10, turn: 90 }), 40), { x: 155, y: 10, w: 40, h: 100 });
});

test("a door sweeps a quarter circle, not its square", () => {
  const room = { width: 300, depth: 300 };
  const swing = doorSwing(room, { wall: "south", at: 100, width: 80, hinge: "start" });
  assert.equal(hitsSwing({ x: 110, y: 230, w: 20, h: 20 }, swing), true);
  assert.equal(hitsSwing({ x: 170, y: 222, w: 10, h: 10 }, swing), false, "The far corner of the square is free.");
  assert.equal(hitsSwing({ x: 80, y: 230, w: 20, h: 60 }, swing), false, "Behind the hinge is free.");
});

test("the sample room works and has one 93 cm gap by the window", () => {
  const store = new RoomStore();
  assert.deepEqual(store.problems(), []);
  const [gap] = store.gaps("desk");
  assert.deepEqual([gap.wall, gap.width, gap.depth, gap.height], ["north", 93, 70, 90]);
});

test("each kind of trouble is named", () => {
  const store = new RoomStore();
  const base = { ...structuredClone(store.state), items: [] };
  const say = (items, change = {}) => texts({ ...base, ...change, items });
  assert.match(say([item(), item({ id: "b", name: "Bench", kind: "bench", x: 50 })]).join(), /Desk and Bench are in the same place/);
  assert.match(say([item({ x: 150, y: 285, turn: 180 })]).join(), /The door hits Desk when it opens/);
  assert.match(say([item({ kind: "wardrobe", name: "Wardrobe", x: 130, h: 200 })]).join(), /Wardrobe is 200 cm tall and covers part of the window/);
  assert.match(say([item(), item({ id: "b", name: "Bed", kind: "bed", x: 0, y: 100, w: 140, d: 200 })]).join(), /Desk needs 75 cm in front to pull a chair out\. Bed leaves 40 cm/);
  assert.match(say([item({ x: 200, y: 0, w: 60 })]).join(), /goes through the wall/);
});

test("a piece nobody can walk to is a problem, and a wider path makes more of them", () => {
  const room = { width: 300, depth: 300, height: 250, walkway: 60 };
  const openings = [{ id: "d", type: "door", wall: "south", at: 20, width: 80, hinge: "start", opens: "out" }];
  const items = [item({ kind: "bed", name: "Bed", w: 200, d: 120, x: 0, y: 90 }), item({ id: "b", kind: "pillar", name: "Pillar", x: 270, y: 90, w: 30, d: 120 }), item({ id: "c", name: "Desk", x: 100, y: 0, w: 90, d: 15 })];
  assert.deepEqual(RoomRules.walk({ room, openings, items }).unreached.map((i) => i.id), []);
  assert.deepEqual(RoomRules.walk({ room: { ...room, walkway: 75 }, openings, items }).unreached.map((i) => i.id), ["c"]);
});

test("whatever fills a gap causes no new trouble, in 150 random rooms", () => {
  let seed = 20261223;
  const random = (min, max) => { seed = (seed * 48271) % 2147483647; return Math.round(min + (seed / 2147483647) * (max - min)); };
  let gaps = 0;
  for (let n = 0; n < 150; n++) {
    const store = new RoomStore();
    store.state = { room: { width: random(180, 520), depth: random(180, 520), height: 250, walkway: [60, 75, 90][random(0, 2)] }, openings: [], items: [], next: 1 };
    for (const type of ["door", "window", "door"]) store.addOpening({ type, wall: WALLS[random(0, 3)], width: random(70, 110), at: random(0, 120), ...(type === "door" ? { opens: random(0, 1) ? "in" : "out", hinge: random(0, 1) ? "start" : "end" } : { sill: random(20, 130) }) });
    for (let i = random(0, 4); i > 0; i--) store.addOwn({ kind: Object.keys(OWN_KINDS)[random(0, 7)] });
    const before = new Set(texts(store.state));
    for (const kind of Object.keys(KINDS)) for (const gap of store.gaps(kind)) {
      gaps += 1;
      assert.ok(gap.start >= 0 && gap.start + gap.width <= wallLength(store.state.room, gap.wall));
      const piece = GapFinder.pieceIn(store.state.room, gap, { id: "new", kind, name: "New", w: gap.width, d: gap.depth, h: Math.min(gap.height, KINDS[kind].height) });
      const fresh = RoomRules.problems({ ...store.state, items: [...store.state.items, piece] }).filter((p) => p.level === "bad" && !before.has(p.text));
      assert.deepEqual(fresh.map((p) => p.text), [], `Room ${n}, ${kind} on ${gap.wall}`);
    }
  }
  assert.ok(gaps > 300, `Only ${gaps} gaps were tried.`);
});

test("changes that make no sense are refused and leave the room alone", () => {
  const store = new RoomStore(), before = JSON.stringify(store.state);
  assert.match(store.setRoom({ width: 40 }).reason, /between 120 and 1200/);
  assert.match(store.setRoom({ width: 200 }).reason, /would no longer fit/);
  assert.match(store.changeOpening("door-1", { wall: "north", at: 100 }).reason, /already there/);
  assert.match(store.resizeItem("bed-1", { w: 0 }).reason, /between 5 and 500/);
  assert.match(store.takeOut("nothing").reason, /nothing called/);
  assert.equal(JSON.stringify(store.state), before);
});

test("undo takes back one change at a time, and a saved room comes back", () => {
  const kept = {}, storage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  const store = new RoomStore(storage), y = store.item("bed-1").y;
  store.moveItem("bed-1", { x: 0, y: 100 });
  store.takeOut("wardrobe-1");
  assert.equal(new RoomStore(storage).state.items.length, 2);
  store.undo(); store.undo();
  assert.equal(store.item("bed-1").y, y);
  assert.equal(store.undo().ok, false);
});

test("two pieces never overlap when the page places what the visitor owns in a big room", () => {
  const store = new RoomStore();
  store.reset(RoomStore.empty()); store.setRoom({ width: 600, depth: 600 });
  for (const kind of Object.keys(OWN_KINDS)) store.addOwn({ kind });
  const f = store.state.items.map(footprint);
  f.forEach((a, i) => f.slice(i + 1).forEach((b) => assert.equal(overlap(a, b), null)));
  assert.deepEqual(store.problems().filter((p) => p.level === "bad"), []);
});
