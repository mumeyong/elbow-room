// Print what a workshop's site will quote, for its owner to check before it goes online.
//
// Usage: node scripts/price-list.mjs <workshop folder>        (after npm run build, or npm run draft)
import path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { ROOT } from "./sites.mjs";

const key = process.argv[2] || "";
const site = ["local", "draft"].map((target) => path.join(ROOT, "dist", target, key)).find((folder) => existsSync(path.join(folder, "workshop.js")));
if (!site) throw new Error(`No built workshop is called "${key}".`);
const load = (file) => import(pathToFileURL(path.join(site, file)));
const [{ WORKSHOP }, { Quote }, { priceOf }] = await Promise.all([load("workshop.js"), load("js/quote.js"), load("shared/money.js")]);
for (const piece of Quote.pieces(WORKSHOP)) {
  const widths = Quote.widths(piece), step = Math.max(1, Math.ceil((widths.length - 1) / 5));
  const shown = widths.filter((w, i) => i % step === 0 || i === widths.length - 1);
  console.log(`\n${piece.name} (${piece.kind}), ${Quote.weeks(piece)}`);
  if (piece.anySize) { console.log(`  any size   ${priceOf(Quote.price(WORKSHOP, piece, piece.widths.min, piece.depths[0], piece.heights[0]))}`); continue; }
  for (const d of new Set([piece.depths[0], piece.depths.at(-1)])) for (const h of new Set([piece.heights[0], piece.heights.at(-1)])) {
    for (const w of shown) console.log(`  ${String(w).padStart(3)} wide x ${d} deep x ${h} high   ${priceOf(Quote.price(WORKSHOP, piece, w, d, h))}`);
  }
}
