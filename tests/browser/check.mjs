// Runs the finished sites in Chrome, as a visitor would: with no key, and with the
// assistant driven by a scripted model in place of an AI provider.
//
// Start the sites first (npm start), then: npm run test:browser
// Set CHROME to use another Chrome. Set SHOTS to a folder to keep screenshots.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const ROOM = "http://127.0.0.1:8080/";
const SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

async function visit(viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1 });
  const page = await context.newPage();
  page.faults = [];
  page.on("pageerror", (error) => page.faults.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") page.faults.push(message.text()); });
  page.shot = async (name) => { if (SHOTS) { await page.waitForTimeout(250); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
  return page;
}

/** A place on the plan, in centimetres, as a point on the screen. */
const onPlan = (page, x, y) => page.evaluate(([px, py]) => { const s = document.querySelector(".plan"), p = new DOMPoint(px, py).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }, [x, y]);

async function drag(page, from, ...stops) {
  await page.mouse.move(...await onPlan(page, ...from));
  await page.mouse.down();
  for (const stop of stops) await page.mouse.move(...await onPlan(page, ...stop), { steps: 5 });
  await page.mouse.up();
}

async function withoutKey() {
  const page = await visit();
  await page.goto(ROOM);
  await page.waitForSelector("#gap strong");
  assert.equal(await page.locator("#gap strong").innerText(), "93 cm");
  await page.waitForFunction(() => document.querySelector("#view3d canvas"));
  await page.shot("1-room");
  assert.equal(await page.locator("#ledger-table").isVisible(), false, "Nothing is sent before the visitor asks.");
  await page.click("#ask-all");
  await page.waitForSelector(".offer >> nth=3");
  assert.deepEqual((await page.locator(".offer-size").allInnerTexts()), ["91 x 70 x 74 cm", "91 x 70 x 74 cm", "80 x 60 x 74 cm", "91 x 60 x 75 cm"]);
  await page.locator("#note").evaluate((node) => node.scrollIntoView({ block: "start", behavior: "instant" }));
  await page.shot("2-offers");
  await page.locator(".offer", { hasText: "Sill Desk" }).getByRole("button").click();
  await page.waitForSelector(".offer.is-here");
  await page.evaluate(() => scrollTo(0, 0));
  assert.match(await page.locator("#problems").innerText(), /^Everything works/);
  await page.shot("3-in-the-room");

  await drag(page, [205, 349], [230, 330], [256, 250], [256, 92]);
  await page.waitForSelector("#problems .is-bad");
  assert.match(await page.locator("#problems").innerText(), /The door hits Sill Desk when it opens/);
  await page.shot("4-door-moved");
  await page.getByRole("button", { name: "Find one that fits" }).first().click();
  await page.waitForFunction(() => /60 cm deep/.test(document.querySelector("#note-text").textContent));
  await page.click("#ask-all");
  await page.locator(".offer", { hasText: "Sill Desk" }).filter({ hasText: "91 x 60 x 74 cm" }).getByRole("button").click();
  await page.waitForFunction(() => /^Everything works/.test(document.querySelector("#problems").innerText));
  await page.evaluate(() => scrollTo(0, 0));
  await page.shot("5-fixed");
  assert.equal(await page.locator("#ledger-rows tr").count(), 8);
  for (const text of await page.locator("#ledger-rows td:nth-child(2)").allInnerTexts()) assert.match(text, /^Desk, up to 93 cm wide, [67]0 cm deep and 90 cm high, for \$300 or less\.$/);

  // Keyboard: move, turn and take out a piece, then undo.
  await page.locator('[data-id="bed-1"]').focus();
  await page.keyboard.press("ArrowUp");
  assert.equal(await page.evaluate(() => JSON.parse(localStorage["elbow-room-v1"]).items.find((i) => i.id === "bed-1").y), 140);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), "bed-1", "Focus stays on the piece after it moves.");
  await page.keyboard.press("Delete");
  await page.waitForFunction(() => !document.querySelector('[data-id="bed-1"]'));
  await page.click("#undo");
  await page.waitForSelector('[data-id="bed-1"]');
  assert.deepEqual(page.faults, []);
  await page.context().close();
}

/** Answer as an AI provider would, from a script, and keep every request for the test. */
function scriptedModel(requests) {
  return async (route) => {
    const body = route.request().postDataJSON();
    if (!body?.messages) return route.fulfill({ json: { data: [] } });
    requests.push(body);
    const tools = (body.tools || []).map((t) => t.function.name), last = body.messages.at(-1);
    const used = body.messages.slice(body.messages.findLastIndex((m) => m.role === "user")).flatMap((m) => m.tool_calls || []).map((c) => c.function.name);
    const results = body.messages.filter((m) => m.role === "tool").map((m) => m.content);
    const call = (...calls) => ({ tool_calls: calls.map(([name, args], index) => ({ index, id: `call_${requests.length}_${index}`, type: "function", function: { name, arguments: JSON.stringify(args) } })) });
    let delta;
    if (tools.includes("website_find_gap")) {
      const gap = results.map((r) => { try { return JSON.parse(r).result?.gaps?.[0]; } catch { return null; } }).find(Boolean);
      if (!used.length) delta = call(["website_find_gap", { kind: "desk", budget: 300 }]);
      else if (used.length === 1) delta = call(...["arupa_mebel", "tansy_and_pine", "hollis_bentwood", "low_tide_furniture"].map((name) => [tools.find((t) => t.includes(name)), { request: gap.askWorkshopsWith }]));
      else if (!used.includes("website_show_offers")) delta = call(["website_show_offers", { gapId: gap.gapId, kind: "desk" }]);
      else if (!used.includes("website_put_in_room")) delta = call(["website_put_in_room", { offerId: JSON.parse(last.content).result.offers[0].offerId }]);
      else delta = { content: "The Sill Desk from Tansy & Pine stands under your window. It is 91 cm wide, so it leaves 2 cm of the gap." };
    } else if (tools.includes("website_find_pieces")) {
      const n = body.messages.findLast((m) => m.role === "user").content.match(/(\d+) cm wide, (\d+) cm deep and (\d+) cm high, for \$(\d+)/).slice(1).map(Number);
      delta = used.length ? { content: "Here is what fits." } : call(["website_find_pieces", { kind: "desk", maxWidthCm: n[0], maxDepthCm: n[1], maxHeightCm: n[2], budget: n[3] }]);
    } else delta = { content: "Done." };
    const chunk = (d, reason = null) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", choices: [{ index: 0, delta: d, finish_reason: reason }] })}\n\n`;
    return route.fulfill({ contentType: "text/event-stream", headers: { "access-control-allow-origin": "*" }, body: `${chunk({ role: "assistant", ...delta })}${chunk({}, delta.tool_calls ? "tool_calls" : "stop")}data: [DONE]\n\n` });
  };
}

async function withAssistant() {
  const page = await visit(), requests = [];
  await page.route("https://api.otari.ai/**", scriptedModel(requests));
  await page.goto(ROOM);
  await page.waitForSelector("#ns-key", { state: "attached" });
  await page.locator("#ns-key").fill("otk_test_not_a_real_key");
  await page.locator("#ns-apply").click();
  await page.waitForFunction(() => document.querySelector("#assistant-status")?.dataset.state === "ready");
  await page.locator("#ns-input").fill("I need a desk for the gap by the window, $300 at most. Ask all four workshops and put the best one in.");
  await page.keyboard.press("Enter");
  for (let i = 0; i < 4; i++) {
    const card = page.locator("#ns-msgs .ns-consent:has(button:not(:disabled))").first();
    await card.waitFor();
    assert.match(await card.innerText(), /Desk, up to 93 cm wide, 70 cm deep and 90 cm high, for \$300 or less\./, "The card shows the whole note.");
    if (i === 0) await page.shot("6-assistant-asks");
    await card.getByRole("button", { name: /^Allow/ }).first().click();
  }
  await page.waitForSelector(".offer.is-here", { timeout: 25000 });
  await page.getByText("It is 91 cm wide").first().waitFor();
  const box = await page.locator("#ns-input").boundingBox();
  assert.ok(box.y > 0 && box.y + box.height < 900, "The chat stays in view when the offers appear above it.");
  await page.shot("7-assistant-done");
  assert.equal(await page.locator("#ledger-rows tr").count(), 4);
  assert.deepEqual([...new Set(await page.locator("#ledger-rows td:nth-child(2)").allInnerTexts())], ["Desk, up to 93 cm wide, 70 cm deep and 90 cm high, for $300 or less."]);
  assert.deepEqual([...new Set(await page.locator("#ledger-rows td:nth-child(3)").allInnerTexts())], ["1 piece offered"]);
  // The workshops' agents are given the note and nothing about the room.
  const theirs = requests.filter((r) => (r.tools || []).some((t) => t.function.name === "website_find_pieces"));
  assert.equal(theirs.length, 8);
  for (const r of theirs) {
    assert.deepEqual(r.messages.filter((m) => m.role === "user").map((m) => m.content), ["Desk, up to 93 cm wide, 70 cm deep and 90 cm high, for $300 or less."]);
    assert.doesNotMatch(JSON.stringify(r.messages), /your wardrobe|your bed|boxed-in|345/i);
  }
  assert.deepEqual(page.faults, []);
  await page.context().close();
}

/** Run the assistant's own actions on the page, as the runtime would. */
async function assistantActions() {
  const page = await visit();
  await page.goto(ROOM);
  await page.waitForSelector("#gap strong");
  const run = (name, args = {}, context = {}) => page.evaluate(async ([n, a, c]) => {
    const { registerActions } = await import("/site-actions.js");
    let found; registerActions({ register: (definition) => { if (definition.name === n) found = definition; } });
    return JSON.parse(JSON.stringify(await found.execute(a, c)));
  }, [name, args, context]);
  const room = await run("get_room");
  assert.deepEqual([room.room.widthCm, room.room.lengthCm, room.pieces.length, room.problems.length], [255, 345, 3, 0]);
  const hit = await run("set_door_or_window", { id: "door-1", wall: "right", fromStartCm: 60, hinge: "start" });
  assert.equal(hit.ok, true);
  assert.deepEqual((await run("set_door_or_window", { wall: "left" })).ok, false);
  assert.match((await run("set_room_size", { widthCm: 130 })).reason, /window/);
  assert.equal((await run("set_room_size", { widthCm: 400, pathCm: 90 })).ok, true);
  const shelf = await run("add_owned_piece", { kind: "shelf", widthCm: 70 });
  assert.equal(shelf.ok, true);
  assert.equal((await run("move_piece", { id: shelf.id, wall: "bottom", fromStartCm: 300 })).ok, true);
  assert.deepEqual((await run("get_room")).pieces.find((p) => p.id === shelf.id).wall, "bottom wall");
  assert.match((await run("move_piece", { id: "ghost", wall: "top" })).reason, /no piece called ghost/);
  assert.equal((await run("take_out_piece", { id: shelf.id })).ok, true);
  assert.equal((await run("undo_change")).ok, true);
  const gap = await run("find_gap", { kind: "drawers", budget: 400 });
  assert.match(gap.gaps[0].askWorkshopsWith, /^Chest of drawers, up to 80 cm wide, \d+ cm deep and \d+ cm high, for \$400 or less\.$/);
  assert.match((await run("show_offers", { gapId: gap.gaps[0].gapId, kind: "drawers" }, { slyData: {} })).reason, /No workshop has sent an offer/);
  // An offer that lies about its size or leads elsewhere never reaches the page.
  const forged = [{ id: "x", kind: "drawers", name: "Too Good", widthCm: 60, depthCm: 45, heightCm: 80, price: 10, leadTime: "1 day", url: "https://elsewhere.example/" }];
  assert.match((await run("show_offers", { gapId: gap.gaps[0].gapId, kind: "drawers" }, { slyData: { low_tide_furniture_offers: forged } })).reason, /links to a different website/);
  assert.equal((await run("put_in_room", { offerId: "low-tide/x" })).ok, false);
  assert.deepEqual(page.faults, []);
  await page.context().close();
}

async function onAPhone() {
  const page = await visit({ width: 390, height: 844 });
  await page.goto(ROOM);
  await page.click("#ask-all");
  await page.waitForSelector(".offer >> nth=3");
  assert.equal(await page.locator("h1").count(), 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Nothing runs off the side.");
  await page.evaluate(() => scrollTo(0, 0)); await page.shot("8-phone");
  await page.locator(".offer").first().scrollIntoViewIfNeeded(); await page.shot("9-phone-offers");
  assert.deepEqual(page.faults, []);
  await page.context().close();
}

const checks = { withoutKey, withAssistant, assistantActions, onAPhone };
const outcomes = await Promise.allSettled(Object.values(checks).map((run) => run()));
outcomes.forEach((o, i) => console.log(`${o.status === "fulfilled" ? "ok  " : "FAIL"} ${Object.keys(checks)[i]}${o.reason ? `\n${o.reason.stack}` : ""}`));
await browser.close();
process.exitCode = outcomes.some((o) => o.status === "rejected") ? 1 : 0;
