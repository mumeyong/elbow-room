// A workshop's page: the size form, the pieces and the notes, all from workshop.js.
import { WORKSHOP } from "../workshop.js";
import { elevation } from "../shared/elevation.js";
import { KINDS } from "../shared/furniture.js";
import { priceOf } from "../shared/money.js";
import { Quote } from "./quote.js";

const HOME = new URL("../", import.meta.url).href;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) if (key in node) node[key] = value; else node.setAttribute(key, value);
  node.append(...children.filter((child) => child !== null && child !== ""));
  return node;
}

export class ShopPage {
  constructor() {
    this.form = document.querySelector("#size-form");
    this.results = document.querySelector("#size-results");
    const kinds = [...new Set(WORKSHOP.pieces.map((piece) => piece.kind))];
    this.form.elements.kind.append(...kinds.map((kind) => new Option(KINDS[kind].label, kind)));
    this.form.addEventListener("submit", (event) => { event.preventDefault(); this.showSizes(this.readForm()); });
    this.listPieces();
    this.listFacts();
    const contact = this.contactLinks();
    if (contact) document.querySelector("#good-to-know").append(contact);
    this.openLink();
  }

  readForm() {
    const f = this.form.elements;
    const note = { kind: f.kind.value, maxWidthCm: Number(f.width.value), maxDepthCm: Number(f.depth.value), maxHeightCm: Number(f.height.value) };
    if (f.budget.value) note.budget = Number(f.budget.value);
    return note;
  }

  /**
   * Fill in the form and draw what fits. The page's button and its assistant both use it.
   */
  showSizes(note) {
    const f = this.form.elements;
    if ([...f.kind.options].some((option) => option.value === note.kind)) f.kind.value = note.kind;
    f.width.value = note.maxWidthCm; f.depth.value = note.maxDepthCm; f.height.value = note.maxHeightCm; f.budget.value = note.budget || "";
    const answer = Quote.answer(WORKSHOP, note, HOME);
    const gap = { width: note.maxWidthCm, height: note.maxHeightCm };
    this.results.replaceChildren(...(answer.offers.length
      ? answer.offers.map((offer) => this.sheet(offer, gap))
      : [el("p", { className: "size-none", textContent: `Nothing fits that gap. ${answer.reason}` })]));
    return { ok: true, shown: answer.offers.map((o) => `${o.name}, ${o.widthCm} x ${o.depthCm} x ${o.heightCm} cm, ${priceOf(o)}`), reason: answer.reason };
  }

  sheet(offer, gap = null) {
    const piece = { kind: offer.kind, w: offer.widthCm, d: offer.depthCm, h: offer.heightCm, style: offer.style, color: offer.color };
    return el("article", { className: "sheet" },
      elevation(piece, gap),
      el("h3", { textContent: offer.name }),
      el("p", { className: "sheet-size", textContent: `${offer.widthCm} cm wide, ${offer.depthCm} cm deep, ${offer.heightCm} cm high` }),
      el("p", { className: "sheet-price", textContent: `${priceOf(offer)}, ${offer.made}, ${/^\d/.test(offer.leadTime) ? "ready in " : ""}${offer.leadTime}` }),
      el("p", { textContent: offer.note }),
      this.contactLinks(offer));
  }

  /** A real workshop's own contacts. WhatsApp opens with the piece and size written out. */
  contactLinks(offer = null) {
    const { whatsapp, instagram } = WORKSHOP.contact || {};
    if (WORKSHOP.demo || !(whatsapp || instagram)) return null;
    const words = offer ? `Hello ${WORKSHOP.name}, I would like to ask about the ${offer.name}, ${offer.widthCm} x ${offer.depthCm} x ${offer.heightCm} cm, ${priceOf(offer)}.` : `Hello ${WORKSHOP.name}, I have a question.`;
    const link = (href, text) => el("a", { href, target: "_blank", rel: "noopener", textContent: text });
    return el("p", { className: "contact" }, whatsapp ? link(`https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(words)}`, offer ? "Ask about this piece on WhatsApp" : "Write to us on WhatsApp") : null, instagram ? link(`https://www.instagram.com/${encodeURIComponent(instagram.replace(/^@/, ""))}/`, "See our work on Instagram") : null);
  }

  /** Someone followed a link from another site, to one piece in one exact size. */
  openLink() {
    const q = new URLSearchParams(location.search);
    if (!q.has("piece")) return;
    const offer = Quote.exact(WORKSHOP, q.get("piece"), Number(q.get("w")), Number(q.get("d")), Number(q.get("h")), HOME);
    document.querySelector("#size-intro").textContent = offer ? "This is the piece and size you followed a link to. Change the gap to see others." : "That link names a size we do not make. Enter your gap to see what we do.";
    if (!offer) return;
    const f = this.form.elements;
    f.kind.value = offer.kind; f.width.value = offer.widthCm + 2; f.depth.value = offer.depthCm; f.height.value = offer.heightCm + 2;
    this.results.replaceChildren(this.sheet(offer));
  }

  listPieces() {
    document.querySelector("#piece-list").append(...Quote.catalog(WORKSHOP).map((entry) => {
      const piece = Quote.pieces(WORKSHOP).find((p) => p.id === entry.id), widths = Quote.widths(piece);
      const w = widths[Math.floor(widths.length * 0.4)], h = piece.heights.at(-1);
      return el("li", {}, elevation({ kind: piece.kind, w, d: piece.depths.at(-1), h, style: WORKSHOP.style, color: WORKSHOP.woodColor }),
        el("div", {}, el("h3", { textContent: entry.name }), el("p", { textContent: entry.note }),
          el("p", { className: "piece-sizes", textContent: entry.sizes || `Width: ${entry.widths}. Depth: ${entry.depths}. Height: ${entry.heights}.` }),
          el("p", { className: "piece-price", textContent: `${entry.price ? entry.price[0].toUpperCase() + entry.price.slice(1) : `${entry.from} to ${entry.to}`}. ${entry.leadTime[0].toUpperCase()}${entry.leadTime.slice(1)}. Arrives ${entry.arrives}.` })));
    }));
  }

  listFacts() {
    document.querySelector("#fact-list").append(...Object.entries(WORKSHOP.facts).flatMap(([name, text]) => [el("dt", { textContent: name }), el("dd", { textContent: text })]));
  }
}

export class App { static page = new ShopPage(); }
