// Which websites belong to a target, and where each one comes from.
//
// "local" and "production" are listed in sites.json. "draft" is local plus every folder in
// drafts/: real workshops whose owner has not checked their page yet. Production never
// reads drafts/, so a draft cannot go online by accident.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function sitesFor(target) {
  const listed = JSON.parse(readFileSync(path.join(ROOT, "sites.json"), "utf8"))[target === "draft" ? "local" : target];
  if (!listed) throw new Error(`sites.json has no "${target}" addresses.`);
  const sites = Object.entries(listed).map(([key, address]) => ({ key, address, from: path.join(ROOT, "workshops", key), draft: false }));
  const drafts = path.join(ROOT, "drafts");
  if (target === "draft" && existsSync(drafts)) {
    let port = Math.max(...sites.map((site) => Number(new URL(site.address).port)));
    for (const key of readdirSync(drafts)) sites.push({ key, address: `http://localhost:${port += 1}/`, from: path.join(drafts, key), draft: true });
  }
  return sites;
}
