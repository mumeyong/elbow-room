// A workshop is somebody else's website. Its offers are checked here before anything on
// this page uses them: right shape, right kind, really fits, and links only to itself.
import { KINDS } from "../shared/furniture.js";

const TEXT = { id: 120, name: 70, leadTime: 40, note: 200, wood: 60, made: 30 };

export class OfferCheck {
  /**
   * Keep the offers this page can trust to draw, and say why it dropped the others.
   *
   * :param offers: What the workshop sent.
   * :param workshop: The workshop asked, with key, name and home.
   * :param note: The gap note it was asked with, or null when the note is not known here,
   *   as when the assistant asked. Then the gap itself is checked before a piece goes in.
   */
  static sort(offers, workshop, note = null) {
    const kept = [], dropped = [];
    for (const raw of Array.isArray(offers) ? offers.slice(0, 6) : []) {
      const reason = OfferCheck.reasonAgainst(raw, workshop, note);
      if (reason) { dropped.push(`${typeof raw?.name === "string" ? raw.name.slice(0, 40) : "An offer"}: ${reason}`); continue; }
      kept.push({
        id: `${workshop.key}/${raw.id}`, workshop: workshop.key, workshopName: workshop.name, kind: raw.kind, name: raw.name,
        widthCm: raw.widthCm, depthCm: raw.depthCm, heightCm: raw.heightCm, price: raw.price, leadTime: raw.leadTime, made: raw.made || "",
        packCm: OfferCheck.pack(raw), ...OfferCheck.localPrice(raw), ...(raw.priceFrom === true ? { priceFrom: true } : {}), note: raw.note || "", wood: raw.wood || "", color: /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color : "#b99a6b",
        style: ["straight", "bent", "salvaged"].includes(raw.style) ? raw.style : "straight", url: new URL(raw.url, workshop.home).href,
      });
    }
    return { kept, dropped };
  }

  /** A price in the workshop's own currency, shown beside the dollars when it is usable. */
  static localPrice(raw) {
    const good = /^[A-Z]{3}$/.test(raw.currency) && Number.isFinite(raw.localPrice) && raw.localPrice > 0 && raw.localPrice <= 1e10;
    return good ? { localPrice: raw.localPrice, currency: raw.currency } : {};
  }

  /** The size it travels in. Without a usable one, assume it comes in one piece. */
  static pack(raw) {
    const good = Array.isArray(raw.packCm) && raw.packCm.length === 3 && raw.packCm.every((n) => Number.isFinite(n) && n > 0 && n <= 600);
    return good ? [...raw.packCm] : [raw.widthCm, raw.depthCm, raw.heightCm];
  }

  static reasonAgainst(raw, workshop, note) {
    if (!raw || typeof raw !== "object") return "is not an offer.";
    for (const [key, max] of Object.entries(TEXT)) if (raw[key] !== undefined && (typeof raw[key] !== "string" || raw[key].length > max)) return `has no usable ${key}.`;
    if (!raw.id || !raw.name || !raw.leadTime) return "leaves out its name or lead time.";
    if (!KINDS[raw.kind]) return "is not a kind of furniture this page knows.";
    for (const key of ["widthCm", "depthCm", "heightCm"]) if (!Number.isFinite(raw[key]) || raw[key] < 5 || raw[key] > 600) return "has no usable size.";
    if (!Number.isFinite(raw.price) || raw.price < 0 || raw.price > 100000) return "has no usable price.";
    let url;
    try { url = new URL(raw.url, workshop.home); } catch { return "has a broken link."; }
    if (url.origin !== new URL(workshop.home).origin) return "links to a different website.";
    if (!note) return null;
    if (raw.kind !== note.kind) return `is not a ${KINDS[note.kind].label}.`;
    if (raw.widthCm > note.maxWidthCm || raw.depthCm > note.maxDepthCm || raw.heightCm > note.maxHeightCm) return "is bigger than the gap.";
    if (note.budget && raw.price > note.budget) return `costs $${raw.price}, over the budget.`;
    return null;
  }
}
