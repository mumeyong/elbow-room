// Asks other websites for furniture. Each workshop gets one small note, after the visitor
// has seen it and agreed, and never anything else about the room.
import { ActionBridgeClient } from "../runtime/action-transport.js";
import { KINDS } from "../shared/furniture.js";
import { OfferCheck } from "./offer-check.js";
import { WORKSHOPS } from "./workshop-list.js";

const SAVED = "elbow-room-workshops-v1";

export class Workshops {
  constructor(storage = null) {
    this.storage = storage;
    this.log = [];
    this.listeners = [];
    this.list = [...WORKSHOPS, ...this.restore()];
  }

  restore() {
    try {
      const saved = JSON.parse(this.storage?.getItem(SAVED) || "[]");
      return saved.filter((w) => w.key && w.name && /^https?:/.test(w.home) && !WORKSHOPS.some((x) => x.home === w.home));
    } catch { return []; }
  }

  onChange(listener) { this.listeners.push(listener); }
  changed() { for (const listener of this.listeners) listener(); }
  find(key) { return this.list.find((w) => w.key === key); }
  byHost(host) { return this.list.find((w) => new URL(w.home).host === host); }

  /** The note for one gap: what it is for, the space, and the budget if there is one. */
  static note(kind, gap, width, budget) {
    const note = { kind, maxWidthCm: Math.min(width || gap.width, gap.width), maxDepthCm: gap.depth, maxHeightCm: gap.height };
    if (budget) note.budget = budget;
    return note;
  }

  static words(note) {
    return `${KINDS[note.kind].label[0].toUpperCase()}${KINDS[note.kind].label.slice(1)}, up to ${note.maxWidthCm} cm wide, ${note.maxDepthCm} cm deep and ${note.maxHeightCm} cm high${note.budget ? `, for $${note.budget} or less` : ""}.`;
  }

  /** Write down what left this page, so the visitor can check it afterwards. */
  record(entry) {
    this.log.unshift({ at: new Date(), ...entry });
    this.changed();
    return this.log[0];
  }

  /**
   * Ask one workshop, on its own website, through its published action bridge.
   *
   * Call it only from the visitor's own click on that workshop's button.
   */
  async ask(workshop, note) {
    const entry = this.record({ workshop: workshop.name, host: new URL(workshop.home).host, sent: Workshops.words(note), exact: JSON.stringify(note), result: "Waiting for an answer" });
    const client = new ActionBridgeClient(new URL("bridge/action-bridge.html", workshop.home).href, workshop.name);
    try {
      await client.connect();
      const answer = await client.request("execute", { name: "find_pieces", args: note, requestId: crypto.randomUUID(), slyData: {} });
      const { kept, dropped } = OfferCheck.sort(answer?.offers, workshop, note);
      const reason = typeof answer?.reason === "string" ? answer.reason.slice(0, 300) : "";
      entry.result = kept.length ? `${kept.length} ${kept.length === 1 ? "piece" : "pieces"} offered` : "Nothing that fits";
      this.changed();
      return { ok: true, offers: kept, dropped, reason };
    } catch (error) {
      entry.result = "No answer";
      this.changed();
      return { ok: false, offers: [], dropped: [], reason: `${workshop.name} did not answer. ${/timed out|unavailable/i.test(error.message) ? "Its website may be down." : error.message}` };
    } finally { client.dispose(); }
  }

  /**
   * Add a workshop by its web address. It has to publish an agent manifest and answer
   * the same note as the others.
   */
  async add(address) {
    let home;
    try { home = new URL(/^https?:\/\//.test(address) ? address : `https://${address}`); } catch { return { ok: false, reason: "That is not a web address." }; }
    if (home.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(home.hostname)) return { ok: false, reason: "The address has to start with https." };
    home = new URL("./", home.href.split(/[?#]/)[0]);
    if (this.list.some((w) => w.home === home.href)) return { ok: false, reason: "That workshop is already on the list." };
    let manifest;
    try {
      const response = await fetch(new URL("agent-manifest.json", home), { credentials: "omit" });
      if (!response.ok) throw new Error();
      manifest = await response.json();
    } catch { return { ok: false, reason: "No agent-manifest.json could be read there. The workshop's site has to publish one that other sites may read." }; }
    if (!manifest.actions?.bridge || !manifest.actions?.agentTools?.includes("find_pieces")) return { ok: false, reason: "That site has an agent, but it does not answer gap notes. It needs an action called find_pieces." };
    const name = String(manifest.brand || home.host).replace(/ Assistant$/, "").slice(0, 60);
    const workshop = { key: home.host.replace(/[^a-z0-9]+/gi, "-"), name, home: home.href, color: "#5b6b67", about: "Added by you", added: true };
    this.list.push(workshop);
    this.save(); this.changed();
    return { ok: true, workshop };
  }

  drop(key) {
    this.list = this.list.filter((w) => !(w.added && w.key === key));
    this.save(); this.changed();
  }

  save() {
    try { this.storage?.setItem(SAVED, JSON.stringify(this.list.filter((w) => w.added))); } catch { /* The added workshop then lasts only this visit. */ }
  }
}
