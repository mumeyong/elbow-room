// Everything Tansy & Pine sells and says. This is the only file the workshop edits.
// The page, its assistant and visiting sites all read it.
export const WORKSHOP = {
  key: "tansy-and-pine",
  network: "tansy_and_pine",
  name: "Tansy & Pine",
  // True for a made-up workshop. The page and the assistant then say so.
  demo: true,
  tagline: "Pine desks, shelves and wardrobes, cut to the centimetre.",
  about: "We saw every board after you order it, so a 91 cm desk costs the same trouble as a 90 cm one.",
  makes: "desks, shelves, wardrobes and benches in solid pine",
  wood: "solid pine, oiled",
  themeColor: "#44601d",
  woodColor: "#d8b27a",
  style: "straight",
  pieces: [
    { id: "sill-desk", kind: "desk", name: "Sill Desk", note: "One drawer from 90 cm up. A cable slot runs along the back.", widths: { min: 70, max: 200 }, depths: [45, 50, 60, 70], heights: [74], price: { from: 150, perWidth: 1.25, perDepth: 1.6 }, weeks: 3, flat: true },
    { id: "narrow-case", kind: "shelf", name: "Narrow Case", note: "Fixed shelves every 36 cm. Screws to the wall at the top.", widths: { min: 35, max: 120 }, depths: [20, 25, 30, 35], heights: [90, 120, 150, 180, 210, 240], price: { from: 80, perWidth: 1.1, perDepth: 1.4, perHeight: 0.55 }, weeks: 2, flat: true },
    { id: "peg-wardrobe", kind: "wardrobe", name: "Peg Wardrobe", note: "A rail, one shelf and a row of pegs inside each door.", widths: { min: 60, max: 180 }, depths: [45, 55, 60], heights: [180, 200, 220], price: { from: 315, perWidth: 2.9, perDepth: 2, perHeight: 1.1 }, weeks: 5, flat: true },
    { id: "porch-bench", kind: "bench", name: "Porch Bench", note: "Takes two adults from 110 cm up.", widths: { min: 60, max: 180 }, depths: [30, 35, 40], heights: [45], price: { from: 85, perWidth: 0.7, perDepth: 0.8 }, weeks: 2, flat: false },
  ],
  facts: {
    "Delivery": "$45 to the door, or $80 carried in and put together.",
    "Changing your mind": "You can change or cancel a size until we cut the boards, 5 days after you order.",
    "Sent back": "A piece cut to your size can come back only if it is faulty or not the size we agreed.",
    "Looking after it": "Oil it once a year. Pine marks easily, and small dents lift with a damp cloth and an iron.",
    "Fixing to the wall": "Anything taller than 120 cm comes with a wall bracket. Please use it.",
  },
};
