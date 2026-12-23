// Works out which of a workshop's pieces fit a gap, how big to make them, and the price.
// The page's form, the page's assistant and visiting sites all call this one function.
import { KINDS } from "../shared/furniture.js";
import { priceOf } from "../shared/money.js";

const SLACK = 2;

export class Quote {
  /**
   * Answer a gap note.
   *
   * :param workshop: The workshop's own data, from workshop.js.
   * :param note: kind, maxWidthCm, maxDepthCm, maxHeightCm and an optional budget.
   * :param home: The workshop's web address, for the links.
   * :return: offers, best first, and a reason when there are none.
   */
  static answer(workshop, note, home) {
    const pieces = Quote.pieces(workshop).filter((piece) => piece.kind === note.kind);
    if (!pieces.length) {
      return { ok: true, workshop: workshop.name, offers: [], reason: `${workshop.name} does not make a ${KINDS[note.kind].label}. It makes ${workshop.makes}.` };
    }
    const offers = [], reasons = [];
    for (const piece of pieces) {
      const found = Quote.fit(workshop, piece, note);
      if (found.size) offers.push(Quote.offer(workshop, piece, found.size, home, found.remark));
      else reasons.push(found.reason);
    }
    offers.sort((a, b) => b.widthCm - a.widthCm || a.price - b.price);
    return { ok: true, workshop: workshop.name, offers, reason: offers.length ? "" : reasons.join(" ") };
  }

  /**
   * The workshop's pieces, each with its sizes. A maker who works to any size lists none,
   * so the usual sizes for that kind of furniture stand in, as a suggestion.
   */
  static pieces(workshop) {
    return workshop.pieces.map((piece) => {
      if (!piece.anySize) return piece;
      const usual = KINDS[piece.kind], heights = [];
      for (let h = usual.minHeight; h < usual.height; h += 10) heights.push(h);
      return { ...piece, widths: { min: usual.minWidth, max: usual.wish * 2 }, depths: usual.depths, heights: [...heights, usual.height] };
    });
  }

  /**
   * Find the biggest size of one piece that goes in the gap and stays in the budget.
   * It leaves 2 cm at the side and the top, so the piece can be moved in.
   */
  static fit(workshop, piece, note) {
    const widths = Quote.widths(piece).filter((w) => w <= note.maxWidthCm - SLACK);
    const depths = piece.depths.filter((d) => d <= note.maxDepthCm);
    const heights = piece.heights.filter((h) => h <= note.maxHeightCm - SLACK);
    if (piece.anySize && !(widths.length && depths.length && heights.length)) return { reason: `That gap is too small for a ${KINDS[piece.kind].label}.` };
    if (!widths.length) return { reason: `${piece.name} starts at ${Math.min(...Quote.widths(piece))} cm wide, plus ${SLACK} cm to move it in.` };
    if (!depths.length) return { reason: `${piece.name} is at least ${Math.min(...piece.depths)} cm deep.` };
    if (!heights.length) return { reason: `${piece.name} is at least ${Math.min(...piece.heights)} cm tall.` };
    const widest = Math.max(...widths);
    const affordable = [];
    for (const w of widths) for (const d of depths) for (const h of heights) {
      const price = Quote.price(workshop, piece, w, d, h).price;
      if (!note.budget || price <= note.budget) affordable.push({ w, d, h, rank: w * 1e6 + d * 1e3 + h });
    }
    if (!affordable.length) return { reason: `${piece.name} starts at ${priceOf({ ...Quote.price(workshop, piece, Math.min(...widths), Math.min(...depths), Math.min(...heights)), priceFrom: false })} for this gap.` };
    const size = affordable.reduce((a, b) => (b.rank > a.rank ? b : a));
    const remark = size.w < widest && piece.widths.min ? `Made ${size.w} cm wide instead of ${widest} to stay within $${note.budget}.` : "";
    return { size, remark };
  }

  static widths(piece) {
    if (Array.isArray(piece.widths)) return piece.widths;
    const all = [];
    for (let w = piece.widths.min; w <= piece.widths.max; w += 1) all.push(w);
    return all;
  }

  /**
   * Price one size in the workshop's own currency, and in dollars to compare.
   *
   * Without a money block the prices in workshop.js are dollars. With one, dollars are
   * rounded up, so a piece never turns out dearer than the budget it was offered for.
   *
   * :return: price in dollars, with localPrice and currency when it is another one, and
   *   priceFrom when the workshop names only a starting price.
   */
  static price(workshop, piece, w, d, h) {
    const p = piece.price;
    const raw = p.from + (w - Math.min(...Quote.widths(piece))) * (p.perWidth || 0) + (d - Math.min(...piece.depths)) * (p.perDepth || 0) + (h - Math.min(...piece.heights)) * (p.perHeight || 0);
    const money = workshop.money, open = p.open ? { priceFrom: true } : {};
    if (!money) return { price: Math.round(raw / 5) * 5, ...open };
    const localPrice = Math.round(raw / money.roundTo) * money.roundTo;
    return { price: Math.ceil(localPrice / money.perDollar), localPrice, currency: money.currency, ...open };
  }

  static offer(workshop, piece, { w, d, h }, home, remark = "") {
    const link = new URL("./", home);
    link.search = new URLSearchParams({ piece: piece.id, w, d, h }).toString();
    link.hash = "sizes";
    return {
      id: `${piece.id}-${w}x${d}x${h}`, kind: piece.kind, name: piece.name, widthCm: w, depthCm: d, heightCm: h,
      ...Quote.price(workshop, piece, w, d, h), leadTime: Quote.weeks(piece), made: Array.isArray(piece.widths) ? "stock size" : "made to size",
      packCm: piece.flat ? [Math.max(w, h), Math.max(d, Math.min(w, h, 60)), 14] : [w, d, h],
      wood: workshop.wood, note: remark || (piece.anySize ? `${piece.note} We agree the final size with you.` : piece.note), color: workshop.woodColor, style: workshop.style, url: link.href,
    };
  }

  /** Price one exact size, as asked for in a link from another site. */
  static exact(workshop, id, w, d, h, home) {
    const piece = Quote.pieces(workshop).find((p) => p.id === id);
    if (!piece || !Quote.widths(piece).includes(w) || !piece.depths.includes(d) || !piece.heights.includes(h)) return null;
    return Quote.offer(workshop, piece, { w, d, h }, home);
  }

  static weeks(piece) {
    if (!piece.weeks) return "lead time on request";
    return `${piece.weeks} ${piece.weeks === 1 ? "week" : "weeks"}`;
  }

  static catalog(workshop) {
    return Quote.pieces(workshop).map((piece) => {
      if (piece.anySize) return { id: piece.id, kind: piece.kind, name: piece.name, note: piece.note, sizes: "Made to the size you need.", price: priceOf(Quote.price(workshop, piece, piece.widths.min, Math.min(...piece.depths), Math.min(...piece.heights))), leadTime: Quote.weeks(piece), arrives: piece.arrives };
      const widths = Quote.widths(piece), [w0, w1] = [Math.min(...widths), Math.max(...widths)];
      return {
        id: piece.id, kind: piece.kind, name: piece.name, note: piece.note,
        widths: Array.isArray(piece.widths) ? `${piece.widths.join(", ")} cm` : `any width from ${w0} to ${w1} cm`,
        depths: `${piece.depths.join(", ")} cm`, heights: `${piece.heights.join(", ")} cm`,
        from: priceOf(Quote.price(workshop, piece, w0, Math.min(...piece.depths), Math.min(...piece.heights))),
        to: priceOf(Quote.price(workshop, piece, w1, Math.max(...piece.depths), Math.max(...piece.heights))),
        leadTime: Quote.weeks(piece), arrives: piece.arrives || (piece.flat ? "flat, with screws and a key" : "in one piece"),
      };
    });
  }
}
