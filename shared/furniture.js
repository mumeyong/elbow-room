// What each kind of furniture needs, and how to draw it from its size alone.
// Elbow Room and every workshop use this same file, so a desk means the same thing on
// each site. All sizes are centimetres.

/**
 * The kinds a visitor can ask a workshop for.
 *
 * front: free floor the piece needs in front of it to be used.
 * mustOpen: true when the piece is useless without that floor.
 * wish: the width most people want when there is room for more.
 * depths: depths to try, best first. minWidth, minHeight: below this it is not that piece.
 */
export const KINDS = {
  desk: { label: "desk", wish: 120, front: 75, why: "to pull a chair out", mustOpen: true, depths: [70, 60, 50, 45], minWidth: 60, minHeight: 70, height: 74 },
  shelf: { label: "shelf", wish: 90, front: 45, why: "to reach the shelves", mustOpen: false, depths: [35, 30, 25, 20], minWidth: 30, minHeight: 60, height: 180 },
  wardrobe: { label: "wardrobe", wish: 120, front: 60, why: "to open the doors", mustOpen: true, depths: [60, 55, 45], minWidth: 50, minHeight: 160, height: 200 },
  drawers: { label: "chest of drawers", wish: 80, front: 65, why: "to pull the drawers out", mustOpen: true, depths: [50, 45, 40], minWidth: 40, minHeight: 50, height: 90 },
  bench: { label: "bench", wish: 120, front: 45, why: "to sit down", mustOpen: false, depths: [40, 35, 30], minWidth: 60, minHeight: 38, height: 45 },
};

/**
 * Things a visitor may already own. They take up room but nobody is asked for them.
 */
export const OWN_KINDS = {
  bed: { label: "bed", front: 0, w: 140, d: 200, h: 50 },
  sofa: { label: "sofa", front: 40, w: 180, d: 85, h: 80 },
  desk: { label: "desk", front: 75, w: 120, d: 60, h: 74 },
  shelf: { label: "shelf", front: 45, w: 80, d: 30, h: 180 },
  wardrobe: { label: "wardrobe", front: 60, w: 100, d: 60, h: 200 },
  drawers: { label: "chest of drawers", front: 65, w: 80, d: 45, h: 90 },
  bench: { label: "bench", front: 45, w: 100, d: 35, h: 45 },
  pillar: { label: "pillar or boxed-in pipe", front: 0, w: 40, d: 40, h: 250 },
};

/**
 * Look up what a placed piece needs, whether it was bought or already owned.
 */
export function needsOf(kind) {
  const known = KINDS[kind] || {};
  const own = OWN_KINDS[kind] || {};
  return {
    label: known.label || own.label || "piece",
    front: known.front ?? own.front ?? 0,
    why: known.why || "to use it",
    mustOpen: known.mustOpen || false,
  };
}

const BOARD = 2.5;

/**
 * Break a piece into plain boxes, so one description draws it in 3D and as an elevation.
 *
 * x runs along the width, y from the back to the front, z up from the floor. tone shifts
 * the piece's own colour: below 0 is darker, above 0 is lighter.
 */
export function partsOf(piece) {
  const { kind, w, d, h, style = "straight" } = piece;
  const build = BUILDERS[kind] || BUILDERS.block;
  const parts = build(w, d, h, style);
  if (style !== "salvaged") return parts;
  // Boards from different boats never match, so each gets its own shade.
  return parts.map((part, i) => ({ ...part, tone: (part.tone || 0) + [-0.35, 0.2, -0.1, 0.4, 0][i % 5] }));
}

function box(x, y, z, w, d, h, tone = 0, extra = {}) {
  return { x, y, z, w, d, h, tone, ...extra };
}

function legs(w, d, h, thick, inset, style) {
  const shape = style === "bent" ? "rod" : "box";
  return [[inset, inset], [w - inset - thick, inset], [inset, d - inset - thick], [w - inset - thick, d - inset - thick]]
    .map(([x, y]) => box(x, y, 0, thick, thick, h, -0.15, { shape }));
}

const BUILDERS = {
  desk(w, d, h, style) {
    const top = 3;
    const parts = [...legs(w, d, h - top, 5, 2, style), box(4, 3, h - top - 9, w - 8, 2, 9, -0.1)];
    if (w >= 90 && style !== "bent") {
      const drawer = Math.min(40, w * 0.33);
      parts.push(box(w - drawer - 7, 6, h - top - 12, drawer, d - 10, 12, 0.05), box(w - drawer - 5, d - 4, h - top - 11, drawer - 4, 1.5, 10, 0.2, { front: true }));
    }
    parts.push(box(0, 0, h - top, w, d, top, 0.15));
    return parts;
  },
  shelf(w, d, h) {
    const parts = [box(0, 0, 0, BOARD, d, h), box(w - BOARD, 0, 0, BOARD, d, h), box(0, 0, 0, w, 0.8, h, -0.3)];
    if (w > 110) parts.push(box(w / 2 - BOARD / 2, 0, 0, BOARD, d, h));
    const rows = Math.max(2, Math.round(h / 36));
    for (let i = 0; i <= rows; i++) parts.push(box(BOARD, 0.8, i * (h - BOARD) / rows, w - 2 * BOARD, d - 0.8, BOARD, 0.12));
    return parts;
  },
  wardrobe(w, d, h) {
    const parts = [box(0, 0, 0, w, d - 2, h, -0.12)];
    const doors = Math.max(1, Math.round(w / 50));
    const each = w / doors;
    for (let i = 0; i < doors; i++) {
      parts.push(box(i * each + 0.6, d - 2, 7, each - 1.2, 2, h - 9, 0.14, { front: true }));
      const knob = i % 2 ? i * each + 4 : (i + 1) * each - 6;
      parts.push(box(knob, d, h * 0.48, 2, 2, 8, -0.6, { front: true }));
    }
    return parts;
  },
  drawers(w, d, h) {
    const parts = [box(0, 0, 4, w, d - 2, h - 4, -0.12), box(2, 2, 0, w - 4, d - 6, 4, -0.5)];
    const rows = Math.max(2, Math.round((h - 6) / 21));
    const each = (h - 7) / rows;
    for (let i = 0; i < rows; i++) {
      parts.push(box(1.5, d - 2, 5 + i * each, w - 3, 2, each - 1.5, 0.14, { front: true }));
      parts.push(box(w / 2 - 6, d, 5 + i * each + each / 2 - 1.5, 12, 1.5, 1.8, -0.6, { front: true }));
    }
    return parts;
  },
  bench(w, d, h, style) {
    return [...legs(w, d, h - 4, 4.5, 4, style), box(6, d / 2 - 1.5, h * 0.35, w - 12, 3, 3, -0.2), box(0, 0, h - 4, w, d, 4, 0.12)];
  },
  bed(w, d, h) {
    return [
      box(0, 0, 0, w, 4, h + 35, -0.1), box(0, 4, 8, w, d - 4, 16, -0.05),
      box(2, 5, 24, w - 4, d - 8, Math.max(10, h - 24), 0, { fabric: "#f4f3ee" }),
      box(1, d * 0.36, h - 14, w - 2, d * 0.62, 16, 0, { fabric: "#9fb4ad" }),
      ...(w > 110 ? [box(8, 12, h, w / 2 - 14, 38, 10, 0, { fabric: "#ffffff" }), box(w / 2 + 6, 12, h, w / 2 - 14, 38, 10, 0, { fabric: "#ffffff" })]
        : [box(12, 12, h, w - 24, 38, 10, 0, { fabric: "#ffffff" })]),
    ];
  },
  sofa(w, d, h) {
    const cloth = "#8b9a94";
    return [box(0, 0, 6, w, d, 32, 0, { fabric: cloth }), box(0, 0, 38, w, 20, h - 38, 0, { fabric: cloth }),
      box(0, 0, 38, 16, d, 20, 0, { fabric: "#7d8c86" }), box(w - 16, 0, 38, 16, d, 20, 0, { fabric: "#7d8c86" }),
      box(17, 20, 38, (w - 34) / 2 - 0.5, d - 20, 9, 0, { fabric: "#a3b0ab" }), box(w / 2 + 0.5, 20, 38, (w - 34) / 2 - 0.5, d - 20, 9, 0, { fabric: "#a3b0ab" })];
  },
  pillar(w, d, h) {
    return [box(0, 0, 0, w, d, h, 0, { fabric: "#e4e8e4" })];
  },
  block(w, d, h) {
    return [box(0, 0, 0, w, d, h)];
  },
};

/** How far apart two colours are in brightness, from 1 to 21, as WCAG measures it. */
export function contrast(one, other) {
  const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const [a, b] = [light(one), light(other)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/**
 * Pick words that can be read on a workshop's own colour, dark or pale. Middle tones suit
 * neither, so the colour moves a little until one of them reaches 4.5 to 1.
 */
export function readable(hex, dark = "#14302a", pale = "#fbfcf8") {
  const words = contrast(hex, dark) >= contrast(hex, pale) ? dark : pale;
  let fill = hex;
  for (let tone = 0.05; contrast(fill, words) < 4.5 && tone <= 1; tone += 0.05) fill = shade(hex, words === dark ? tone : -tone);
  return { fill, words };
}

/**
 * Shift a hex colour lighter or darker, for a part's tone.
 */
export function shade(hex, tone) {
  const n = parseInt(hex.slice(1), 16);
  const move = (c) => Math.round(Math.max(0, Math.min(255, tone >= 0 ? c + (255 - c) * tone * 0.7 : c * (1 + tone * 0.7))));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((c) => move(c).toString(16).padStart(2, "0")).join("")}`;
}
