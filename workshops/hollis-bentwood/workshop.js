// Everything Hollis Bentwood sells and says. This is the only file the workshop edits.
// The page, its assistant and visiting sites all read it.
export const WORKSHOP = {
  key: "hollis-bentwood",
  network: "hollis_bentwood",
  name: "Hollis Bentwood",
  // True for a made-up workshop. The page and the assistant then say so.
  demo: true,
  tagline: "Steam-bent ash furniture with nothing square about it.",
  about: "Our bending forms come in set sizes, so we do too. What fits is ready within a week.",
  makes: "desks, chests of drawers and benches in steam-bent ash",
  wood: "steam-bent ash, dark stain",
  themeColor: "#8e2f2a",
  woodColor: "#8a5636",
  style: "bent",
  pieces: [
    { id: "loop-desk", kind: "desk", name: "Loop Desk", note: "Round legs bent from one length of ash. No drawer, so nothing catches your knees.", widths: [65, 80, 100, 120, 140], depths: [50, 60], heights: [74], price: { from: 210, perWidth: 1.7, perDepth: 2 }, weeks: 1, flat: false },
    { id: "tallboy", kind: "drawers", name: "Tallboy", note: "Drawers run on wax, not metal, so they are quiet at night.", widths: [45, 60, 80], depths: [45], heights: [70, 90, 110], price: { from: 240, perWidth: 2.4, perHeight: 1.8 }, weeks: 1, flat: false },
    { id: "hoop-bench", kind: "bench", name: "Hoop Bench", note: "Light enough to lift with one hand.", widths: [75, 90, 120, 150], depths: [36], heights: [45], price: { from: 130, perWidth: 0.9 }, weeks: 1, flat: false },
  ],
  facts: {
    "Delivery": "$60 anywhere we drive, always in one piece. Measure your door and stairs first.",
    "Changing your mind": "Send any piece back within 30 days, unmarked, and we refund everything but the $60.",
    "Sizes": "Only the sizes listed. We cannot cut a bent piece down.",
    "Looking after it": "Keep it a hand's width from a radiator. Wax it when it looks dull.",
    "Repairs": "We re-bend or replace a broken leg for $35, at any age.",
  },
};
