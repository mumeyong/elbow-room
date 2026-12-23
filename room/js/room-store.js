// The room and everything in it. Every change goes through here: the page's own controls
// and the assistant call the same methods, so both follow the same rules.
import { KINDS, OWN_KINDS, needsOf } from "../shared/furniture.js";
import { priceOf } from "../shared/money.js";
import { footprint, inside, TURN_FOR_WALL, WALLS, wallLength } from "./geometry.js";
import { GapFinder } from "./gap-finder.js";
import { RoomRules } from "./room-rules.js";

const SAVED = "elbow-room-v1";
const LIMITS = { width: [120, 1200], depth: [120, 1200], height: [180, 500] };

export class RoomStore {
  constructor(storage = null) {
    this.storage = storage;
    this.listeners = [];
    this.past = [];
    this.version = 1;
    this.state = this.restore() || RoomStore.sample();
  }

  /** A small rented bedroom with one awkward gap: the room the page opens with. */
  static sample() {
    return {
      room: { width: 255, depth: 345, height: 250, walkway: 60 },
      openings: [
        { id: "door-1", type: "door", wall: "south", at: 165, width: 80, hinge: "end", opens: "in" },
        { id: "window-1", type: "window", wall: "north", at: 122, width: 88, sill: 90 },
      ],
      items: [
        { id: "bed-1", kind: "bed", name: "Your bed", x: 0, y: 145, w: 140, d: 200, h: 50, turn: 180, own: true },
        { id: "wardrobe-1", kind: "wardrobe", name: "Your wardrobe", x: 0, y: 0, w: 120, d: 60, h: 200, turn: 0, own: true },
        { id: "pillar-1", kind: "pillar", name: "Boxed-in pipe", x: 213, y: 0, w: 42, d: 42, h: 250, turn: 0, own: true },
      ],
      next: 2,
    };
  }

  static empty() {
    return {
      room: { width: 300, depth: 300, height: 250, walkway: 60 },
      openings: [{ id: "door-1", type: "door", wall: "south", at: 20, width: 80, hinge: "start", opens: "in" }],
      items: [],
      next: 2,
    };
  }

  restore() {
    try {
      const saved = JSON.parse(this.storage?.getItem(SAVED) || "null");
      return saved?.room?.width && Array.isArray(saved.items) && Array.isArray(saved.openings) ? saved : null;
    } catch { return null; }
  }

  onChange(listener) { this.listeners.push(listener); }

  /** Apply one change, remember how to undo it, and tell the page. */
  commit(change, { quiet = false } = {}) {
    const before = structuredClone(this.state);
    const next = structuredClone(this.state);
    change(next);
    this.state = next;
    if (!quiet) { this.past.push(before); if (this.past.length > 60) this.past.shift(); }
    this.version += 1;
    this.settle();
    return { ok: true, version: this.version };
  }

  settle() {
    try { this.storage?.setItem(SAVED, JSON.stringify(this.state)); } catch { /* A full or blocked store only costs the visitor their saved room. */ }
    for (const listener of this.listeners) listener();
  }

  /** Remember the room before a drag, so the whole drag undoes in one step. */
  mark() { this.past.push(structuredClone(this.state)); }

  undo() {
    const before = this.past.pop();
    if (!before) return { ok: false, reason: "There is nothing to undo." };
    this.state = before; this.version += 1; this.settle();
    return { ok: true, version: this.version };
  }

  reset(state) { return this.commit((next) => Object.assign(next, structuredClone(state))); }

  item(id) { return this.state.items.find((item) => item.id === id); }
  opening(id) { return this.state.openings.find((opening) => opening.id === id); }
  problems() { return RoomRules.problems(this.state); }
  gaps(kind, without = null) { return GapFinder.find(this.state, kind, without); }

  setRoom(values) {
    const names = { width: "width", depth: "length", height: "ceiling height" };
    for (const key of ["width", "depth", "height"]) {
      if (values[key] === undefined) continue;
      const [min, max] = LIMITS[key];
      if (!(values[key] >= min && values[key] <= max)) return { ok: false, field: key, reason: `The ${names[key]} must be between ${min} and ${max} cm.` };
    }
    if (values.walkway !== undefined && ![60, 75, 90].includes(values.walkway)) return { ok: false, field: "walkway", reason: "The path can be 60, 75 or 90 cm wide." };
    const room = { ...this.state.room, ...values };
    for (const o of this.state.openings) {
      if (o.at + o.width > wallLength(room, o.wall)) return { ok: false, reason: `The ${o.type} on the ${RoomRules.wallWords(o.wall)} would no longer fit. Move it first.` };
    }
    return this.commit((next) => { next.room = room; });
  }

  checkOpening(o, room = this.state.room, openings = this.state.openings) {
    if (!["door", "window"].includes(o.type) || !WALLS.includes(o.wall)) return "Give a door or a window, and one of the four walls.";
    if (!(o.width >= 40 && o.width <= 400)) return "A door or window must be between 40 and 400 cm wide.";
    if (o.at < 0 || o.at + o.width > wallLength(room, o.wall)) return `That does not fit on the ${RoomRules.wallWords(o.wall)}, which is ${wallLength(room, o.wall)} cm long.`;
    if (o.type === "window" && !(o.sill >= 0 && o.sill < room.height)) return "The window has to start below the ceiling.";
    if (openings.some((x) => x.id !== o.id && x.wall === o.wall && o.at < x.at + x.width && x.at < o.at + o.width)) return "Another door or window is already there.";
    return null;
  }

  addOpening(values) {
    const opening = { width: values.type === "window" ? 100 : 80, at: null, ...(values.type === "window" ? { sill: 90 } : { hinge: "start", opens: "in" }), ...values };
    if (opening.at === null) {
      const length = wallLength(this.state.room, opening.wall);
      for (let at = 10; at + opening.width <= length && opening.at === null; at += 5) if (!this.checkOpening({ ...opening, at })) opening.at = at;
      if (opening.at === null) return { ok: false, reason: `There is no room left on the ${RoomRules.wallWords(opening.wall)}.` };
    }
    const reason = this.checkOpening(opening);
    if (reason) return { ok: false, reason };
    const id = `${opening.type}-${this.state.next}`;
    return { ...this.commit((next) => { next.openings.push({ ...opening, id }); next.next += 1; }), id };
  }

  changeOpening(id, values, options) {
    const opening = { ...this.opening(id), ...values };
    const reason = this.checkOpening(opening);
    if (reason) return { ok: false, reason };
    return this.commit((next) => { Object.assign(next.openings.find((o) => o.id === id), values); }, options);
  }

  /** Put in something the visitor already owns. Without a place, stand it in its best gap. */
  addOwn(values) {
    const known = OWN_KINDS[values.kind];
    if (!known) return { ok: false, reason: `Choose one of: ${Object.keys(OWN_KINDS).join(", ")}.` };
    const piece = { kind: values.kind, name: `Your ${needsOf(values.kind).label}`, w: values.width || known.w, d: values.depth || known.d, h: values.height || known.h, own: true };
    if (piece.w < 5 || piece.d < 5 || piece.w > 500 || piece.d > 500) return { ok: false, reason: "Sizes must be between 5 and 500 cm." };
    const count = this.state.items.filter((i) => i.own && i.kind === piece.kind).length;
    if (count) piece.name += ` ${count + 1}`;
    const spot = this.spotFor(piece);
    return this.addItem({ ...piece, ...spot });
  }

  /** The first place against a wall that causes no new problem, or the middle of the room. */
  spotFor(piece) {
    const { room } = this.state;
    const before = this.problems().length;
    let fallback = null;
    for (const wall of WALLS) {
      const length = wallLength(room, wall);
      for (let start = 0; start + piece.w <= length; start += 10) {
        const placed = GapFinder.pieceIn(room, { wall, start, width: piece.w }, { ...piece, id: "try" });
        if (!inside(footprint(placed), room)) continue;
        fallback ||= placed;
        if (RoomRules.problems({ ...this.state, items: [...this.state.items, placed] }).length <= before) return { x: placed.x, y: placed.y, turn: placed.turn };
      }
    }
    return fallback ? { x: fallback.x, y: fallback.y, turn: fallback.turn } : { x: Math.max(0, Math.round((room.width - piece.w) / 2)), y: Math.max(0, Math.round((room.depth - piece.d) / 2)), turn: 0 };
  }

  addItem(piece, replaces = null) {
    const id = `${piece.kind}-${this.state.next}`;
    const done = this.commit((next) => {
      if (replaces) next.items = next.items.filter((item) => item.id !== replaces);
      next.items.push({ ...piece, id }); next.next += 1;
    });
    return { ...done, id };
  }

  /**
   * Stand a workshop's offer in a gap. Its size comes from the workshop's own record.
   */
  addOffer(offer, gap, replaces = null) {
    if (offer.widthCm > gap.width || offer.depthCm > gap.depth || offer.heightCm > gap.height) {
      return { ok: false, reason: `${offer.name} is ${offer.widthCm} x ${offer.depthCm} x ${offer.heightCm} cm and does not fit that gap.` };
    }
    const piece = GapFinder.pieceIn(this.state.room, gap, {
      kind: offer.kind, name: offer.name, w: offer.widthCm, d: offer.depthCm, h: offer.heightCm, style: offer.style, color: offer.color,
      shop: { key: offer.workshop, name: offer.workshopName, price: offer.price, localPrice: offer.localPrice, currency: offer.currency, priceFrom: offer.priceFrom, leadTime: offer.leadTime, url: offer.url, offerId: offer.id },
    });
    return this.addItem(piece, replaces);
  }

  /**
   * Tell whether a piece gets into the room: turned on its side, its two smaller sizes
   * have to pass through the widest door, with a hand's width spare.
   */
  throughDoor(packCm) {
    const doors = this.state.openings.filter((o) => o.type === "door");
    if (!doors.length) return null;
    const width = Math.max(...doors.map((o) => o.width)), [small, middle] = [...packCm].sort((a, b) => a - b);
    return { ok: small <= width - 4 && middle <= 196, doorCm: width, smallCm: small };
  }

  moveItem(id, values, options) {
    const item = this.item(id);
    if (!item) return { ok: false, reason: `There is no piece called ${id}.` };
    const moved = { ...item, ...values };
    const f = footprint(moved);
    moved.x = Math.max(0, Math.min(this.state.room.width - f.w, moved.x));
    moved.y = Math.max(0, Math.min(this.state.room.depth - f.h, moved.y));
    return this.commit((next) => { Object.assign(next.items.find((i) => i.id === id), { ...values, x: Math.round(moved.x), y: Math.round(moved.y) }); }, options);
  }

  /** Move a piece to a wall, from its start, keeping its back to the wall. */
  moveToWall(id, wall, start = null) {
    const item = this.item(id);
    if (!item) return { ok: false, reason: `There is no piece called ${id}.` };
    const length = wallLength(this.state.room, wall);
    if (item.w > length) return { ok: false, reason: `${item.name} is ${item.w} cm wide and the ${RoomRules.wallWords(wall)} is ${length} cm.` };
    const at = Math.max(0, Math.min(length - item.w, start ?? Math.round((length - item.w) / 2)));
    const placed = GapFinder.pieceIn(this.state.room, { wall, start: at, width: item.w }, item);
    return this.moveItem(id, { x: placed.x, y: placed.y, turn: TURN_FOR_WALL[wall] });
  }

  /** Turn a piece a quarter, around its middle. */
  turnItem(id) {
    const item = this.item(id);
    const f = footprint(item), turn = (item.turn + 90) % 360, g = footprint({ ...item, turn });
    return this.moveItem(id, { turn, x: Math.round(f.x + (f.w - g.w) / 2), y: Math.round(f.y + (f.h - g.h) / 2) });
  }

  resizeItem(id, values) {
    const item = this.item(id);
    if (!item?.own) return { ok: false, reason: "A workshop's piece keeps the size it was offered in. Ask for another size instead." };
    for (const value of Object.values(values)) if (!(value >= 5 && value <= 500)) return { ok: false, reason: "Sizes must be between 5 and 500 cm." };
    return this.moveItem(id, { ...values, x: item.x, y: item.y });
  }

  takeOut(id) {
    if (!this.item(id) && !this.opening(id)) return { ok: false, reason: `There is nothing called ${id} in the room.` };
    return this.commit((next) => {
      next.items = next.items.filter((item) => item.id !== id);
      next.openings = next.openings.filter((opening) => opening.id !== id);
    });
  }

  /** What the assistant reads. Plain copies, never live objects. */
  describe() {
    const { room, openings, items } = this.state;
    return {
      version: this.version,
      room: { widthCm: room.width, lengthCm: room.depth, ceilingCm: room.height, pathCm: room.walkway, walls: { top: room.width, bottom: room.width, left: room.depth, right: room.depth } },
      doorsAndWindows: openings.map((o) => ({ id: o.id, type: o.type, wall: RoomRules.wallWords(o.wall), fromStartCm: o.at, widthCm: o.width, ...(o.type === "window" ? { startsAtHeightCm: o.sill } : { opens: o.opens, hinge: o.hinge }) })),
      pieces: items.map((i) => ({ id: i.id, kind: needsOf(i.kind).label, name: i.name, widthCm: i.w, depthCm: i.d, heightCm: i.h, wall: RoomRules.wallWords(WALLS[i.turn / 90]), from: i.own ? "already owned" : i.shop.name, ...(i.shop ? { price: priceOf(i.shop), link: i.shop.url } : {}) })),
      problems: this.problems().map((p) => p.text),
      kindsToAskFor: Object.keys(KINDS),
    };
  }
}
