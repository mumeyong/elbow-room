// The floor plan: draws the room to scale and lets the visitor move things in it, by
// pointer, touch or keyboard.
import { svg, tape } from "../shared/elevation.js";
import { needsOf, readable } from "../shared/furniture.js";
import { alongWall, doorSwing, footprint, frontOf, WALLS, wallLength } from "./geometry.js";
import { RoomRules } from "./room-rules.js";

const MARGIN = 30;
const SNAP = 8;

export class PlanView {
  /**
   * :param host: The element to draw in.
   * :param store: The room.
   * :param options: onSelect(id) and gap(), the gap to mark, or null.
   */
  constructor(host, store, { onSelect, gap }) {
    this.store = store;
    this.onSelect = onSelect;
    this.gap = gap;
    this.selected = null;
    this.drag = null;
    this.root = svg("svg", { class: "plan", role: "group", "aria-label": "Floor plan. Choose a piece, door or window, then move it with the arrow keys." });
    host.append(this.root);
    this.root.addEventListener("pointerdown", (event) => this.grab(event));
    this.root.addEventListener("pointermove", (event) => this.move(event));
    for (const end of ["pointerup", "pointercancel"]) this.root.addEventListener(end, () => this.drop());
    this.root.addEventListener("keydown", (event) => this.key(event));
    this.root.addEventListener("focusin", (event) => { const id = event.target.dataset?.id; if (id && id !== this.selected) this.select(id); });
    new ResizeObserver(() => this.draw()).observe(host);
  }

  select(id) {
    this.selected = id;
    this.draw();
    this.onSelect(id);
  }

  /** Redraw everything. The drawing is small, so this is quicker than it sounds. */
  draw() {
    const { room, items, openings } = this.store.state;
    const focused = this.root.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    const box = { w: room.width + 2 * MARGIN, h: room.depth + 2 * MARGIN };
    this.root.setAttribute("viewBox", `${-MARGIN} ${-MARGIN} ${box.w} ${box.h}`);
    const host = this.root.parentElement.getBoundingClientRect();
    this.px = 1 / Math.max(0.2, Math.min(host.width / box.w, host.height / box.h));
    const bad = new Set(), warn = new Set();
    for (const p of this.store.problems()) for (const id of [...p.ids, p.opening]) (p.level === "bad" ? bad : warn).add(id);
    const mark = (id) => (bad.has(id) ? " is-bad" : warn.has(id) ? " is-warn" : "") + (id === this.selected ? " is-selected" : "");
    this.root.replaceChildren(
      svg("rect", { x: -8, y: -8, width: room.width + 16, height: room.depth + 16, class: "plan-wall" }),
      svg("rect", { x: 0, y: 0, width: room.width, height: room.depth, class: "plan-floor" }),
      this.drawGap(room),
      ...items.map((item) => this.drawItem(item, mark(item.id))),
      ...openings.map((o) => this.drawOpening(room, o, mark(o.id))),
      this.drawSizes(room),
    );
    if (focused) this.root.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  drawGap(room) {
    const gap = this.gap();
    const group = svg("g", { class: "plan-gap" });
    if (!gap) return group;
    const area = alongWall(room, gap.wall, gap.start, gap.width, gap.depth);
    group.append(svg("rect", { x: area.x, y: area.y, width: area.w, height: area.h, class: "plan-gap-area" }));
    const size = 13;
    const strip = tape(gap.width, 0, size);
    const at = { north: `translate(${gap.start} ${gap.depth - size})`, south: `translate(${gap.start} ${room.depth - gap.depth})`, west: `translate(${gap.depth} ${gap.start}) rotate(90)`, east: `translate(${room.width - gap.depth + size} ${gap.start}) rotate(90)` }[gap.wall];
    strip.setAttribute("transform", at);
    // Write in the part the tape leaves free, on one line when the gap is shallow.
    const clear = gap.depth - size, along = gap.start + gap.width / 2;
    const middle = alongWall(room, gap.wall, along, 0, clear / 2);
    const cx = gap.wall === "west" ? middle.w : gap.wall === "east" ? room.width - middle.w : along;
    const cy = gap.wall === "north" ? middle.h : gap.wall === "south" ? room.depth - middle.h : along;
    const upright = gap.wall === "west" || gap.wall === "east";
    const words = (y, name, px, text) => svg("text", { x: cx, y: cy + y, class: name, "font-size": px, transform: upright ? `rotate(-90 ${cx} ${cy})` : null }, text);
    group.append(strip);
    if (clear > 40 * this.px) group.append(words(6 * this.px, "plan-gap-text", 22 * this.px, `${gap.width}`), words(20 * this.px, "plan-gap-unit", 12.5 * this.px, "cm free"));
    else { const px = Math.min(18 * this.px, clear * 0.8); group.append(words(px * 0.36, "plan-gap-text", px, `${gap.width} cm`)); }
    return group;
  }

  drawItem(item, mark) {
    const f = footprint(item), needs = needsOf(item.kind), paint = item.own ? null : readable(item.color);
    const group = svg("g", { class: `plan-item${item.own ? " is-own" : ""}${mark}`, tabindex: 0, role: "button", "data-id": item.id, "aria-label": `${item.name}, ${item.w} by ${item.d} cm, ${RoomRules.wallWords(WALLS[item.turn / 90])}`, style: paint && `--fill:${paint.fill};--words:${paint.words}` });
    if (needs.front && /is-(bad|warn|selected)/.test(mark)) {
      const z = frontOf(item, needs.front);
      group.append(svg("rect", { x: z.x, y: z.y, width: z.w, height: z.h, class: "plan-front" }));
    }
    group.append(svg("rect", { x: f.x, y: f.y, width: f.w, height: f.h, rx: 1.5, class: "plan-body" }));
    group.append(this.drawDetail(item));
    this.label(group, item, f);
    return group;
  }

  /** A few lines that tell a bed from a desk, drawn as if its back were to the top wall. */
  drawDetail(item) {
    const { w, d, kind } = item;
    const f = footprint(item);
    const turn = { 0: `translate(${f.x} ${f.y})`, 90: `translate(${f.x + f.w} ${f.y}) rotate(90)`, 180: `translate(${f.x + f.w} ${f.y + f.h}) rotate(180)`, 270: `translate(${f.x} ${f.y + f.h}) rotate(270)` }[item.turn];
    const lines = [];
    const rect = (x, y, rw, rh) => lines.push(`M${x} ${y}h${rw}v${rh}h${-rw}z`);
    if (kind === "bed") { if (w > 110) { rect(8, 9, w / 2 - 13, 34); rect(w / 2 + 5, 9, w / 2 - 13, 34); } else rect(10, 9, w - 20, 34); lines.push(`M0 62H${w}`); }
    else if (kind === "sofa") { rect(0, 0, w, 20); rect(0, 20, 15, d - 20); rect(w - 15, 20, 15, d - 20); lines.push(`M${w / 2} 20V${d}`); }
    else if (kind === "wardrobe") { const n = Math.max(1, Math.round(w / 50)); for (let i = 1; i < n; i++) lines.push(`M${(i * w) / n} ${d - 6}V${d}`); lines.push(`M0 ${d - 6}H${w}`); }
    else if (kind === "drawers") lines.push(`M0 ${d - 6}H${w}M${w / 2 - 7} ${d - 3}h14`);
    else if (kind === "pillar") lines.push(`M0 0L${w} ${d}M${w} 0L0 ${d}`);
    else if (kind === "shelf") lines.push(`M0 3H${w}`);
    return svg("path", { d: lines.join(""), transform: turn, class: "plan-detail" });
  }

  label(group, item, f) {
    const size = 13 * this.px;
    const upright = f.w < item.name.length * size * 0.5 && f.h > f.w;
    const space = upright ? f.h : f.w, across = upright ? f.w : f.h;
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2 + (item.kind === "bed" ? 14 : 0);
    if (item.kind === "pillar" || space < item.name.length * size * 0.42 || across < size * 1.1) return;
    const two = across > size * 2.6;
    const text = (words, dy, name) => svg("text", { x: cx, y: cy + dy, class: name, "font-size": size, transform: upright ? `rotate(-90 ${cx} ${cy})` : null }, words);
    group.append(text(item.name, two ? -size * 0.15 : size * 0.35, "plan-name"));
    if (two) group.append(text(`${item.w} x ${item.d}`, size * 1.1, "plan-size"));
  }

  drawOpening(room, o, mark) {
    const slot = alongWall(room, o.wall, o.at, o.width, 8, -8);
    const group = svg("g", { class: `plan-${o.type}${mark}`, tabindex: 0, role: "button", "data-id": o.id, "aria-label": `${o.type}, ${o.width} cm wide, ${RoomRules.wallWords(o.wall)}` });
    // A finger needs a wider target than the wall is thick.
    const hold = alongWall(room, o.wall, o.at, o.width, 26, -18);
    group.append(svg("rect", { x: hold.x, y: hold.y, width: hold.w, height: hold.h, class: "plan-hold" }), svg("rect", { x: slot.x, y: slot.y, width: slot.w, height: slot.h, class: "plan-slot" }));
    if (o.type === "door") {
      const s = doorSwing(room, o), out = o.opens === "out" ? -1 : 1;
      const side = o.wall === "north" || o.wall === "south";
      const dx = side ? s.dx : s.dx * out, dy = side ? s.dy * out : s.dy;
      const closed = side ? { x: s.cx + dx * s.r, y: s.cy } : { x: s.cx, y: s.cy + dy * s.r };
      const open = side ? { x: s.cx, y: s.cy + dy * s.r } : { x: s.cx + dx * s.r, y: s.cy };
      const sweep = (open.x - s.cx) * (closed.y - s.cy) - (open.y - s.cy) * (closed.x - s.cx) > 0 ? 1 : 0;
      group.append(svg("path", { d: `M${s.cx} ${s.cy}L${open.x} ${open.y}A${s.r} ${s.r} 0 0 ${sweep} ${closed.x} ${closed.y}Z`, class: "plan-swing" }), svg("line", { x1: s.cx, y1: s.cy, x2: open.x, y2: open.y, class: "plan-leaf" }));
    } else {
      const flat = slot.w > slot.h;
      group.append(svg("line", { x1: flat ? slot.x : slot.x + 4, y1: flat ? slot.y + 4 : slot.y, x2: flat ? slot.x + slot.w : slot.x + 4, y2: flat ? slot.y + 4 : slot.y + slot.h, class: "plan-glass" }));
    }
    return group;
  }

  drawSizes(room) {
    const size = 13 * this.px;
    return svg("g", { class: "plan-sizes" },
      svg("text", { x: room.width / 2, y: -MARGIN + size * 1.05, "font-size": size }, `${room.width} cm`),
      svg("text", { x: -MARGIN + size, y: room.depth / 2, "font-size": size, transform: `rotate(-90 ${-MARGIN + size} ${room.depth / 2})` }, `${room.depth} cm`));
  }

  point(event) {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(this.root.getScreenCTM().inverse());
    return { x: p.x, y: p.y };
  }

  grab(event) {
    if (event.button) return;
    const id = event.target.closest("[data-id]")?.dataset.id || null;
    if (id !== this.selected) this.select(id);
    if (!id) return;
    event.preventDefault();
    this.root.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    const p = this.point(event), item = this.store.item(id);
    this.drag = { id, dx: item ? p.x - item.x : 0, dy: item ? p.y - item.y : 0, moved: false, from: p };
    this.root.setPointerCapture(event.pointerId);
  }

  move(event) {
    if (!this.drag) return;
    const p = this.point(event);
    if (!this.drag.moved) {
      if (Math.hypot(p.x - this.drag.from.x, p.y - this.drag.from.y) < 3 * this.px) return;
      this.drag.moved = true;
      this.store.mark();
      this.root.classList.add("is-dragging");
    }
    const item = this.store.item(this.drag.id);
    if (item) this.store.moveItem(item.id, this.snap(item, p.x - this.drag.dx, p.y - this.drag.dy), { quiet: true });
    else this.slideOpening(this.store.opening(this.drag.id), p);
  }

  drop() {
    if (this.drag?.moved) { this.root.classList.remove("is-dragging"); this.store.settle(); }
    this.drag = null;
  }

  /** Pull a piece to a wall or to a neighbour's edge when it comes close. */
  snap(item, x, y) {
    const { room, items } = this.store.state;
    const f = footprint(item);
    const others = items.filter((other) => other !== item).map(footprint);
    const pick = (value, size, edges) => {
      let best = value, near = SNAP;
      for (const edge of edges) for (const at of [edge, edge - size]) if (Math.abs(at - value) < near) { near = Math.abs(at - value); best = at; }
      return Math.round(best);
    };
    return { x: pick(x, f.w, [0, room.width, ...others.flatMap((r) => [r.x, r.x + r.w])]), y: pick(y, f.h, [0, room.depth, ...others.flatMap((r) => [r.y, r.y + r.h])]) };
  }

  /** Doors and windows run along the walls, to whichever wall the pointer is nearest. */
  slideOpening(o, p) {
    const { room } = this.store.state;
    const away = { north: p.y, south: room.depth - p.y, west: p.x, east: room.width - p.x };
    const wall = WALLS.reduce((a, b) => (Math.abs(away[b]) + 4 < Math.abs(away[a]) ? b : a), o.wall);
    const along = wall === "north" || wall === "south" ? p.x : p.y;
    const at = Math.round(Math.max(0, Math.min(wallLength(room, wall) - o.width, along - o.width / 2)));
    this.store.changeOpening(o.id, { wall, at }, { quiet: true });
  }

  key(event) {
    const id = event.target.dataset?.id;
    if (!id) return;
    const step = event.shiftKey ? 1 : 5;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    const item = this.store.item(id), o = this.store.opening(id);
    if (by) {
      event.preventDefault();
      if (item) this.store.moveItem(id, { x: item.x + by[0], y: item.y + by[1] });
      else if (o) this.store.changeOpening(id, { at: Math.max(0, Math.min(wallLength(this.store.state.room, o.wall) - o.width, o.at + (o.wall === "north" || o.wall === "south" ? by[0] : by[1]))) });
    } else if (item && event.key.toLowerCase() === "r" && !event.ctrlKey && !event.metaKey) { event.preventDefault(); this.store.turnItem(id); }
    else if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); this.select(null); this.store.takeOut(id); }
    else if (event.key === "Escape") this.select(null);
  }
}
