// Plain geometry on the floor plan. x runs right and y runs down, in centimetres.

export const WALLS = ["north", "east", "south", "west"];
export const WALL_NAMES = { north: "top", east: "right", south: "bottom", west: "left" };
/** The turn that puts a piece's back against each wall. */
export const TURN_FOR_WALL = { north: 0, east: 90, south: 180, west: 270 };

/** The rectangle a piece covers on the floor. Its width runs along its back. */
export function footprint(item) {
  const sideways = item.turn === 90 || item.turn === 270;
  return { x: item.x, y: item.y, w: sideways ? item.d : item.w, h: sideways ? item.w : item.d };
}

/** The strip of floor in front of a piece, depth centimetres deep. */
export function frontOf(item, depth) {
  const f = footprint(item);
  if (item.turn === 0) return { x: f.x, y: f.y + f.h, w: f.w, h: depth };
  if (item.turn === 180) return { x: f.x, y: f.y - depth, w: f.w, h: depth };
  if (item.turn === 90) return { x: f.x - depth, y: f.y, w: depth, h: f.h };
  return { x: f.x + f.w, y: f.y, w: depth, h: f.h };
}

/** How far two rectangles overlap, or null. Touching edges do not overlap. */
export function overlap(a, b) {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0.01 && h > 0.01 ? { x, y, w, h } : null;
}

export function inside(rect, room) {
  return rect.x >= -0.01 && rect.y >= -0.01 && rect.x + rect.w <= room.width + 0.01 && rect.y + rect.h <= room.depth + 0.01;
}

export function wallLength(room, wall) {
  return wall === "north" || wall === "south" ? room.width : room.depth;
}

/** A rectangle lying along a wall: from start, for length, reaching depth into the room. */
export function alongWall(room, wall, start, length, depth, away = 0) {
  if (wall === "north") return { x: start, y: away, w: length, h: depth };
  if (wall === "south") return { x: start, y: room.depth - away - depth, w: length, h: depth };
  if (wall === "west") return { x: away, y: start, w: depth, h: length };
  return { x: room.width - away - depth, y: start, w: depth, h: length };
}

/** The quarter circle a door sweeps: its hinge, its radius and the way it opens. */
export function doorSwing(room, door) {
  const atStart = door.hinge !== "end";
  const s = atStart ? door.at : door.at + door.width;
  const along = atStart ? 1 : -1;
  if (door.wall === "north") return { cx: s, cy: 0, r: door.width, dx: along, dy: 1 };
  if (door.wall === "south") return { cx: s, cy: room.depth, r: door.width, dx: along, dy: -1 };
  if (door.wall === "west") return { cx: 0, cy: s, r: door.width, dx: 1, dy: along };
  return { cx: room.width, cy: s, r: door.width, dx: -1, dy: along };
}

/** Whether a rectangle is in the way of a swinging door. */
export function hitsSwing(rect, swing) {
  const quarter = { x: swing.dx > 0 ? swing.cx : swing.cx - swing.r, y: swing.dy > 0 ? swing.cy : swing.cy - swing.r, w: swing.r, h: swing.r };
  const part = overlap(rect, quarter);
  if (!part) return false;
  const nx = Math.max(part.x, Math.min(swing.cx, part.x + part.w)) - swing.cx;
  const ny = Math.max(part.y, Math.min(swing.cy, part.y + part.h)) - swing.cy;
  return Math.hypot(nx, ny) < swing.r - 0.01;
}

export function distanceToRect(px, py, r) {
  return Math.hypot(Math.max(r.x - px, 0, px - r.x - r.w), Math.max(r.y - py, 0, py - r.y - r.h));
}

export function round(n) {
  return Math.round(n);
}
