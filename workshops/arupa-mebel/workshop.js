// Arupa Mebel, a real workshop, listed with its owner's permission. Everything here comes
// from what the owner said in December 2026:
// made to the size needed, from Rp 300,000 a piece, more depending on the order, mahogany, rubberwood and
// others, sent whole or in parts as asked. What they did not say is not filled in.
export const WORKSHOP = {
  key: "arupa-mebel",
  network: "arupa_mebel",
  name: "Arupa Mebel",
  demo: false,
  place: "Jepara, Indonesia",
  contact: { whatsapp: "+62 819-5695-269", instagram: "" },
  // Bank Indonesia's reference rate was Rp 18,440 on 2026-12-23. Rounded down, so the dollars are never too low.
  money: { currency: "IDR", perDollar: 18400, roundTo: 10000 },
  tagline: "Furniture made to the size you need.",
  about: "Tell us your gap and we make the piece for it, in mahogany, rubberwood or another wood.",
  makes: "desks, shelves, wardrobes, chests of drawers and benches to order",
  wood: "mahogany, rubberwood or another wood",
  themeColor: "#8a5600",
  woodColor: "#a5603c",
  style: "straight",
  pieces: [
    { id: "desk", kind: "desk", name: "Desk to order" },
    { id: "shelf", kind: "shelf", name: "Shelf to order" },
    { id: "wardrobe", kind: "wardrobe", name: "Wardrobe to order" },
    { id: "drawers", kind: "drawers", name: "Drawers to order" },
    { id: "bench", kind: "bench", name: "Bench to order" },
  ].map((piece) => ({ ...piece, note: "In mahogany, rubberwood or another wood.", anySize: true, price: { from: 300000, open: true }, arrives: "in one piece or in parts, as you ask" })),
  facts: {
    "Price": "From Rp 300,000 a piece. The final price depends on what you ask for.",
    "Size": "Made to the size you need.",
    "Wood": "Mahogany, rubberwood and others.",
    "How it arrives": "In one piece or in parts, as you ask.",
  },
};
