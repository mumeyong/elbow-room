// What the assistant can do on this page. Each action calls the same method as the
// page's own controls, so the assistant can do nothing a visitor cannot do and undo.
import { App } from "./js/app.js";
import { KINDS, OWN_KINDS } from "./shared/furniture.js";
import { WORKSHOPS } from "./js/workshop-list.js";

const WALL = { type: "string", enum: ["top", "right", "bottom", "left"], description: "The wall, as drawn." };
const WALL_KEYS = { top: "north", right: "east", bottom: "south", left: "west" };
const KIND = { type: "string", enum: Object.keys(KINDS), description: "drawers means a chest of drawers." };
const cm = (description, minimum = 0, maximum = 1200) => ({ type: "integer", minimum, maximum, description });
const input = (properties, required = []) => ({ type: "object", additionalProperties: false, required, properties });

/** Every change answers with what is wrong with the room now. */
function after(result) {
  return result.ok ? { ...result, problems: App.page.store.problems().map((p) => ({ text: p.text, pieces: p.ids })) } : result;
}

const ACTIONS = [
  {
    name: "get_room", effect: "read",
    description: "Read the drawing: room size, doors, windows, every piece with its id, size and price, what is wrong with the room, and every note sent to a workshop. Changes nothing. Call it before answering about the room.",
    inputSchema: input({}),
    execute: () => App.page.describe(),
  },
  {
    name: "find_gap", effect: "read",
    description: "Measure where a kind of furniture could stand so that doors open, drawers pull out and there is still a path. Returns up to four gaps, best first, each with a gapId and askWorkshopsWith, the exact text to send a workshop. Marks the best gap on the drawing.",
    inputSchema: input({
      kind: KIND,
      budget: { type: "integer", minimum: 1, maximum: 100000, description: "Most to spend, in US dollars. Leave it out when the visitor gave none." },
      widthCm: cm("Widest the visitor wants. Leave it out unless they said so.", 10, 600),
      replacing: { type: "string", maxLength: 40, description: "Id of a piece in the room that this one would replace." },
    }, ["kind"]),
    execute: (args) => App.page.assistantFindGap(args),
  },
  {
    name: "show_offers", effect: "write",
    description: "Show the visitor the offers the workshops just sent back, drawn to scale in the gap, and return them with their offerId. Call it once, after the workshops have answered.",
    inputSchema: input({ gapId: { type: "string", maxLength: 60, description: "From website_find_gap." }, kind: KIND }, ["gapId", "kind"]),
    slyData: { reads: WORKSHOPS.map((w) => `${w.network}_offers`) },
    execute: (args, { slyData }) => App.page.assistantShowOffers(args, slyData || {}),
  },
  {
    name: "put_in_room", effect: "write",
    description: "Stand one offer in the gap it was made for. Only for an offer the visitor picked, or when they asked you to choose. The visitor can undo it.",
    inputSchema: input({ offerId: { type: "string", maxLength: 160, description: "From website_show_offers." } }, ["offerId"]),
    execute: ({ offerId }) => after(App.page.putInRoom(offerId)),
  },
  {
    name: "move_piece", effect: "write",
    description: "Stand a piece with its back against a wall.",
    inputSchema: input({ id: { type: "string", maxLength: 40, description: "From website_get_room." }, wall: WALL, fromStartCm: cm("Distance from the wall's left or top end. Leave it out for the middle.") }, ["id", "wall"]),
    execute: ({ id, wall, fromStartCm }) => after(App.page.store.moveToWall(id, WALL_KEYS[wall], fromStartCm)),
  },
  {
    name: "take_out_piece", effect: "write",
    description: "Take a piece, a door or a window out of the drawing. The visitor can undo it.",
    inputSchema: input({ id: { type: "string", maxLength: 40, description: "From website_get_room." } }, ["id"]),
    execute: ({ id }) => after(App.page.store.takeOut(id)),
  },
  {
    name: "undo_change", effect: "write",
    description: "Take back the last change to the drawing, whoever made it.",
    inputSchema: input({}),
    execute: () => after(App.page.store.undo()),
  },
  {
    name: "set_room_size", effect: "write",
    description: "Set the room's size. Give only what changes.",
    inputSchema: input({ widthCm: cm("Along the top wall.", 120), lengthCm: cm("Along the side walls.", 120), ceilingCm: cm("Ceiling height.", 180, 500), pathCm: { type: "integer", enum: [60, 75, 90], description: "How wide the walking path must be. 90 suits a wheelchair." } }),
    execute: ({ widthCm, lengthCm, ceilingCm, pathCm }) => {
      const values = { width: widthCm, depth: lengthCm, height: ceilingCm, walkway: pathCm };
      for (const key of Object.keys(values)) if (values[key] === undefined) delete values[key];
      return after(App.page.store.setRoom(values));
    },
  },
  {
    name: "set_door_or_window", effect: "write",
    description: "Change a door or window when given its id, or add one when given a type and a wall. Give only what changes.",
    inputSchema: input({
      id: { type: "string", maxLength: 40, description: "From website_get_room, to change one." },
      type: { type: "string", enum: ["door", "window"], description: "To add one." },
      wall: WALL, fromStartCm: cm("Distance from the wall's left or top end."), widthCm: cm("Width.", 40, 400),
      sillCm: cm("Windows: height of the lower edge.", 0, 300), hinge: { type: "string", enum: ["start", "end"], description: "Doors: which end the hinge is on." }, opens: { type: "string", enum: ["in", "out"], description: "Doors: into the room or out of it." },
    }),
    execute: (args) => after(App.page.setOpening({ id: args.id, type: args.type, wall: WALL_KEYS[args.wall], at: args.fromStartCm, width: args.widthCm, sill: args.sillCm, hinge: args.hinge, opens: args.opens })),
  },
  {
    name: "add_owned_piece", effect: "write",
    description: "Add furniture the visitor already owns. The page stands it where it causes no problem, if it can. Without sizes it uses common ones, so say which were assumed.",
    inputSchema: input({ kind: { type: "string", enum: Object.keys(OWN_KINDS), description: "pillar is for a pillar or a boxed-in pipe." }, widthCm: cm("Width.", 5, 500), depthCm: cm("Depth.", 5, 500), heightCm: cm("Height.", 5, 500) }, ["kind"]),
    execute: ({ kind, widthCm, depthCm, heightCm }) => after(App.page.store.addOwn({ kind, width: widthCm, depth: depthCm, height: heightCm })),
  },
];

export function registerActions(actions) {
  for (const action of ACTIONS) actions.register(action);
}
