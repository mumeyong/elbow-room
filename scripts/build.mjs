// Puts the room and every workshop together as finished static websites.
//
// Usage: node scripts/build.mjs [local|draft|production]
//
// It gets the web addresses from scripts/sites.mjs and writes dist/<target>/<site>/. Each folder
// is a whole website: upload it as it is. The network files are built and checked by the
// agentify-website skill's own script.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, sitesFor } from "./sites.mjs";

const SKILL = path.join(ROOT, "vendor/agentify-website");
const target = process.argv[2] || "local";
const sites = sitesFor(target);
const roomUrl = sites.find((site) => site.key === "room").address;
if (target === "production" && sites.some((site) => site.address.includes(".example/"))) {
  throw new Error("Put your real web addresses under \"production\" in sites.json first.");
}

const read = (file) => readFileSync(file, "utf8");
const fill = (text, values) => text.replace(/\{\{([A-Z_]+)\}\}/g, (whole, key) => {
  if (!(key in values)) throw new Error(`Nothing to put in ${whole}.`);
  return values[key];
});

/** The headers a static host has to send, by path. "/*" is every file. */
function headerRules(network) {
  const open = ["agent-manifest.json", `${network}.network.json`, "links.json", "agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json"];
  return [
    ...open.map((file) => [`/${file}`, { "Access-Control-Allow-Origin": "*" }]),
    ["/runtime/sandbox-worker.js", { "Content-Security-Policy": "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }],
    ["/*", { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" }],
  ];
}

/** Write them the way each host reads them: _headers for Netlify, vercel.json for Vercel. */
function writeHeaders(out, network) {
  const rules = headerRules(network);
  writeFileSync(path.join(out, "_headers"), `${rules.map(([file, set]) => [file, ...Object.entries(set).map(([key, value]) => `  ${key}: ${value}`)].join("\n")).join("\n")}\n`);
  const vercel = { framework: null, headers: rules.map(([file, set]) => ({ source: file.replace("*", "(.*)"), headers: Object.entries(set).map(([key, value]) => ({ key, value })) })) };
  writeFileSync(path.join(out, "vercel.json"), `${JSON.stringify(vercel, null, 2)}\n`);
}

/**
 * Two warnings are choices, not mistakes. The page itself draws the offers, so the chat
 * needs no widgets. And the partner rules are stricter than the template's: only the gap
 * note may leave, word for word.
 */
const EXPECTED = ['No "cruse" block', "partner_rules differs from"];

/** Copy the shared parts, build the network and write the host's headers. */
function finish(out, network, hocon, manifest) {
  cpSync(path.join(ROOT, "shared"), path.join(out, "shared"), { recursive: true });
  cpSync(path.join(SKILL, "runtime"), path.join(out, "runtime"), { recursive: true });
  writeFileSync(path.join(out, `${network}.hocon`), hocon);
  writeFileSync(path.join(out, "links.json"), `${JSON.stringify({ version: 1, networks: { [network]: {} } }, null, 2)}\n`);
  // The network file is the source for the text that visitors see in both places.
  const samples = JSON.parse(`[${hocon.match(/"sample_queries": \[([\s\S]*?)\]/)[1]}]`);
  manifest.networks[0].description = JSON.parse(hocon.match(/"description": (".*")/)[1]);
  manifest.networks[0].sample_queries = samples;
  writeFileSync(path.join(out, "agent-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  writeHeaders(out, network);
  const report = execFileSync(process.execPath, [path.join(SKILL, "scripts/build_network.mjs"), path.join(out, `${network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  for (const line of report.split("\n").filter((l) => /warning/i.test(l) && !EXPECTED.some((text) => l.includes(text)))) console.log(`  ${line}`);
}

const dist = path.join(ROOT, "dist", target);
rmSync(dist, { recursive: true, force: true });

const workshops = [];
for (const { key, address, from, draft } of sites.filter((site) => site.key !== "room")) {
  const out = path.join(dist, key);
  const { WORKSHOP: w } = await import(pathToFileURL(path.join(from, "workshop.js")));
  if (target === "production" && !w.demo && !(w.place && (w.contact?.whatsapp || w.contact?.instagram))) {
    throw new Error(`${w.name} is a real workshop. Add its place and a contact in workshop.js, so visitors know who it is.`);
  }
  mkdirSync(out, { recursive: true });
  cpSync(path.join(ROOT, "workshop-kit"), out, { recursive: true, filter: (file) => !/(index\.html|network\.hocon|agent-manifest\.json|README\.md)$/.test(file) });
  cpSync(from, out, { recursive: true });
  const { KINDS } = await import(pathToFileURL(path.join(ROOT, "shared/furniture.js")));
  const values = { NAME: w.name, NETWORK: w.network, TAGLINE: w.tagline, ABOUT: w.about, MAKES: w.makes, THEME: w.themeColor, FIRST_KIND: KINDS[w.pieces[0].kind].label, ROOM_URL: roomUrl,
    DEMO_TAG: w.demo ? " A made-up demo workshop." : draft ? " A draft the workshop has not checked yet." : "",
    ORDER_RULE: w.demo ? "This is a made-up demo workshop: it takes no orders, bookings or payments. If someone wants to order, say so plainly." : "You take no orders, bookings or payments. If someone wants to order, say that is done with the workshop directly, as its page explains." };
  const html = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")]));
  html.DEMO_NOTE = w.demo ? `<p class="demo-note">${html.NAME} is a made-up workshop, built to show how a small maker's website can answer other websites. Nothing here can be ordered.</p>`
    : draft ? `<p class="demo-note">Draft for ${html.NAME} to check. It is not online, and nothing on it is agreed yet.</p>` : "";
  writeFileSync(path.join(out, "index.html"), fill(read(path.join(ROOT, "workshop-kit/index.html")), html));
  finish(out, w.network, fill(read(path.join(ROOT, "workshop-kit/network.hocon")), values), JSON.parse(fill(read(path.join(ROOT, "workshop-kit/agent-manifest.json")), values)));
  workshops.push({ demo: Boolean(w.demo), draft, place: w.place || "", key, name: w.name, network: w.network, home: address, color: w.themeColor, makes: w.makes, kinds: [...new Set(w.pieces.map((p) => p.kind))] });
  console.log(`${w.name}: ${path.relative(ROOT, out)}`);
}

const room = path.join(dist, "room");
cpSync(path.join(ROOT, "room"), room, { recursive: true, filter: (file) => !/(index\.html|network\.hocon|agent-manifest\.json)$/.test(file) });
writeFileSync(path.join(room, "js/workshop-list.js"), `// Written by scripts/build.mjs from workshops/ and sites.json.\nexport const WORKSHOPS = ${JSON.stringify(workshops.map(({ makes, ...w }) => ({ ...w, about: makes[0].toUpperCase() + makes.slice(1) })), null, 2)};\n`);
const partner = (w) => `${w.home}${w.network}`;
const real = workshops.filter((w) => !w.demo && !w.draft), madeUp = workshops.filter((w) => w.demo), drafts = workshops.filter((w) => w.draft);
const names = (list) => new Intl.ListFormat("en").format(list.map((w) => w.name));
const values = {
  COUNT: ["no", "one", "two", "three", "four"][workshops.length] || String(workshops.length),
  WHO_IS_REAL: [
    real.length ? `${names(real)} ${real.length > 1 ? "are real workshops" : `is a real workshop in ${real[0].place}`}.` : "",
    madeUp.length ? `${names(madeUp)} ${madeUp.length > 1 ? "are" : "is"} made up for a demonstration.` : "",
    drafts.length ? `${names(drafts)} ${drafts.length > 1 ? "have" : "has"} not checked this draft yet.` : "",
  ].filter(Boolean).join(" "),
  LINK_LABELS: workshops.map((w) => `"${partner(w)}": "${w.name}"`).join(",\n        "),
  PARTNER_TOOLS: workshops.map((w) => `"${partner(w)}"`).join(", "),
  OFFER_KEYS: workshops.map((w) => `"${w.network}_offers"`).join(", "),
  PARTNER_LIST: workshops.map((w) => `- ${w.network} asks ${w.name}, which makes ${w.makes}.`).join("\n"),
};
writeFileSync(path.join(room, "index.html"), fill(read(path.join(ROOT, "room/index.html")), { WHO_IS_REAL: values.WHO_IS_REAL.replace(/&/g, "&amp;").replace(/</g, "&lt;") }));
const manifest = JSON.parse(read(path.join(ROOT, "room/agent-manifest.json")));
manifest.allowed_peers = workshops.map((w) => new URL(w.home).origin);
finish(room, "elbow_room", fill(read(path.join(ROOT, "room/network.hocon")), values), manifest);
if (existsSync(path.join(ROOT, "LICENSE"))) for (const dir of readdirSync(dist)) cpSync(path.join(ROOT, "LICENSE"), path.join(dist, dir, "LICENSE"));
console.log(`Elbow Room: ${path.relative(ROOT, room)}`);
