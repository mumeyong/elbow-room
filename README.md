# Elbow Room

**Draw your room. Small furniture workshops, each on its own website, tell you what they would make for the gap. They never see the plan.**

![A bedroom plan with a 93 cm gap marked like a tape measure, the same room in 3D, and the workshops' desks drawn to scale](docs/screenshots/2-offers.png)

Rooms have odd gaps: 93 cm between a wardrobe and a boxed-in pipe. Big shops sell 80 and 100. A small workshop could cut 91, but it never hears about the gap. Elbow Room measures it, asks the workshops you agree to, and stands their answers in your room to scale. Move a door, and the desk it now hits turns red.

Made for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/), on the [agentic-web](https://github.com/cognizant-ai-labs/agentic-web) runtime.

## Try it online

**https://elbow-room-plan.netlify.app/**. No sign-up and no key: press *Send this to all 4*, then *Stand it in the room*. [Arupa Mebel](https://arupa-mebel.netlify.app/) is a real workshop in Jepara, Indonesia. The three made-up ones live at [tansy-and-pine](https://tansy-and-pine.netlify.app/), [hollis-bentwood](https://hollis-bentwood.netlify.app/) and [low-tide-furniture](https://low-tide-furniture.netlify.app/).

## Try it on your computer

You need Node 22 or later. Nothing else has to be installed.

```shell
npm start
```

Open http://127.0.0.1:8080/. Five websites are now running, each on its own origin, as on the web:

| Site | Address | Network |
| --- | --- | --- |
| Elbow Room | http://127.0.0.1:8080/ | `elbow_room` |
| Arupa Mebel | http://localhost:8084/ | `arupa_mebel` |
| Tansy & Pine | http://localhost:8081/ | `tansy_and_pine` |
| Hollis Bentwood | http://localhost:8082/ | `hollis_bentwood` |
| Low Tide Furniture | http://localhost:8083/ | `low_tide_furniture` |

Arupa Mebel is a real workshop in Jepara, listed with its owner's permission. It builds to any size and agrees the final price with each customer, on WhatsApp. The other three are made up for the demonstration, and every page says which is which. Nothing can be ordered on these sites.

**Without an AI key** you can draw the room, find gaps, ask the workshops and place their pieces. **With your own key** (Otari, OpenRouter and others, under *AI model settings*) you can ask for all of that in your own words.

## How it works

```mermaid
flowchart LR
  subgraph B[Your browser, on Elbow Room]
    P[Plan and 3D view] --- R[Room rules and gap finder]
    A[room_planner] --> E[room_editor]
    A --> R
    E --> R
  end
  A -- "gap note, after you agree" --> U[workshop_desk on arupa_mebel]
  A -- "gap note" --> T[workshop_desk on tansy_and_pine]
  A -- "gap note" --> H[workshop_desk on hollis_bentwood]
  A -- "gap note" --> L[workshop_desk on low_tide_furniture]
  T -. "exact offers, as private context" .-> P
```

1. **The page measures.** `room/js/gap-finder.js` looks along every wall for a run where the piece fits, the doors still open, drawers pull out, and a path as wide as you chose still reaches everything. It is arithmetic on the plan. No model decides whether something fits.
2. **You see the note before it goes.** It holds the kind of furniture, the gap's width, depth and height, and your budget: *"Desk, up to 93 cm wide, 70 cm deep and 90 cm high, for $300 or less."* Every note that leaves is listed on the page, word for word.
3. **Each workshop answers from its own site.** Its action `find_pieces` runs on its own origin, in the runtime's action bridge, and works out size and price from the workshop's own rules.
4. **The page checks each offer** before it draws it: right kind, really fits, within the budget, and links only to that workshop's site.

### How it uses the agentic web specification

- Five independent sites, each with a public `agent-manifest.json`, network file, `links.json` and browser runtime. No site has a server.
- `room_planner` lists the four partner networks by URL. `allowed_peers` names their origins, and `peer_policy` is closed.
- Offers travel as **private context** (`sly_data`): the workshop's `allow.to_upstream` and the planner's `allow.from_downstream` each name one field per workshop. So exact sizes and prices reach the drawing without a model retyping them. The model picks an offer by its id.
- The same `find_pieces` serves three callers: the form on the workshop's page, the workshop's own assistant, and visiting sites.
- Everything the assistant does goes through the same code as the buttons, shows on the plan at once, and can be undone.

## Add your own workshop

`workshop-kit/` is a whole website for a maker: a page, a size and price calculator, drawings to scale, an assistant, and the bridge that lets other sites ask. You describe what you make in one file, `workshop.js`. See [workshop-kit/README.md](workshop-kit/README.md).

A real workshop starts in `drafts/`, which git ignores. `npm run draft` shows it beside the others, marked as unchecked, so its owner can read every word first. Once they agree, move the folder to `workshops/` and add its address to `sites.json`. The production build never reads `drafts/`.

A visitor can add any site that answers the same note, under *Add another workshop by its web address*. The site must publish an `agent-manifest.json` that offers `find_pieces`.

## What is shared, exactly

- **A workshop you ask** gets the note. Like any website, it can also see your internet address and that the note came from Elbow Room.
- **Your AI provider**, only if you use the assistant, sees your messages and what the assistant reads from the plan.
- **Nobody else.** The plan is kept in your browser's storage. The site has no analytics and no server.

## Limits

- Rooms are rectangles, and pieces stand square to the walls.
- "Gets through your door" compares the piece's two smaller sides with the door's width and a height of 200 cm. It knows nothing about stairs or corners.
- The assistant asks the four workshops in its network. One you add yourself answers through its button.
- A workshop is trusted for its own sizes and prices. The page can tell that an offer fits, not that the workshop will honour it.

## Tests

```shell
npm test                 # rules, gaps, prices, offer checks, and that the sites' files agree
npm install && npm start # then, in another terminal:
npm run test:browser     # the finished sites in Chrome, with a scripted model
```

The unit tests stand a piece in every gap found in 150 random rooms and check that it causes no new problem. The browser test plays the whole story with and without the assistant, and checks that the workshops' agents receive only the note.

## Put it online

Each folder in `dist/production/` is a static website and needs its own origin. Put your own five addresses under `production` in `sites.json`, run `npm run build:production`, and upload each folder. Each holds the headers it needs as `vercel.json` for Vercel and `_headers` for Netlify.

## What is in here

| Folder | What it holds |
| --- | --- |
| `room/` | The Elbow Room site |
| `workshop-kit/` | The site every workshop starts from |
| `workshops/` | One folder per workshop: its data, colours and lettering |
| `shared/` | What a desk or a shelf is, how to draw it, and the assistant's start-up |
| `scripts/` | Build and local servers |
| `vendor/agentify-website/` | The runtime, scripts and templates from cognizant-ai-labs/agentic-web, unchanged |

Built with the help of an AI coding agent, Claude Code.

## Licences

Apache-2.0 (see `LICENSE`). `vendor/agentify-website` is Apache-2.0, from Cognizant AI Labs. `room/vendor/three-room.js` is a bundle of [three.js](https://threejs.org), MIT. The fonts are under the SIL Open Font License, with each licence beside its font.
