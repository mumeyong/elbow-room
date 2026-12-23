// The questions a workshop answers. The page and the action bridge describe them once,
// here, so a visiting site gets the same answers as someone on the page.
import { WORKSHOP } from "../workshop.js";
import { KINDS } from "../shared/furniture.js";
import { Quote } from "./quote.js";

const HOME = new URL("../", import.meta.url).href;

export class ShopActions {
  /** The private field that carries offers to the site that asked, past the AI model. */
  static OFFERS = `${WORKSHOP.network}_offers`;

  static NOTE = {
    type: "object",
    additionalProperties: false,
    required: ["kind", "maxWidthCm", "maxDepthCm", "maxHeightCm"],
    properties: {
      kind: { type: "string", enum: Object.keys(KINDS), description: "What it is for: drawers means a chest of drawers." },
      maxWidthCm: { type: "integer", minimum: 10, maximum: 600, description: "Width of the gap in centimetres, exactly as given." },
      maxDepthCm: { type: "integer", minimum: 10, maximum: 200, description: "Depth of the gap in centimetres, exactly as given." },
      maxHeightCm: { type: "integer", minimum: 10, maximum: 500, description: "Height of the gap in centimetres, exactly as given." },
      budget: { type: "integer", minimum: 1, maximum: 100000, description: "Most the visitor will pay, in US dollars. Leave it out when they gave none." },
    },
  };

  static readWorkshop() {
    return { workshop: WORKSHOP.name, ...(WORKSHOP.demo ? { demo: "This is a made-up workshop for a demonstration. Nothing can be ordered." } : {}), about: WORKSHOP.about, place: WORKSHOP.place, contact: WORKSHOP.contact, wood: WORKSHOP.wood, pieces: Quote.catalog(WORKSHOP), goodToKnow: WORKSHOP.facts, page: HOME };
  }

  static findPieces(note) {
    return Quote.answer(WORKSHOP, note, HOME);
  }

  /** Both reads, as actions. :param extra: What differs between the page and the bridge. */
  static definitions(extra = {}) {
    return [
      {
        name: "get_workshop",
        description: `Read what ${WORKSHOP.name} makes, with its sizes and prices, and its notes on delivery, returns and care. Changes nothing. Call it before answering about any of those.`,
        effect: "read",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        execute: () => ShopActions.readWorkshop(),
        ...extra,
      },
      {
        name: "find_pieces",
        description: `Work out which ${WORKSHOP.name} pieces fit a gap, in what size and at what price. Needs the kind of furniture and the gap's width, depth and height. Returns offers with sizes, price, lead time and a link, or the reason nothing fits. Changes nothing.`,
        effect: "read",
        inputSchema: ShopActions.NOTE,
        slyData: { writes: [ShopActions.OFFERS] },
        execute: (note) => {
          const answer = ShopActions.findPieces(note);
          return { ...answer, sly_data: { [ShopActions.OFFERS]: answer.offers } };
        },
        ...extra,
      },
    ];
  }
}
