// Decides whether a room works: what overlaps, what a door hits, and where you can walk.
// Everything here is arithmetic on the plan. No model is asked whether something fits.
import { needsOf } from "../shared/furniture.js";
import { alongWall, distanceToRect, doorSwing, footprint, frontOf, hitsSwing, inside, overlap, WALL_NAMES } from "./geometry.js";

const CELL = 5;

export class RoomRules {
  /**
   * List everything wrong with the room, worst first, in words a visitor can act on.
   */
  static problems(state) {
    const { room, items, openings } = state;
    const found = [];
    const add = (level, text, ids, extra = {}) => found.push({ level, text, ids, ...extra });
    for (const item of items) {
      if (!inside(footprint(item), room)) add("bad", `${item.name} goes through the wall.`, [item.id]);
    }
    items.forEach((a, i) => {
      for (const b of items.slice(i + 1)) {
        if (overlap(footprint(a), footprint(b))) add("bad", `${a.name} and ${b.name} are in the same place.`, [a.id, b.id]);
      }
    });
    for (const door of openings.filter((o) => o.type === "door")) {
      for (const item of items) {
        const hit = door.opens === "out"
          ? overlap(footprint(item), alongWall(room, door.wall, door.at, door.width, 10))
          : hitsSwing(footprint(item), doorSwing(room, door));
        if (hit) add("bad", door.opens === "out" ? `${item.name} stands in the doorway.` : `The door hits ${item.name} when it opens.`, [item.id], { opening: door.id });
      }
    }
    for (const item of items) {
      const needs = needsOf(item.kind);
      if (!needs.front) continue;
      const front = frontOf(item, needs.front);
      let free = needs.front, blocker = null;
      for (const other of items) {
        if (other === item || overlap(footprint(item), footprint(other))) continue;
        if (!overlap(front, footprint(other))) continue;
        const left = RoomRules.gapInFront(item, footprint(other));
        if (left < free) { free = left; blocker = other.name; }
      }
      const toWall = RoomRules.toFacingWall(item, room);
      if (toWall < free) { free = toWall; blocker = "the wall"; }
      if (blocker) add(needs.mustOpen ? "bad" : "warn", `${item.name} needs ${needs.front} cm in front ${needs.why}. ${blocker === "the wall" ? "The wall" : blocker} leaves ${Math.max(0, Math.round(free))} cm.`, [item.id]);
    }
    for (const window of openings.filter((o) => o.type === "window")) {
      for (const item of items) {
        if (item.h > window.sill && overlap(footprint(item), alongWall(room, window.wall, window.at, window.width, 12))) {
          add("warn", `${item.name} is ${item.h} cm tall and covers part of the window, which starts at ${window.sill} cm.`, [item.id], { opening: window.id });
        }
      }
    }
    const walk = RoomRules.walk(state);
    if (walk.blocked) add("bad", `You cannot get through the door with a ${room.walkway} cm path.`, []);
    else for (const item of walk.unreached) add("bad", `You cannot walk to ${item.name} with a ${room.walkway} cm path.`, [item.id]);
    return found.sort((a, b) => (a.level === "bad" ? 0 : 1) - (b.level === "bad" ? 0 : 1));
  }

  static gapInFront(item, other) {
    const f = footprint(item);
    if (item.turn === 0) return other.y - f.y - f.h;
    if (item.turn === 180) return f.y - other.y - other.h;
    if (item.turn === 90) return f.x - other.x - other.w;
    return other.x - f.x - f.w;
  }

  static toFacingWall(item, room) {
    const f = footprint(item);
    if (item.turn === 0) return room.depth - f.y - f.h;
    if (item.turn === 180) return f.y;
    if (item.turn === 90) return f.x;
    return room.width - f.x - f.w;
  }

  /**
   * Walk the floor from every door with a path as wide as the visitor asked for.
   *
   * :return: The cells you can stand on, the pieces you cannot get to, and whether the
   *   doors themselves are blocked. With no door there is nowhere to start, so nothing
   *   is reported.
   */
  static walk(state) {
    const { room, items, openings } = state;
    const doors = openings.filter((o) => o.type === "door");
    const cols = Math.floor(room.width / CELL), rows = Math.floor(room.depth / CELL);
    const seen = new Uint8Array(cols * rows);
    if (!doors.length) return { cols, rows, cell: CELL, seen, unreached: [], blocked: false, started: false };
    const r = room.walkway / 2;
    const rects = items.map(footprint);
    const free = (px, py) => px >= r - 0.01 && py >= r - 0.01 && px <= room.width - r + 0.01 && py <= room.depth - r + 0.01
      && rects.every((rect) => distanceToRect(px, py, rect) >= r - 0.01);
    const queue = [];
    const push = (c, w) => {
      if (c < 0 || w < 0 || c >= cols || w >= rows || seen[w * cols + c]) return;
      if (!free((c + 0.5) * CELL, (w + 0.5) * CELL)) return;
      seen[w * cols + c] = 1; queue.push([c, w]);
    };
    for (const door of doors) {
      const start = alongWall(room, door.wall, door.at + door.width / 2, 0, 0, r + CELL / 2);
      for (let dc = -1; dc <= 1; dc++) for (let dw = -1; dw <= 1; dw++) push(Math.floor(start.x / CELL) + dc, Math.floor(start.y / CELL) + dw);
    }
    const blocked = !queue.length;
    for (let i = 0; i < queue.length; i++) {
      const [c, w] = queue[i];
      push(c + 1, w); push(c - 1, w); push(c, w + 1); push(c, w - 1);
    }
    const unreached = blocked ? [] : items.filter((item) => item.kind !== "pillar" && !RoomRules.reached(item, queue, r));
    return { cols, rows, cell: CELL, seen, unreached, blocked, started: true };
  }

  static reached(item, cells, r) {
    const rect = footprint(item);
    const needs = needsOf(item.kind);
    const front = needs.front ? frontOf(item, Math.max(needs.front, r + CELL)) : null;
    return cells.some(([c, w]) => {
      const px = (c + 0.5) * CELL, py = (w + 0.5) * CELL;
      return front ? distanceToRect(px, py, front) <= CELL : distanceToRect(px, py, rect) <= r + 2 * CELL;
    });
  }

  static wallWords(wall) {
    return `${WALL_NAMES[wall]} wall`;
  }
}
