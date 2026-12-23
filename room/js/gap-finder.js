// Finds where a piece of furniture could stand: the longest free runs along each wall
// that leave the doors, the other pieces and the walkway usable.
import { KINDS, needsOf } from "../shared/furniture.js";
import { alongWall, doorSwing, footprint, frontOf, hitsSwing, inside, overlap, TURN_FOR_WALL, WALL_NAMES, WALLS, wallLength } from "./geometry.js";
import { RoomRules } from "./room-rules.js";

export class GapFinder {
  /**
   * Find the best gaps for one kind of furniture.
   *
   * :param state: The room, its openings and its items.
   * :param kind: A key of KINDS.
   * :param without: The id of a piece to ignore, when looking for its replacement.
   * :return: Up to four gaps, best first, each with wall, start, width, depth, height.
   */
  static find(state, kind, without = null) {
    const spec = KINDS[kind];
    const items = state.items.filter((item) => item.id !== without);
    const base = { ...state, items };
    const before = RoomRules.walk(base);
    const already = new Set(before.unreached.map((item) => item.id));
    const found = [];
    for (const wall of WALLS) {
      for (const depth of spec.depths) {
        for (const run of GapFinder.freeRuns(base, wall, depth, spec)) {
          const gap = GapFinder.keepWalkable(base, wall, run, depth, kind, already);
          if (gap) found.push({ ...gap, height: GapFinder.headroom(base, wall, gap), kind });
        }
      }
    }
    found.sort((a, b) => GapFinder.score(b, spec) - GapFinder.score(a, spec));
    const kept = [];
    for (const gap of found) {
      const same = kept.some((k) => k.wall === gap.wall && k.start < gap.start + gap.width && gap.start < k.start + k.width);
      if (!same && kept.length < 4) kept.push(gap);
    }
    return kept.map((gap) => ({ ...gap, id: `${gap.wall}-${gap.start}-${gap.width}x${gap.depth}`, place: `${WALL_NAMES[gap.wall]} wall` }));
  }

  /** Wider is better up to a point. A deeper gap wins only when the width is similar. */
  static score(gap, spec) {
    return Math.min(gap.width, spec.minWidth * 2.6) * (0.55 + 0.45 * gap.depth / spec.depths[0]);
  }

  static freeRuns(state, wall, depth, spec) {
    const { room, items, openings } = state;
    const length = wallLength(room, wall);
    const rects = items.map(footprint);
    // Floor that other pieces cannot work without.
    const reserved = items.filter((item) => needsOf(item.kind).mustOpen).map((item) => frontOf(item, needsOf(item.kind).front));
    const swings = openings.filter((o) => o.type === "door" && o.opens !== "out").map((o) => doorSwing(room, o));
    const thresholds = openings.filter((o) => o.type === "door").map((o) => alongWall(room, o.wall, o.at, o.width, 10));
    const lowWindows = openings.filter((o) => o.type === "window" && o.wall === wall && o.sill < spec.minHeight);
    const free = (s) => {
      const body = alongWall(room, wall, s, 1, depth);
      const front = alongWall(room, wall, s, 1, spec.front, depth);
      return inside(front, room)
        && !rects.some((r) => overlap(body, r) || overlap(front, r))
        && !reserved.some((r) => overlap(body, r))
        && !swings.some((swing) => hitsSwing(body, swing))
        && !thresholds.some((r) => overlap(body, r))
        && !lowWindows.some((o) => s + 1 > o.at && s < o.at + o.width);
    };
    const runs = [];
    let start = null;
    for (let s = 0; s <= length; s++) {
      const ok = s < length && s + 1 <= length && free(s);
      if (ok && start === null) start = s;
      if (!ok && start !== null) {
        if (s - start >= spec.minWidth) runs.push({ start, width: s - start });
        start = null;
      }
    }
    return runs;
  }

  /**
   * Shorten a run until a piece that fills it still leaves a path to everything.
   */
  static keepWalkable(state, wall, run, depth, kind, already) {
    const spec = KINDS[kind];
    for (let width = run.width; width >= spec.minWidth; width -= 10) {
      const spare = run.width - width;
      for (const start of spare ? [run.start, run.start + spare, run.start + Math.round(spare / 2)] : [run.start]) {
        const piece = GapFinder.pieceIn(state.room, { wall, start, width, depth }, { kind, w: width, d: depth, h: spec.minHeight, id: "gap", name: "gap" });
        const walk = RoomRules.walk({ ...state, items: [...state.items, piece] });
        if (!walk.blocked && walk.unreached.every((item) => already.has(item.id))) return { wall, start, width, depth };
      }
    }
    return null;
  }

  static headroom(state, wall, gap) {
    const sills = state.openings.filter((o) => o.type === "window" && o.wall === wall && gap.start < o.at + o.width && o.at < gap.start + gap.width).map((o) => o.sill);
    return Math.min(state.room.height, ...sills);
  }

  /**
   * Stand a piece in a gap with its back to the wall, against the end nearest a corner.
   */
  static pieceIn(room, gap, piece) {
    const length = wallLength(room, gap.wall);
    const toStart = gap.start, toEnd = length - gap.start - gap.width;
    const spare = gap.width - piece.w;
    const start = toStart <= 2 && toEnd <= 2 ? gap.start + spare / 2 : toEnd < toStart ? gap.start + spare : gap.start;
    const rect = alongWall(room, gap.wall, start, piece.w, piece.d);
    return { ...piece, x: Math.round(rect.x), y: Math.round(rect.y), turn: TURN_FOR_WALL[gap.wall] };
  }
}
