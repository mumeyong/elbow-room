# Workshop kit

A website for someone who makes furniture. It answers people, and it answers other websites.

## Make yours

1. Copy `workshops/tansy-and-pine/` to `workshops/your-name/`.
2. Edit `workshop.js`. This is the only file with facts in it:
   - `pieces`: what you make. Give `widths` as `{ min, max }` if you cut to size, or a list if you make set sizes. `price` is a starting price plus an amount for each extra centimetre.
   - `facts`: delivery, returns, care. Your assistant answers from these and says so when something is not there.
   - `money`: leave it out if you charge in US dollars. Otherwise give `{ currency: "IDR", perDollar: 0, roundTo: 10000 }`, with today's rate in place of the 0, and write every price in your own currency. Visitors see your price first and the dollars beside it. Update the rate now and then.
   - `place` and `contact`: your town, and `{ whatsapp: "", instagram: "" }`. The page links each piece to WhatsApp with its size written out.
   - No fixed sizes or prices? Give a piece `anySize: true` instead of `widths`, `depths` and `heights`, and `price: { from: 100, open: true }`. The site then suggests a size for the gap and shows "from $100". Leave out `weeks` if you agree the time with each customer.
   - `key` is the folder's name. `network` is the same with underscores.
3. Change the colours in `theme.css`, the lettering in `fonts/display.woff2`, and `favicon.svg`.
4. Run `node scripts/price-list.mjs your-name` and read the prices it prints. They are what your site will promise.
5. Set `demo: false`, so the page and the assistant stop saying that the workshop is made up.
6. Add your web address to `sites.json`, run `npm run build:production`, and upload `dist/production/your-name/` to any static host.

You run no server. Visitors use the assistant with their own AI provider key, so it costs you nothing.

## What a visiting website can ask

Two questions, both read-only, through the runtime's action bridge:

`find_pieces` takes a gap note:

```json
{ "kind": "desk", "maxWidthCm": 93, "maxDepthCm": 70, "maxHeightCm": 90, "budget": 300 }
```

`kind` is `desk`, `shelf`, `wardrobe`, `drawers` or `bench`. `budget` is in US dollars and optional. It answers with `offers`, each with these fields, or with a `reason`:

| Field | Meaning |
| --- | --- |
| `id`, `kind`, `name` | Which piece |
| `widthCm`, `depthCm`, `heightCm` | The size you would make |
| `packCm` | The three sides of the largest box it travels in |
| `price`, `leadTime`, `made` | In dollars, in words, and `made to size` or `stock size` |
| `localPrice`, `currency` | Optional. The price in your own currency, with its three-letter code |
| `wood`, `color`, `style`, `note` | How to draw it and what to say about it. `style` is `straight`, `bent` or `salvaged` |
| `url` | A page on your own site that shows this piece in this size |

`get_workshop` returns everything you make and your notes.

Any website that answers `find_pieces` this way works with Elbow Room, whether or not it uses this kit.
