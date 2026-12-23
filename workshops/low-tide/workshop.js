// Everything Low Tide Furniture sells and says. This is the only file the workshop edits.
// The page, its assistant and visiting sites all read it.
export const WORKSHOP = {
  key: "low-tide",
  network: "low_tide_furniture",
  name: "Low Tide Furniture",
  // True for a made-up workshop. The page and the assistant then say so.
  demo: true,
  tagline: "Storage built from the planks of retired fishing boats.",
  about: "No two boards match. We cut to your width, and the colours are whatever the boat was.",
  makes: "chests of drawers, wardrobes, shelves, desks and benches in reclaimed boat timber",
  wood: "reclaimed boat timber, old paint left on",
  themeColor: "#1c5561",
  woodColor: "#5f9096",
  style: "salvaged",
  pieces: [
    { id: "ballast-drawers", kind: "drawers", name: "Ballast Drawers", note: "Heavy, so it stays put. Comes with a wall strap all the same.", widths: { min: 50, max: 110 }, depths: [40, 45, 50], heights: [70, 90], price: { from: 230, perWidth: 2.6, perDepth: 2, perHeight: 1.2 }, weeks: 6, flat: false },
    { id: "gear-locker", kind: "wardrobe", name: "Gear Locker", note: "Shallow enough for a hallway, with a rail that runs front to back.", widths: { min: 50, max: 120 }, depths: [45, 55], heights: [180, 195], price: { from: 340, perWidth: 3.1, perDepth: 2.5, perHeight: 1 }, weeks: 7, flat: true },
    { id: "slipway-shelf", kind: "shelf", name: "Slipway Shelf", note: "Boards keep their old bolt holes.", widths: { min: 40, max: 150 }, depths: [25, 30], heights: [75, 110, 150, 185], price: { from: 95, perWidth: 1.3, perDepth: 2, perHeight: 0.6 }, weeks: 4, flat: true },
    { id: "keel-desk", kind: "desk", name: "Keel Desk", note: "The top is one plank up to 60 cm deep, where the boat allows.", widths: { min: 80, max: 160 }, depths: [50, 60], heights: [75], price: { from: 175, perWidth: 1.4, perDepth: 1.5 }, weeks: 5, flat: true },
    { id: "thwart-bench", kind: "bench", name: "Thwart Bench", note: "A rowing seat, on legs.", widths: { min: 70, max: 200 }, depths: [30, 38], heights: [45], price: { from: 90, perWidth: 0.8, perDepth: 0.8 }, weeks: 4, flat: false },
  ],
  facts: {
    "Delivery": "$55, two people, into the room you choose.",
    "Old paint": "We test the paint on every board for lead and strip any that fails.",
    "Changing your mind": "Cancel free of charge until we pick your boards, usually in week two.",
    "Sent back": "Within 14 days if it does not match the drawing we agreed.",
    "Looking after it": "A dry cloth. Oil and wax make old boat paint go sticky.",
  },
};
