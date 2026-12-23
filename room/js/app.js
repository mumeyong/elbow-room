// The page: connects the room, the two drawings, the workshops and the controls.
import { elevation } from "../shared/elevation.js";
import { KINDS, needsOf, OWN_KINDS } from "../shared/furniture.js";
import { priceOf } from "../shared/money.js";
import { alongWall, footprint, overlap, WALL_NAMES, WALLS } from "./geometry.js";
import { OfferCheck } from "./offer-check.js";
import { PlanView } from "./plan-view.js";
import { RoomStore } from "./room-store.js";
import { Workshops } from "./workshops.js";

const $ = (selector) => document.querySelector(selector);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const capital = (text) => text[0].toUpperCase() + text.slice(1);

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "on") for (const [name, handler] of Object.entries(value)) node.addEventListener(name, handler);
    else if (key in node && key !== "list") node[key] = value; else node.setAttribute(key, value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== ""));
  return node;
}

function storage() {
  try { return window.localStorage; } catch { return null; }
}

export class RoomPage {
  constructor() {
    this.store = new RoomStore(storage());
    this.workshops = new Workshops(storage());
    this.need = { kind: "desk", width: KINDS.desk.wish, budget: 300, replacing: null, gapId: null };
    this.gaps = [];
    this.asked = new Map();
    this.selected = null;
    this.plan = new PlanView($("#plan"), this.store, { onSelect: (id) => { this.selected = id; this.drawInspector(); }, gap: () => this.openGap() });
    this.view = null;
    this.start3D();
    this.store.onChange(() => this.changed());
    this.workshops.onChange(() => { this.drawLedger(); });
    this.bindControls();
    this.changed();
    this.drawLedger();
  }

  async start3D() {
    try {
      const { RoomView } = await import("./room-view.js");
      this.view = new RoomView($("#view3d"), this.store, { gap: () => this.openGap() });
      this.view.draw();
    } catch (error) {
      console.warn("No 3D view", error);
      $("#view3d").replaceChildren(el("p", { className: "view-none", textContent: "This browser cannot show the 3D view. The plan has everything you need." }));
      $("#turns").hidden = true;
    }
  }

  // ---- What is going on in the room ----

  gap() { return this.gaps.find((gap) => gap.id === this.need.gapId) || null; }

  /** The gap to mark on the drawings: none while a piece stands in it. */
  openGap() {
    const gap = this.gap(), standing = this.store.item(this.need.replacing);
    if (!gap || (standing && overlap(footprint(standing), alongWall(this.store.state.room, gap.wall, gap.start, gap.width, gap.depth)))) return null;
    return gap;
  }

  /** :param wall: Prefer a gap on this wall, when looking for a replacement there. */
  measure(wall = this.gap()?.wall) {
    if (this.need.replacing && !this.store.item(this.need.replacing)) this.need.replacing = null;
    this.gaps = this.store.gaps(this.need.kind, this.need.replacing);
    const keep = this.gaps.find((g) => g.id === this.need.gapId) || this.gaps.find((g) => g.wall === wall) || this.gaps[0];
    this.need.gapId = keep?.id || null;
  }

  note() {
    const gap = this.gap();
    return gap ? Workshops.note(this.need.kind, gap, this.need.width, this.need.budget) : null;
  }

  /** Redraw after any change, once per frame however many changes there were. */
  changed(wall) {
    this.measure(wall);
    if (this.waiting) return;
    this.waiting = requestAnimationFrame(() => { this.waiting = null; this.draw(); });
  }

  draw() {
    const chat = $("#assistant"), top = chat.getBoundingClientRect().top;
    this.plan.draw();
    this.view?.draw();
    this.drawInspector();
    this.drawProblems();
    this.drawGap();
    this.drawWorkshops();
    $("#undo").disabled = !this.store.past.length;
    const { room } = this.store.state;
    $("#views").classList.toggle("is-wide", room.width > room.depth * 1.35);
    // Offers appear above the chat. Someone reading the chat should not lose their place.
    if (top < window.innerHeight * 0.4 || chat.contains(document.activeElement)) window.scrollBy({ top: chat.getBoundingClientRect().top - top, behavior: "instant" });
  }

  // ---- Under the drawing: what is selected, and what is wrong ----

  field(label, value, apply, { min = 5, max = 1200 } = {}) {
    const input = el("input", { type: "number", inputMode: "numeric", value: String(value), min, max });
    input.addEventListener("change", () => {
      const result = input.value === "" ? { ok: false, reason: `Give a number for ${label.toLowerCase()}.` } : apply(Math.round(Number(input.value)));
      if (!result.ok) { this.say(result.reason); input.value = String(value); }
    });
    return el("label", {}, label, input);
  }

  button(text, run, className = "plain") { return el("button", { type: "button", className, textContent: text, on: { click: run } }); }

  drawInspector() {
    const box = $("#inspector");
    // Typing in a field must not be interrupted by a redraw.
    if (box.contains(document.activeElement) && document.activeElement.tagName === "INPUT" && box.dataset.for === String(this.selected) && box.dataset.version === String(this.store.version)) return;
    const { room } = this.store.state, item = this.store.item(this.selected), o = this.store.opening(this.selected);
    const parts = [];
    if (item) {
      parts.push(el("h2", { textContent: item.name }));
      if (item.own) {
        const size = (key) => (value) => this.store.resizeItem(item.id, { [key]: value });
        parts.push(this.field("Width", item.w, size("w"), { max: 500 }), this.field("Depth", item.d, size("d"), { max: 500 }), this.field("Height", item.h, size("h"), { max: 500 }));
      } else parts.push(el("p", { textContent: `${item.w} x ${item.d} x ${item.h} cm, ${priceOf(item.shop)}, from ${item.shop.name}.` }));
      parts.push(this.button("Turn", () => this.store.turnItem(item.id)), this.button("Take out", () => this.takeOut(item.id)));
      if (KINDS[item.kind]) parts.push(this.button("Find a replacement", () => this.replace(item.id)));
    } else if (o) {
      const change = (key) => (value) => this.store.changeOpening(o.id, { [key]: value });
      parts.push(el("h2", { textContent: `${capital(o.type)}, ${WALL_NAMES[o.wall]} wall` }), this.field("Width", o.width, change("width"), { min: 40, max: 400 }));
      if (o.type === "window") parts.push(this.field("Height from floor", o.sill, change("sill"), { min: 0, max: 400 }));
      else parts.push(this.button("Hinge on the other side", () => this.store.changeOpening(o.id, { hinge: o.hinge === "end" ? "start" : "end" })), this.button(o.opens === "out" ? "Open into the room" : "Open outwards", () => this.store.changeOpening(o.id, { opens: o.opens === "out" ? "in" : "out" })));
      parts.push(this.button("Take out", () => this.takeOut(o.id)));
    } else {
      const set = (key) => (value) => this.store.setRoom({ [key]: value });
      const path = el("select", { on: { change: (event) => this.store.setRoom({ walkway: Number(event.target.value) }) } }, [[60, "60 cm"], [75, "75 cm"], [90, "90 cm, wheelchair"]].map(([value, text]) => new Option(text, value, false, value === room.walkway)));
      const add = el("select", { on: { change: (event) => this.add(event.target.value) } }, new Option("Choose", ""), new Option("a door", "door"), new Option("a window", "window"),
        el("optgroup", { label: "Furniture you own" }, Object.entries(OWN_KINDS).map(([kind, k]) => new Option(k.label, kind))));
      parts.push(el("h2", { textContent: "The room" }), this.field("Width", room.width, set("width"), { min: 120 }), this.field("Length", room.depth, set("depth"), { min: 120 }), this.field("Ceiling", room.height, set("height"), { min: 180, max: 500 }),
        el("label", {}, "Walking path", path), el("label", {}, "Add to the room", add));
    }
    box.dataset.for = String(this.selected); box.dataset.version = String(this.store.version);
    box.replaceChildren(...parts);
  }

  add(what) {
    if (!what) return;
    let result = { ok: false, reason: `There is no wall left for another ${what}.` };
    if (what === "door" || what === "window") for (const wall of ["south", "north", "west", "east"]) { if (!result.ok) result = this.store.addOpening({ type: what, wall }); }
    else result = this.store.addOwn({ kind: what });
    if (result.ok) this.plan.select(result.id); else this.say(result.reason);
  }

  takeOut(id) { this.selected = null; this.plan.selected = null; const result = this.store.takeOut(id); if (!result.ok) this.say(result.reason); }

  drawProblems() {
    const problems = this.store.problems(), box = $("#problems");
    if (!problems.length) { box.replaceChildren(el("p", { className: "all-clear", textContent: `Everything works. Doors open, drawers pull out, and there is a ${this.store.state.room.walkway} cm path to every piece.` })); return; }
    box.replaceChildren(el("ul", {}, problems.map((p) => {
      const id = p.level === "bad" ? p.ids.find((x) => { const item = this.store.item(x); return item && !item.own && KINDS[item.kind]; }) : null;
      return el("li", { className: p.level === "bad" ? "is-bad" : "is-warn" }, el("span", { textContent: p.text }), id ? this.button("Find one that fits", () => this.replace(id), "link") : null);
    })));
  }

  /** Look for something to stand where this piece is now. */
  replace(id) {
    const item = this.store.item(id);
    Object.assign(this.need, { kind: item.kind, width: Math.max(KINDS[item.kind].wish, item.w), replacing: id, gapId: null });
    this.fillForm();
    this.changed(WALLS[item.turn / 90]);
    $("#find").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  say(text) {
    const box = $("#notice");
    box.textContent = text; box.hidden = false; $("#hint").hidden = true;
    clearTimeout(this.noticeTimer);
    this.noticeTimer = setTimeout(() => { box.hidden = true; $("#hint").hidden = false; }, 8000);
  }

  // ---- Finding a piece ----

  bindControls() {
    $("#undo").addEventListener("click", () => { const result = this.store.undo(); if (!result.ok) this.say(result.reason); });
    $("#start-empty").addEventListener("click", () => { this.forget(); this.store.reset(RoomStore.empty()); this.say("The room is empty. Undo brings the old one back."); });
    $("#start-sample").addEventListener("click", () => { this.forget(); this.store.reset(RoomStore.sample()); });
    $("#turn-left").addEventListener("click", () => this.view?.turn(-Math.PI / 4));
    $("#turn-right").addEventListener("click", () => this.view?.turn(Math.PI / 4));
    $("#kinds").append(...Object.entries(KINDS).map(([kind, k]) => el("label", {}, el("input", { type: "radio", name: "kind", value: kind }), el("span", { textContent: capital(k.label) }))));
    $("#kinds").addEventListener("change", (event) => { Object.assign(this.need, { kind: event.target.value, width: KINDS[event.target.value].wish, replacing: null, gapId: null }); this.fillForm(); this.changed(); });
    $("#wish").addEventListener("input", (event) => { const value = Math.round(Number(event.target.value)); if (value >= 10) { this.need.width = value; this.changed(); } });
    $("#budget").addEventListener("input", (event) => { const value = Math.round(Number(event.target.value)); this.need.budget = value > 0 ? value : null; this.changed(); });
    $("#ask-all").addEventListener("click", () => this.askAll());
    $("#add-workshop").addEventListener("submit", (event) => { event.preventDefault(); this.addWorkshop(); });
    this.fillForm();
  }

  forget() { this.selected = null; this.plan.selected = null; this.asked.clear(); Object.assign(this.need, { replacing: null, gapId: null }); }

  fillForm() {
    for (const input of document.querySelectorAll('input[name="kind"]')) input.checked = input.value === this.need.kind;
    if (document.activeElement !== $("#wish")) $("#wish").value = this.need.width;
    if (document.activeElement !== $("#budget")) $("#budget").value = this.need.budget || "";
  }

  drawGap() {
    const gap = this.gap(), kind = KINDS[this.need.kind], box = $("#gap");
    const standing = this.need.replacing && this.store.item(this.need.replacing);
    if (!gap) {
      box.replaceChildren(el("p", { className: "gap-none", textContent: `There is no place for a ${kind.label} here. It needs ${kind.minWidth} cm of free wall and ${kind.front} cm of floor in front ${kind.why}. Move something on the plan, or try another piece.` }));
      return;
    }
    const low = gap.height < this.store.state.room.height;
    box.replaceChildren(
      el("p", { className: "gap-size" }, el("strong", { textContent: `${gap.width} cm` }), ` free on the ${gap.place}, ${gap.depth} cm deep and ${low ? `${gap.height} cm high, up to the window` : `clear to the ceiling at ${gap.height} cm`}.`),
      ...(standing ? [el("p", { className: "gap-stand", textContent: `Measured as if ${standing.name} were not there.` })] : []),
      ...(this.gaps.length > 1 ? [el("div", { className: "gap-others", role: "group", "aria-label": "Which gap" }, this.gaps.map((g) => el("button", { type: "button", className: "plain", textContent: `${capital(g.place.replace(" wall", ""))}, ${g.width} cm`, "aria-pressed": String(g.id === gap.id), on: { click: () => { this.need.gapId = g.id; this.changed(); } } })))] : []));
  }

  /** Workshops worth asking: those that make this kind, and those we know nothing about. */
  makers() { return this.workshops.list.filter((w) => !w.kinds || w.kinds.includes(this.need.kind)); }

  drawWorkshops() {
    const note = this.note(), list = $("#workshop-list");
    $("#note").hidden = !note; $("#ask-all").hidden = !note; list.hidden = !note;
    if (!note) return;
    $("#note-text").textContent = Workshops.words(note);
    const makers = this.makers(), others = this.workshops.list.filter((w) => !makers.includes(w));
    const open = makers.filter((w) => !same(this.asked.get(w.key)?.note, note));
    $("#ask-all").textContent = open.length === makers.length ? `Send this to all ${makers.length}` : `Send this to the other ${open.length}`;
    $("#ask-all").hidden = open.length < 2;
    const focused = list.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    list.replaceChildren(...makers.map((w) => this.drawWorkshop(w, note)));
    $("#not-makers").textContent = others.length ? `${others.map((w) => w.name).join(" and ")} ${others.length > 1 ? "do" : "does"} not make a ${KINDS[this.need.kind].label}, so there is nothing to ask.` : "";
    if (focused) list.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  drawWorkshop(w, note) {
    const answer = this.asked.get(w.key), current = answer && same(answer.note, note);
    const ask = (text, className) => { const b = this.button(text, () => this.ask(w), className); b.dataset.key = `ask-${w.key}`; return b; };
    const head = el("div", { className: "workshop-head" }, el("div", {}, el("h3", { textContent: w.name }), el("p", { textContent: w.about }), w.added ? null : el("p", { textContent: w.demo ? "Made up for this demo" : w.draft ? "Draft, not yet checked by the workshop" : `A real workshop${w.place ? ` in ${w.place}` : ""}` })));
    const row = el("li", { className: "workshop" }, head);
    if (answer?.busy) head.append(el("p", { className: "busy", role: "status", textContent: "Asking" }));
    else if (!answer) head.append(ask(`Ask ${w.name}`, "ask"));
    else if (!current) {
      const was = answer.note.kind === note.kind ? `You asked about ${answer.note.maxWidthCm} x ${answer.note.maxDepthCm} cm${answer.note.budget !== note.budget ? " with another budget" : ""}. The note has changed since.` : `You last asked about a ${KINDS[answer.note.kind].label}.`;
      row.append(el("p", { className: "workshop-stale", textContent: was })); head.append(ask("Ask again", "ask"));
    }
    if (w.added) head.append(this.button("Remove", () => { this.asked.delete(w.key); this.workshops.drop(w.key); this.draw(); }));
    if (answer && !answer.busy && answer.note.kind === note.kind) {
      if (answer.reason && !answer.offers.length) row.append(el("p", { className: "workshop-none", textContent: answer.reason }));
      for (const text of answer.dropped) row.append(el("p", { className: "workshop-none", textContent: `Left out. ${text}` }));
      for (const offer of answer.offers) row.append(this.drawOffer(offer, answer));
      if (!answer.ok) head.append(ask("Try again", "ask"));
    }
    return row;
  }

  drawOffer(offer, answer) {
    const gap = this.gap(), here = this.store.state.items.find((item) => item.shop?.offerId === offer.id);
    const fits = gap && offer.widthCm <= gap.width && offer.depthCm <= gap.depth && offer.heightCm <= gap.height;
    const door = this.store.throughDoor(offer.packCm), spare = gap ? gap.width - offer.widthCm : 0;
    const drawing = elevation({ kind: offer.kind, w: offer.widthCm, d: offer.depthCm, h: offer.heightCm, style: offer.style, color: offer.color }, { width: answer.gap.width, height: answer.gap.height }, { label: `${offer.name} drawn to scale in a ${answer.gap.width} cm gap` });
    const action = here ? this.button("Take it out", () => this.takeOut(here.id)) : this.button("Stand it in the room", () => { const result = this.putInRoom(offer.id); if (!result.ok) this.say(result.reason); }, "stand");
    action.dataset.key = `stand-${offer.id}`;
    if (!here && !fits) action.disabled = true;
    return el("article", { className: `offer${here ? " is-here" : ""}` }, drawing, el("div", { className: "offer-words" },
      el("h4", {}, el("a", { href: offer.url, target: "_blank", rel: "noopener", textContent: offer.name })),
      el("p", { className: "offer-size", textContent: `${offer.widthCm} x ${offer.depthCm} x ${offer.heightCm} cm` }),
      el("p", {}, el("strong", { textContent: priceOf(offer) }), `, ${offer.made ? `${offer.made}, ` : ""}${offer.leadTime}`),
      offer.note ? el("p", { textContent: offer.note }) : null,
      here ? el("p", { className: "offer-fit", textContent: "Standing in your room now." }) : el("p", { className: "offer-fit", textContent: fits ? `Leaves ${spare} cm of the ${gap.width} cm gap.` : "Does not fit the gap as it is now." }),
      door ? el("p", { className: door.ok ? "offer-door" : "offer-door is-bad", textContent: door.ok ? `Gets through your ${door.doorCm} cm door.` : `Too big for your ${door.doorCm} cm door: it travels ${offer.packCm.join(" x ")} cm.` }) : null,
      action));
  }

  async ask(workshop) {
    const note = this.note(), gap = this.gap();
    if (!note) return;
    this.asked.set(workshop.key, { busy: true, note, gap, offers: [], dropped: [] });
    this.draw();
    const answer = await this.workshops.ask(workshop, note);
    this.asked.set(workshop.key, { ...answer, note, gap, replacing: this.need.replacing });
    this.draw();
  }

  askAll() {
    const note = this.note();
    return Promise.all(this.makers().filter((w) => !same(this.asked.get(w.key)?.note, note)).map((w) => this.ask(w)));
  }

  async addWorkshop() {
    const input = $("#workshop-address"), status = $("#add-status");
    status.textContent = `Reading that site's agent manifest.`;
    const result = await this.workshops.add(input.value.trim());
    status.textContent = result.ok ? `${result.workshop.name} is on the list, and learns nothing until you press its button. The assistant asks only the workshops that were here from the start.` : result.reason;
    if (result.ok) { input.value = ""; this.draw(); }
  }

  /**
   * Stand an offer in the room. The page's button and the assistant both use it. It
   * measures again first, because the room may have changed since the workshop answered.
   */
  putInRoom(offerId) {
    let offer = null, answer = null;
    for (const entry of this.asked.values()) for (const o of entry.offers) if (o.id === offerId) { offer = o; answer = entry; }
    if (!offer) return { ok: false, reason: "That offer is not on the page. Ask the workshops first." };
    if (this.store.state.items.some((item) => item.shop?.offerId === offerId)) return { ok: false, reason: `${offer.name} is already in the room.` };
    const replacing = this.store.item(this.need.replacing) && this.store.item(this.need.replacing).kind === offer.kind ? this.need.replacing : null;
    const fits = (g) => offer.widthCm <= g.width && offer.depthCm <= g.depth && offer.heightCm <= g.height;
    const gaps = this.store.gaps(offer.kind, replacing);
    const gap = [gaps.find((g) => g.id === this.need.gapId), gaps.find((g) => g.wall === answer.gap.wall), ...gaps].find((g) => g && fits(g));
    if (!gap) return { ok: false, reason: `${offer.name} no longer fits. The room has changed since ${offer.workshopName} answered.` };
    const result = this.store.addOffer(offer, gap, replacing);
    if (!result.ok) return result;
    Object.assign(this.need, { kind: offer.kind, replacing: result.id, gapId: gap.id });
    this.fillForm();
    this.changed();
    return { ...result, placed: `${offer.name} on the ${gap.place}` };
  }

  // ---- What the assistant calls ----

  describe() {
    return { ...this.store.describe(), notesSentToWorkshops: this.workshops.log.slice(0, 12).map((entry) => ({ workshop: entry.workshop, exactlyWhatWasSent: entry.sent })) };
  }

  assistantFindGap({ kind, budget, widthCm, replacing }) {
    if (replacing && !this.store.item(replacing)) return { ok: false, field: "replacing", reason: `There is no piece called ${replacing}. Read the room again.` };
    Object.assign(this.need, { kind, budget: budget || null, width: widthCm || KINDS[kind].wish, replacing: replacing || null, gapId: null });
    this.fillForm();
    this.changed();
    const makers = this.makers().map((w) => w.name);
    if (!this.gaps.length) return { ok: false, reason: `There is no place for a ${KINDS[kind].label}: it needs ${KINDS[kind].minWidth} cm of free wall and ${KINDS[kind].front} cm in front ${KINDS[kind].why}.` };
    return {
      ok: true, kind, workshopsThatMakeIt: makers,
      gaps: this.gaps.map((g) => ({ gapId: g.id, wall: g.place, widthCm: g.width, depthCm: g.depth, heightCm: g.height, askWorkshopsWith: Workshops.words(Workshops.note(kind, g, this.need.width, this.need.budget)) })),
    };
  }

  /**
   * Put what the workshops sent on the page. The offers come past the AI model, as
   * private context, so the sizes and prices here are the workshops' own.
   */
  assistantShowOffers({ gapId, kind }, sent) {
    if (kind !== this.need.kind) return { ok: false, field: "kind", reason: `The page is looking for a ${KINDS[this.need.kind].label}. Call website_find_gap for a ${KINDS[kind].label} first.` };
    const gap = this.gaps.find((g) => g.id === gapId);
    if (!gap) return { ok: false, field: "gapId", reason: "That gap is gone. Call website_find_gap again." };
    this.need.gapId = gapId;
    const note = this.note(), shown = [], left = [];
    for (const w of this.workshops.list) {
      const raw = sent[`${w.network}_offers`];
      if (!Array.isArray(raw)) continue;
      const { kept, dropped } = OfferCheck.sort(raw, w, note);
      this.asked.set(w.key, { ok: true, note, gap, offers: kept, dropped, reason: kept.length ? "" : `${w.name} had nothing for this gap.` });
      const entry = this.workshops.log.find((x) => x.workshop === w.name && x.byAssistant && !x.closed);
      if (entry) { entry.closed = true; entry.result = kept.length ? `${kept.length} ${kept.length === 1 ? "piece" : "pieces"} offered` : "Nothing that fits"; }
      for (const o of kept) shown.push({ offerId: o.id, workshop: w.name, name: o.name, sizeCm: `${o.widthCm} wide x ${o.depthCm} deep x ${o.heightCm} high`, price: priceOf(o), leadTime: o.leadTime, leavesCm: gap.width - o.widthCm, getsThroughDoor: this.store.throughDoor(o.packCm)?.ok ?? "no door drawn", note: o.note, link: o.url });
      left.push(...dropped);
    }
    this.changed(); this.drawLedger();
    if (!shown.length) return { ok: false, reason: left.length ? `Nothing usable came back. ${left.join(" ")}` : "No workshop has sent an offer for this question. Ask them first, in the same turn." };
    return { ok: true, offers: shown, leftOut: left };
  }

  setOpening({ id, ...values }) {
    for (const key of Object.keys(values)) if (values[key] === undefined) delete values[key];
    if (id) {
      if (!this.store.opening(id)) return { ok: false, field: "id", reason: `There is no door or window called ${id}.` };
      delete values.type;
      return this.store.changeOpening(id, values);
    }
    if (!values.type || !values.wall) return { ok: false, reason: "To add one, say whether it is a door or a window, and which wall." };
    return this.store.addOpening(values);
  }

  /** Called when the assistant's request really goes to a workshop. */
  assistantAsked(host, text) {
    const w = this.workshops.byHost(host);
    this.workshops.record({ workshop: w?.name || host, host, sent: text, byAssistant: true, result: "Asked by the assistant" });
  }

  drawLedger() {
    const log = this.workshops.log, body = $("#ledger-rows");
    $("#ledger-empty").hidden = log.length > 0; $("#ledger-table").hidden = !log.length;
    body.replaceChildren(...log.map((entry) => el("tr", {},
      el("th", { scope: "row" }, entry.workshop, el("span", { textContent: `${entry.host}, ${entry.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` })),
      el("td", { textContent: entry.sent }), el("td", { textContent: entry.result }))));
  }
}

export class App { static page = new RoomPage(); }
