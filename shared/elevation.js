// Draws a piece from the front, to scale, from its size alone. Both the room and the
// workshops use it, so an offer looks the same on either site.
import { KINDS, partsOf, shade } from "./furniture.js";

const NS = "http://www.w3.org/2000/svg";

export function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) if (value !== null && value !== undefined) node.setAttribute(key, String(value));
  node.append(...children);
  return node;
}

/**
 * Draw one piece from the front, standing on the floor.
 *
 * :param piece: kind, w, d, h, style and color.
 * :param gap: The space it is for, with width and height, or null. It is drawn as a
 *   dashed outline with a tape measure along the floor.
 * :param options: label for screen readers, and maxHeight, the most wall to show in cm.
 */
export function elevation(piece, gap = null, { label = "", maxHeight = 250 } = {}) {
  const wide = Math.max(gap?.width || 0, piece.w), high = Math.min(maxHeight, Math.max(piece.h * 1.12, Math.min(gap?.height || 0, piece.h * 1.35), 70));
  const pad = 6, foot = gap ? 22 : 10;
  const root = svg("svg", { viewBox: `${-pad} ${-pad} ${wide + 2 * pad} ${high + foot + pad}`, class: "elevation", role: "img", "aria-label": label || `${KINDS[piece.kind]?.label || "piece"}, ${piece.w} by ${piece.h} cm, seen from the front` });
  // A gap taller than the drawing has no top edge, so it does not look lower than it is.
  if (gap) root.append(svg("path", { d: gap.height > high ? `M0 0V${high}H${wide}V0` : `M0 ${high - gap.height}V${high}H${wide}V${high - gap.height}Z`, class: "elevation-gap" }));
  const left = (wide - piece.w) / 2;
  const group = svg("g", { transform: `translate(${left} ${high})` });
  for (const part of partsOf(piece).sort((a, b) => (a.y + a.d) - (b.y + b.d))) {
    const fill = shade(part.fabric || piece.color, part.fabric ? 0 : part.tone || 0);
    group.append(svg("rect", { x: part.x, y: -part.z - part.h, width: part.w, height: part.h, rx: part.shape === "rod" ? part.w / 2 : 0.6, fill, stroke: shade(fill, -0.45), "stroke-width": 0.5 }));
  }
  root.append(group, svg("line", { x1: -pad, y1: high, x2: wide + pad, y2: high, class: "elevation-floor" }));
  if (gap) root.append(tape(wide, high + 5));
  return root;
}

/** A strip of tape measure: a tick every 5 cm and a longer one every 10. */
export function tape(length, y = 0, height = 9) {
  const group = svg("g", { class: "tape", transform: `translate(0 ${y})` });
  group.append(svg("rect", { x: 0, y: 0, width: length, height, class: "tape-body" }));
  let path = "";
  for (let s = 5; s < length; s += 5) path += `M${s} 0v${s % 10 ? height * 0.35 : height * 0.6}`;
  group.append(svg("path", { d: path, class: "tape-ticks" }));
  return group;
}
